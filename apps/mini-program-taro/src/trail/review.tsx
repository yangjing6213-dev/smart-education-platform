import { Button, Input, Picker, ScrollView, Text, Textarea, Video, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { useEffect, useReducer, useRef, useState, type MutableRefObject } from "react";
import {
  trailToday,
  type HomeworkFile,
  type Feedback,
  type TimeMark,
  type WorkMark,
  type WorkTurn,
} from "../../../../packages/contracts/src/growth-trail";
import type { TrailBoard } from "../../../../packages/contracts/src/growth-trail-client";
import {
  ReviewDesk,
  boardCounts,
  beijingDue,
  homeworkClock,
  maySubmit,
  rosterFilters,
  rosterList,
  workLabel,
  videoClock,
  type RosterFilter,
} from "../../../../packages/contracts/src/homework-review";
import { communityId } from "../community/client";
import { confirm, releaseDownload, type TrailSession } from "./files";
import { MarkedImage } from "./review-image";
import { Submission } from "./submit";

export function Deadline({
  value,
  disabled,
  set,
}: {
  value: string | null;
  disabled: boolean;
  set: (v: string | null) => void;
}) {
  const date = value?.slice(0, 10) || trailToday(),
    time = value?.slice(11, 16) || "20:00";
  return (
    <View className="work-section">
      <View className="work-head">
        <Text>截止时间（北京时间）</Text>
        <Button size="mini" disabled={disabled} onClick={() => set(value ? null : beijingDue(date, time))}>
          {value ? "取消截止" : "设置截止"}
        </Button>
      </View>
      {value && (
        <View className="work-grid">
          <Picker
            mode="date"
            disabled={disabled}
            value={date}
            onChange={(e) => set(beijingDue(String(e.detail.value), time))}
          >
            <View className="journal-field">{date}</View>
          </Picker>
          <Picker
            mode="time"
            disabled={disabled}
            value={time}
            onChange={(e) => set(beijingDue(date, String(e.detail.value)))}
          >
            <View className="journal-field">{time}</View>
          </Picker>
        </View>
      )}
    </View>
  );
}

function Movie({
  uid,
  src,
  file,
  marks,
  editor,
}: {
  uid: string;
  src: string;
  file: HomeworkFile;
  marks: WorkMark[];
  editor?: ReviewDesk;
}) {
  const id = "movie" + uid;
  const [second, at] = useState(0),
    [comment, set] = useState(""),
    [failed, fail] = useState(false);
  const list = marks
    .filter((m): m is TimeMark => m.kind === "time" && m.file === file.id)
    .sort((a, b) => a.second - b.second);
  return (
    <View className="work-section">
      <Video
        id={id}
        className="work-video"
        objectFit="contain"
        src={src}
        controls
        onTimeUpdate={(e) => at(Math.max(0, Math.floor(Math.min(file.seconds, e.detail.currentTime))))}
        onError={() => fail(true)}
      />
      {failed && <Text className="journal-problem">暂时无法播放，请换一个设备查看。</Text>}
      {list.map((m, i) => (
        <View key={i} className="work-file">
          <View className="work-head">
            <Button
              size="mini"
              className="work-seek"
              onClick={() => {
                const player = Taro.createVideoContext(id);
                player.seek(m.second);
                player.play();
              }}
            >
              播放 {videoClock(m.second)}
            </Button>
            {editor && (
              <Button size="mini" onClick={() => editor.marks(marks.filter((a) => a !== m))}>
                删除评语
              </Button>
            )}
          </View>
          <Text>{m.text}</Text>
        </View>
      ))}
      {editor && (
        <View className="work-section">
          <Textarea
            className="work-input work-movie-text"
            maxlength={240}
            value={comment}
            placeholder="暂停视频，写下此处的评语"
            onFocus={() => Taro.createVideoContext(id).pause()}
            onInput={(e) => set(e.detail.value)}
          />
          <Button
            className="work-add-time"
            size="mini"
            disabled={!comment.trim() || failed}
            onClick={() => {
              const next: WorkMark[] = [
                ...marks,
                { kind: "time", file: file.id, second, text: comment.trim() },
              ];
              editor.marks(next);
              if (editor.feedback.marks === next) set("");
            }}
          >
            添加到 {videoClock(second)}
          </Button>
        </View>
      )}
    </View>
  );
}
type MediaProps = {
  file: HomeworkFile;
  uid: string;
  editor?: ReviewDesk;
  marks: WorkMark[];
  session: TrailSession;
};
function Media({ file, session, uid, marks, editor }: MediaProps) {
  const [src, show] = useState(""),
    [retry, again] = useState(0),
    [failed, fail] = useState(false);
  useEffect(() => {
    let alive = true,
      temp = "";
    fail(false);
    show("");
    void session
      .downloadTrailMedia(file.id)
      .then((path) => {
        if (!alive) {
          releaseDownload(path);
          return;
        }
        temp = path;
        show(path);
      })
      .catch(() => {
        if (alive) fail(true);
      });
    return () => {
      alive = false;
      if (temp) releaseDownload(temp);
    };
  }, [file.id, retry, session.downloadTrailMedia]);
  if (failed)
    return (
      <Button size="mini" onClick={() => again((n) => n + 1)}>
        附件读取失败，重试
      </Button>
    );
  if (!src) return <Text className="journal-muted">正在读取{file.type === "image" ? "照片" : "视频"}…</Text>;
  return file.type === "image" ? (
    <MarkedImage src={src} file={file.id} uid={uid} marks={marks} editor={editor} />
  ) : (
    <Movie uid={uid} file={file} src={src} marks={marks} editor={editor} />
  );
}
function Summary({ review, turn }: { review: Feedback; turn: WorkTurn }) {
  return (
    <View className="work-feedback">
      <Text className="journal-byline">
        {review.outcome === "revise" ? "需订正" : "已完成"}
        {turn.corrected ? " · 老师已更正" : ""}
      </Text>
      {!!review.comment && <Text className="work-feedback-text">{review.comment}</Text>}
      {review.deadline && <Text>订正截止 {homeworkClock(review.deadline)}（北京时间）</Text>}
      {turn.gradedAt && <Text className="journal-muted">{homeworkClock(turn.gradedAt)} 发布</Text>}
    </View>
  );
}
function Version({
  desk,
  turn,
  first,
  session,
}: {
  desk: ReviewDesk;
  turn: WorkTurn;
  first: boolean;
  session: TrailSession;
}) {
  const [index, setIndex] = useState(0);
  const file = turn.files[index] ?? turn.files[0]!;
  const edit = first && desk.editing,
    review = edit ? desk.feedback : turn.review;
  const editor = edit && !desk.preview ? desk : undefined;
  return (
    <View className="work-section work-version">
      <Text className="journal-muted">
        第 {turn.turn} 次提交 · {homeworkClock(turn.at)}
        {turn.late ? " · 迟交" : ""}
      </Text>
      {!!turn.message && <Text>家长留言 {turn.message}</Text>}
      {!!review && !editor && (
        <View id={first ? "work-released" : "work-previous"}>
          <Summary review={review} turn={turn} />
        </View>
      )}
      <View className="journal-row work-files">
        {turn.files.map((f, i) => (
          <Button
            key={f.id}
            size="mini"
            className={"work-file-" + i + (file.id === f.id ? " work-on" : "")}
            onClick={() => setIndex(i)}
          >
            {f.type === "image" ? "照片 " + (i + 1) : "视频"}
            {review?.marks.some((m) => m.file === f.id) ? " · 有批注" : ""}
          </Button>
        ))}
      </View>
      <Media
        key={file.id + String(!!editor)}
        file={file}
        session={session}
        uid={file.id.replace(/-/g, "") + turn.turn}
        marks={review?.marks ?? []}
        editor={editor}
      />
    </View>
  );
}
type Action = (task: () => Promise<boolean>, success?: string) => Promise<void>;
function Grade({ desk, action }: { desk: ReviewDesk; action: Action }) {
  const row = desk.row!,
    value = desk.feedback;
  const [reason, fill] = useState(""),
    [withdraw, open] = useState(false);
  if (row.state === "pending")
    return (
      <Button
        className="work-primary work-begin"
        disabled={desk.busy}
        onClick={() => void action(() => desk.act({ op: "begin" }))}
      >
        开始批阅
      </Button>
    );
  if (row.state === "done" || row.state === "revise")
    return (
      <View className="work-section">
        <Button size="mini" onClick={() => open(!withdraw)}>
          {withdraw ? "取消撤回" : "撤回并更正批阅"}
        </Button>
        {withdraw && (
          <>
            <Textarea
              className="work-input"
              maxlength={300}
              placeholder="填写撤回原因，仅用于操作记录"
              value={reason}
              onInput={(e) => fill(e.detail.value)}
            />
            <Button
              disabled={!reason.trim() || desk.busy}
              onClick={() =>
                void action(async () => {
                  if (
                    !(await confirm(
                      "确认撤回批阅？",
                      "家长将无法打开旧结果，已看过的内容无法收回。请更正后重新发布。",
                      "确认撤回",
                    ))
                  )
                    return false;
                  return desk.act({ op: "withdraw", reason, request: await communityId(), confirmed: true });
                })
              }
            >
              确认撤回
            </Button>
          </>
        )}
      </View>
    );
  if (!desk.editing) return null;
  if (desk.preview)
    return (
      <View className="work-section">
        <Text className="journal-muted">核对孩子、提交次数和批注后发布，家长会收到站内消息。</Text>
        <Text className="journal-byline">
          {row.name} · 第 {row.turn} 次提交
        </Text>
        <View className="work-grid">
          <Button size="mini" disabled={desk.busy} onClick={() => desk.backToEdit()}>
            返回修改
          </Button>
          <Button
            size="mini"
            className="work-primary work-publish"
            disabled={desk.busy}
            onClick={() => void action(async () => desk.publish(await communityId()), "批阅已发布")}
          >
            发布批阅
          </Button>
        </View>
      </View>
    );
  return (
    <View className="work-section">
      <Text className="journal-byline">批阅结果</Text>
      <View className="work-grid">
        <Button
          size="mini"
          className={"work-done" + (value.outcome === "done" ? " work-on" : "")}
          onClick={() => desk.edit({ ...value, outcome: "done", deadline: null })}
        >
          已完成
        </Button>
        <Button
          size="mini"
          disabled={desk.data?.closed}
          className={"work-revise" + (value.outcome === "revise" ? " work-on" : "")}
          onClick={() => desk.edit({ ...value, outcome: "revise" })}
        >
          需订正
        </Button>
      </View>
      <Textarea
        className="work-input work-comment"
        placeholder={
          value.outcome === "revise" ? "请写明需要订正的地方" : "写下批阅总评，或在照片、视频上添加批注"
        }
        value={value.comment}
        maxlength={1500}
        disabled={desk.busy}
        onInput={(e) => desk.edit({ ...value, comment: e.detail.value })}
      />
      {value.outcome === "revise" && (
        <Deadline
          disabled={desk.busy}
          value={value.deadline}
          set={(v) => desk.edit({ ...value, deadline: v })}
        />
      )}
      <Text className="journal-muted">
        {desk.saving ? "正在保存…" : desk.dirty ? "草稿待保存" : "发布前仅批阅老师可见"}
      </Text>
      <View className="work-grid">
        <Button
          size="mini"
          disabled={desk.busy}
          onClick={() =>
            void action(
              async () =>
                (await confirm("放弃这份批阅草稿？", "将返回待批阅，家长可再次替换作业。", "放弃")) &&
                desk.act({ op: "unlock" }),
            )
          }
        >
          放弃草稿
        </Button>
        <Button
          size="mini"
          disabled={desk.busy || desk.saving || !desk.dirty}
          onClick={() => void desk.flush()}
        >
          保存草稿
        </Button>
      </View>
      <Button
        className="work-primary work-preview"
        disabled={desk.busy}
        onClick={() => void desk.showPreview()}
      >
        预览批阅
      </Button>
    </View>
  );
}

function Management({ desk, action }: { desk: ReviewDesk; action: Action }) {
  const data = desk.data!;
  const [show, open] = useState(false),
    [text, set] = useState("");
  return (
    <View className="work-section">
      <Button size="mini" onClick={() => open(!show)}>
        {show ? "收起设置" : "补充说明与收取设置"}
      </Button>
      {show && (
        <>
          <Textarea
            className="work-input"
            placeholder="追加作业要求，保留原始内容"
            value={text}
            maxlength={500}
            onInput={(e) => set(e.detail.value)}
          />
          <Button
            size="mini"
            disabled={desk.busy || !text.trim()}
            onClick={() =>
              void action(async () => {
                if (!(await confirm("发布补充说明？", "本次作业覆盖的家庭都可以看到这条补充。", "发布")))
                  return false;
                const done = await desk.act({
                  op: "supplement",
                  text,
                  request: await communityId(),
                  confirmed: true,
                });
                if (done) set("");
                return done;
              })
            }
          >
            发布说明
          </Button>
          {data.reviewers.length > 0 && (
            <Picker
              range={data.reviewers.map((t) => t.name)}
              onChange={(e) => {
                const next = data.reviewers[Number(e.detail.value)];
                if (next)
                  void action(async () => {
                    if (
                      !(await confirm(
                        "交给" + next.name + "批阅？",
                        "交接后由对方继续，你将不能查看本次提交的学生作品。",
                        "确认交接",
                      ))
                    )
                      return false;
                    return desk.act({
                      op: "handoff",
                      reviewer: next.key,
                      confirmed: true,
                      request: await communityId(),
                    });
                  });
              }}
            >
              <View className="journal-field">选择同班老师交接批阅</View>
            </Picker>
          )}
          {!data.closed && data.rows.some((r) => r.state === "revise") && (
            <Text>有待订正的作业，当前不能停止收取。</Text>
          )}
          {!data.closed && (
            <Button
              size="mini"
              disabled={desk.busy || data.rows.some((r) => r.state === "revise")}
              onClick={() =>
                void action(async () => {
                  if (
                    !(await confirm(
                      "确认停止收取？",
                      "家长将不能再提交或订正，已经交回的作业仍可批阅。",
                      "停止收取",
                    ))
                  )
                    return false;
                  return desk.act({ op: "close", request: await communityId(), confirmed: true });
                })
              }
            >
              停止收取
            </Button>
          )}
        </>
      )}
    </View>
  );
}

type Props = {
  focus: (on: boolean) => void;
  board: TrailBoard;
  session: TrailSession;
  id: string;
  title: string;
  receipt: string;
  hidden: boolean;
  dirty: MutableRefObject<boolean>;
};
function Panel({ desk, board, session, title, dirty, hidden, receipt, focus }: { desk: ReviewDesk } & Props) {
  const data = desk.data,
    staff = desk.role === "staff",
    work = data?.work,
    row = desk.row,
    latest = desk.latest;
  const [filter, select] = useState<RosterFilter>(
      staff && (!!receipt || board.reviewList === "pending") ? "待批阅" : "全部",
    ),
    [query, search] = useState("");
  const [reload, resetForm] = useState(0);
  const [history, compare] = useState(0),
    [hold, pause] = useState(false),
    [problem, warn] = useState("");
  const loading = useRef(false);
  const focused = staff && !!row && !!work && !desk.stale;
  useEffect(() => {
    if (!focused) return;
    focus(true);
    return () => focus(false);
  }, [focus, focused]);
  useEffect(() => {
    if (hidden) return;
    if (focused) Taro.nextTick(() => void Taro.pageScrollTo({ scrollTop: 0, duration: 0 }));
    else if (receipt && ((staff && !!data) || (!staff && row?.event === receipt && !!latest?.review)))
      Taro.nextTick(
        () => void Taro.pageScrollTo({ selector: staff ? "#work-heading" : "#work-released", duration: 0 }),
      );
  }, [focused, staff, receipt, hidden, row?.slot, row?.event, desk.preview, !!data, !!latest?.review]);
  const action: Action = async (task, success) => {
    if (loading.current || hold || desk.busy || desk.stale) return;
    loading.current = true;
    warn("");
    try {
      if (await task()) {
        void board.sync();
        if (success) void Taro.showToast({ title: success, icon: "success" });
      }
    } catch {
      warn("未能确认这次操作，请核对后重试。");
    } finally {
      loading.current = false;
    }
  };
  async function open(slot?: string) {
    if (hold || desk.busy || loading.current) return;
    if (
      (!staff || desk.stale) &&
      dirty.current &&
      !(await confirm(
        "重新读取作业？",
        staff ? "本页未保存的批注将被放弃。" : "未发布的留言和排序不会保留。已上传的临时附件可重新读取。",
        "继续",
      ))
    )
      return;
    if (await desk.open(slot, undefined, desk.stale)) {
      if (!staff) resetForm((n) => n + 1);
      compare(0);
      warn("");
      void board.sync();
      if (staff && !slot)
        Taro.nextTick(() => void Taro.pageScrollTo({ selector: "#work-heading", duration: 0 }));
    }
  }
  useEffect(() => {
    if (
      staff ||
      hidden ||
      !latest?.review ||
      !row?.event ||
      row.read ||
      desk.busy ||
      desk.stale ||
      desk.error
    )
      return;
    let active = true;
    const observer = Taro.createIntersectionObserver(Taro.getCurrentInstance().page ?? {});
    Taro.nextTick(() => {
      if (!active) return;
      observer.relativeToViewport().observe("#work-released", (entry) => {
        if (
          active &&
          (entry.intersectionRatio ?? 0) > 0 &&
          !desk.busy &&
          !desk.stale &&
          row.slot === desk.row?.slot &&
          row.event === desk.row?.event
        ) {
          active = false;
          observer.disconnect();
          void desk.act({ op: "seen" });
        }
      });
    });
    return () => {
      if (active) observer.disconnect();
      active = false;
    };
  }, [
    desk,
    hidden,
    staff,
    row?.slot,
    row?.event,
    row?.read,
    !!latest?.review,
    desk.busy,
    desk.stale,
    desk.error,
  ]);
  const rows = rosterList(data?.rows ?? [], filter).filter((r) => r.name.includes(query.trim()));
  const older = work?.history.find((t) => t.turn === history && t.turn !== row?.turn);
  return (
    <View className="journal-card work-desk">
      <View className="work-head" id="work-heading">
        {focused ? (
          <Button size="mini" className="work-to-list" disabled={desk.busy} onClick={() => void open()}>
            返回名单
          </Button>
        ) : (
          <Text className="journal-title">{staff ? "作业批阅" : "孩子的作业"}</Text>
        )}
        <Button
          size="mini"
          disabled={desk.busy || hold}
          className="work-refresh mini-refresh-button"
          onClick={() => void open(row?.slot)}
        >
          刷新作业
        </Button>
      </View>
      {!data && !desk.error && <Text>正在读取作业…</Text>}
      {data && (
        <>
          {focused ? (
            <Text className="journal-muted">{title}</Text>
          ) : (
            <>
              {staff && <Text className="journal-byline">{boardCounts(data.rows)}</Text>}
              <Text className="journal-muted">
                {data.closed
                  ? "已停止收取"
                  : data.paused
                    ? "批阅老师的任课安排有变，暂停收取，请联系机构。"
                    : data.deadline
                      ? "截止 " + homeworkClock(data.deadline) + "（北京时间）"
                      : "不限提交时间"}
              </Text>
              {data.notices.map((n, i) => (
                <Text key={i}>补充说明 {n}</Text>
              ))}
              {staff && !!data.rows.length && (
                <>
                  <Management desk={desk} action={action} />
                  <View className="work-grid">
                    <Picker
                      range={[...rosterFilters]}
                      value={rosterFilters.indexOf(filter)}
                      onChange={(e) => select(rosterFilters[Number(e.detail.value)] ?? "全部")}
                    >
                      <View className="journal-field">筛选 · {filter}</View>
                    </Picker>
                    <Input
                      className="work-input work-search"
                      value={query}
                      placeholder="搜索学生"
                      maxlength={60}
                      onInput={(e) => search(e.detail.value)}
                    />
                  </View>
                </>
              )}
              {!staff && data.rows.length > 1 && (
                <Text className="journal-muted">请先选择孩子。提交和批阅按孩子分别保留。</Text>
              )}
              {(staff || data.rows.length > 1 || !work) && (
                <ScrollView
                  className="work-roster"
                  scrollY
                  style={{ height: Math.min(516, Math.ceil(rows.length / 2) * 130) + "rpx" }}
                >
                  <View className="work-grid">
                    {rows.map((r, i) => (
                      <Button
                        key={r.slot}
                        size="mini"
                        className={"work-student work-child-" + i + (row?.slot === r.slot ? " work-on" : "")}
                        disabled={hold || desk.busy || r.state === "unbound" || r.state === "exempt"}
                        onClick={() => void open(r.slot)}
                      >
                        <Text>{r.name}</Text>
                        <Text className="work-caption">
                          {workLabel(r.state, r.turn)}
                          {r.late ? " · 迟交" : ""}
                          {staff && r.read ? " · 已读" : ""}
                        </Text>
                      </Button>
                    ))}
                  </View>
                </ScrollView>
              )}
              {!rows.length && (
                <Text className="journal-muted">
                  {!data.rows.length
                    ? "当前没有可查看的学生。"
                    : filter === "待批阅" && !query
                      ? "暂无待批学生，可切换到「全部」查看记录。"
                      : "没有符合条件的学生。"}
                </Text>
              )}
            </>
          )}
          {row && work && !desk.stale && (
            <View key={row.slot} className="work-section work-detail">
              <View className="work-head">
                <Text className="journal-title">
                  {row.name} · {desk.preview ? "预览批阅" : workLabel(row.state, row.turn)}
                </Text>
                {staff && desk.next && !desk.preview && (
                  <Button size="mini" disabled={desk.busy} onClick={() => void open(desk.next?.slot)}>
                    下一份待批
                  </Button>
                )}
              </View>
              {!hidden && latest && (
                <Version
                  key={row.slot + row.turn + String(desk.preview)}
                  first
                  turn={latest}
                  desk={desk}
                  session={session}
                />
              )}
              {!latest && staff && <Text>还没有交回作业。</Text>}
              {staff && <Grade key={row.slot + row.turn + row.state} desk={desk} action={action} />}
              {!staff && maySubmit(row, data.closed || !!data.paused) && (
                <Submission
                  key={row.slot + row.turn + ":" + reload}
                  desk={desk}
                  board={board}
                  session={session}
                  title={title}
                  dirty={dirty}
                  hold={pause}
                />
              )}
              {!desk.preview &&
                work.history.slice(1).map((turn) => (
                  <Button
                    size="mini"
                    key={turn.turn}
                    onClick={() => compare(history === turn.turn ? 0 : turn.turn)}
                  >
                    {history === turn.turn ? "收起" : "对照"}第 {turn.turn} 次提交
                  </Button>
                ))}
              {!hidden && older && !desk.preview && (
                <Version
                  key={row.slot + older.turn}
                  first={false}
                  turn={older}
                  desk={desk}
                  session={session}
                />
              )}
              {work.more && !desk.preview && (
                <Button disabled={desk.busy} onClick={() => void desk.history()}>
                  查看更早的提交
                </Button>
              )}
            </View>
          )}
        </>
      )}
      {staff && desk.stale && desk.dirty && !!desk.feedback.comment && (
        <Text selectable>本页未保存的总评 {desk.feedback.comment}</Text>
      )}
      {!!desk.error && (
        <View className="journal-problem" aria-live="polite">
          {desk.error}
          <Button
            size="mini"
            className="mini-refresh-button"
            disabled={hold || desk.busy}
            onClick={() => void open(row?.slot)}
          >
            重新读取
          </Button>
        </View>
      )}
      {!!problem && <Text className="journal-problem">{problem}</Text>}
      {!!desk.notice && (
        <Text className="journal-byline work-notice" aria-live="polite">
          {desk.notice}
        </Text>
      )}
    </View>
  );
}

export function HomeworkReview(props: Props) {
  const { board, id, receipt, dirty, hidden } = props;
  const [desk, setDesk] = useState<ReviewDesk>();
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const scope = board.scope;
  useEffect(() => {
    if (board.role === "admin") return;
    const d = new ReviewDesk(
      { id, role: board.role, scope },
      (q) => board.call("review", q),
      () => {
        if (board.role === "staff") dirty.current = d.dirty;
        refresh();
      },
    );
    setDesk(d);
    void d.open(undefined, receipt);
    return () => {
      d.close();
      dirty.current = false;
    };
  }, [board, scope, id, receipt, dirty]);
  useEffect(() => {
    if (!desk) return;
    if (hidden) {
      void desk.flush();
      return;
    }
    void desk.recheck();
    const timer = setInterval(() => void desk.recheck(), 30000);
    return () => clearInterval(timer);
  }, [desk, hidden]);
  return desk && desk.base.id === id && desk.base.scope === scope ? <Panel desk={desk} {...props} /> : null;
}
