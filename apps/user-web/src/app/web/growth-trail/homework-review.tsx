"use client";
import { useEffect, useReducer, useRef, useState, type MutableRefObject } from "react";
import { Check, ChevronRight, Play, Clock3, RefreshCw, UserRound, BookOpenCheck } from "lucide-react";
import {
  type WorkTurn,
  type Feedback,
  type TimeMark,
  type WorkMark,
  type HomeworkFile,
} from "../../../../../../packages/contracts/src/growth-trail";
import type { TrailBoard } from "../../../../../../packages/contracts/src/growth-trail-client";
import {
  ReviewDesk,
  boardCounts,
  homeworkClock,
  beijingDue,
  rosterFilters,
  rosterList,
  workLabel,
  videoClock,
  type RosterFilter,
} from "../../../../../../packages/contracts/src/homework-review";
import { mediaPath } from "./trail-dom";
import { HomeworkImage } from "./homework-image";
import s from "./homework.module.css";

const request = () => ({ confirmed: true as const, request: crypto.randomUUID() });
const deadline = (raw: string) => (raw ? beijingDue(raw.slice(0, 10), raw.slice(11, 16)) : null);

function Movie({
  file,
  marks,
  editor,
}: {
  file: HomeworkFile;
  marks: WorkMark[];
  editor: ReviewDesk | undefined;
}) {
  const player = useRef<HTMLVideoElement>(null);
  const [position, at] = useState(0),
    [comment, set] = useState(""),
    [failed, fail] = useState(false);
  const list = marks
    .filter((m): m is TimeMark => m.kind === "time" && m.file === file.id)
    .sort((a, b) => a.second - b.second);
  return (
    <div className={s.block}>
      <div className={s.line}>
        <strong>视频</strong>
        <small>{videoClock(file.seconds)}</small>
      </div>
      <video
        ref={player}
        preload="metadata"
        playsInline
        controls
        src={mediaPath(file.id)}
        onTimeUpdate={(e) => at(Math.min(file.seconds, Math.floor(e.currentTarget.currentTime)))}
        onError={() => fail(true)}
      />
      {failed && <span role="alert">视频暂时无法播放，请刷新作业或换用小程序查看。</span>}
      {list.map((m, i) => (
        <div key={i} className={s.line}>
          <button
            onClick={() => {
              if (player.current) {
                player.current.currentTime = m.second;
                void player.current.play().catch(() => fail(true));
              }
            }}
          >
            <Play size={15} />
            {videoClock(m.second)}
          </button>
          <span className={s.grow}>{m.text}</span>
          {editor && <button onClick={() => editor.marks(marks.filter((a) => a !== m))}>删除评语</button>}
        </div>
      ))}
      {editor && (
        <div className={s.line}>
          <input
            className={s.grow}
            aria-label="视频评语"
            placeholder="暂停在要讲解的位置，写下评语"
            maxLength={240}
            value={comment}
            onFocus={() => player.current?.pause()}
            onChange={(e) => set(e.target.value)}
          />
          <button
            disabled={!comment.trim() || failed}
            onClick={() => {
              player.current?.pause();
              const second = Math.min(file.seconds, Math.floor(player.current?.currentTime ?? position));
              const updated: WorkMark[] = [
                ...marks,
                { kind: "time", file: file.id, second, text: comment.trim() },
              ];
              editor.marks(updated);
              if (editor.feedback.marks === updated) set("");
            }}
          >
            添加到 {videoClock(position)}
          </button>
        </div>
      )}
    </div>
  );
}

function FeedbackSummary({
  value,
  corrected,
  at,
}: {
  value: Feedback;
  corrected: boolean;
  at: string | null;
}) {
  return (
    <div className={s.feedback}>
      <div className={s.line}>
        <strong>{value.outcome === "revise" ? "需订正" : "已完成"}</strong>
        {corrected && <span className={s.badge}>老师已更正</span>}
        {at && <small>{homeworkClock(at)} 发布</small>}
      </div>
      {value.comment && <p>{value.comment}</p>}
      {value.deadline && <small>订正截止时间为北京时间 {homeworkClock(value.deadline)}</small>}
    </div>
  );
}

function Version({ desk, turn, first }: { desk: ReviewDesk; turn: WorkTurn; first: boolean }) {
  const edit = first && desk.editing;
  const review = edit ? desk.feedback : turn.review;
  const editor = edit && !desk.preview ? desk : undefined;
  const marks = review?.marks ?? [];
  const block = useRef<HTMLDivElement>(null);
  const read = desk.row?.read;
  const event = desk.row?.event;
  useEffect(() => {
    const node = block.current;
    if (
      !node ||
      !first ||
      desk.role !== "parent" ||
      !turn.review ||
      !event ||
      read ||
      desk.stale ||
      desk.busy ||
      desk.error
    )
      return;
    let active = true;
    const observer = new IntersectionObserver((entries) => {
      if (
        active &&
        entries.some((e) => e.intersectionRatio > 0) &&
        document.visibilityState === "visible" &&
        !desk.busy &&
        !desk.stale &&
        event === desk.row?.event
      ) {
        active = false;
        observer.disconnect();
        void desk.act({ op: "seen" });
      }
    });
    const watch = () => {
      observer.disconnect();
      if (active && document.visibilityState === "visible") observer.observe(node);
    };
    document.addEventListener("visibilitychange", watch);
    watch();
    return () => {
      active = false;
      observer.disconnect();
      document.removeEventListener("visibilitychange", watch);
    };
  }, [first, turn.review, event, read, desk, desk.stale, desk.busy, desk.error]);
  return (
    <div className={s.block}>
      <div className={s.line}>
        <strong>第 {turn.turn} 次提交</strong>
        <small>{homeworkClock(turn.at)}</small>
        {turn.late && <span className={s.late}>迟交</span>}
      </div>
      {turn.message && <p>家长留言 {turn.message}</p>}
      {review && !editor && (
        <div ref={block}>
          <FeedbackSummary value={review} at={turn.gradedAt} corrected={turn.corrected} />
        </div>
      )}
      {turn.files.map((file, i) =>
        file.type === "video" ? (
          <Movie key={file.id} file={file} marks={marks} editor={editor} />
        ) : (
          <HomeworkImage key={file.id} file={file.id} number={i + 1} marks={marks} editor={editor} />
        ),
      )}
    </div>
  );
}

function Grade({ desk, sync }: { desk: ReviewDesk; sync: () => void }) {
  const row = desk.row!,
    value = desk.feedback;
  const [reason, setReason] = useState("");
  const act = async (done: Promise<boolean>) => {
    if (await done) sync();
  };
  if (row.state === "pending")
    return (
      <button className={s.primary} onClick={() => void act(desk.act({ op: "begin" }))}>
        开始批阅
      </button>
    );
  if (row.state === "revise" || row.state === "done")
    return (
      <details>
        <summary>撤回并更正批阅</summary>
        <div className={s.block}>
          <p>撤回后，家长将无法打开旧批阅。已经看过的内容无法收回。</p>
          <input
            aria-label="撤回原因"
            placeholder="填写撤回原因，仅用于操作记录"
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <button
            disabled={!reason.trim()}
            onClick={() => {
              if (window.confirm("确认撤回这份批阅并重新编辑？"))
                void act(desk.act({ op: "withdraw", reason, ...request() }));
            }}
          >
            确认撤回
          </button>
        </div>
      </details>
    );
  if (!desk.editing) return null;
  if (desk.preview)
    return (
      <div className={s.line}>
        <strong className={s.grow}>
          {row.name} · 第 {row.turn} 次提交
        </strong>
        <button onClick={() => desk.backToEdit()}>返回修改</button>
        <button className={s.primary} onClick={() => void act(desk.publish(crypto.randomUUID()))}>
          发布批阅
        </button>
      </div>
    );
  return (
    <div className={s.block}>
      <div className={s.line}>
        <strong>批阅结果</strong>
        <button
          aria-pressed={value.outcome === "done"}
          onClick={() => desk.edit({ ...value, outcome: "done", deadline: null })}
        >
          已完成
        </button>
        <button
          disabled={desk.data?.closed}
          aria-pressed={value.outcome === "revise"}
          onClick={() => desk.edit({ ...value, outcome: "revise" })}
        >
          需订正
        </button>
      </div>
      <label>
        批阅总评
        <textarea
          rows={4}
          maxLength={1500}
          value={value.comment}
          placeholder={
            value.outcome === "revise"
              ? "写清需要订正的地方，便于孩子修改。"
              : "写下给孩子的反馈，或在照片、视频上添加批注。"
          }
          onChange={(e) => desk.edit({ ...value, comment: e.target.value })}
        />
      </label>
      {value.outcome === "revise" && (
        <label>
          订正截止时间（选填，北京时间）
          <input
            type="datetime-local"
            value={value.deadline?.slice(0, 16) ?? ""}
            onChange={(e) => desk.edit({ ...value, deadline: deadline(e.target.value) })}
          />
        </label>
      )}
      <div className={s.line}>
        <small className={s.grow}>
          {desk.saving ? "正在保存…" : desk.dirty ? "草稿待保存" : "发布前仅批阅老师可见"}
        </small>
        <button
          onClick={() => {
            if (window.confirm("放弃这份批阅草稿？家长将可以替换本次提交。"))
              void act(desk.act({ op: "unlock" }));
          }}
        >
          放弃草稿
        </button>
        <button disabled={!desk.dirty || desk.saving} onClick={() => void desk.flush()}>
          保存草稿
        </button>
        <button className={s.primary} onClick={() => void desk.showPreview()}>
          预览批阅
        </button>
      </div>
    </div>
  );
}

function Management({ desk, sync }: { desk: ReviewDesk; sync: () => void }) {
  const [text, setText] = useState(""),
    [teacher, setTeacher] = useState("");
  const data = desk.data!;
  async function after(result: Promise<boolean>) {
    if (await result) {
      setText("");
      setTeacher("");
      sync();
    }
  }
  return (
    <details className={s.manage}>
      <summary>补充说明与收取设置</summary>
      <div className={s.block}>
        <div className={s.line}>
          <input
            className={s.grow}
            aria-label="补充说明"
            maxLength={500}
            value={text}
            placeholder="为这份作业追加说明，保留原始要求"
            onChange={(e) => setText(e.target.value)}
          />
          <button
            disabled={!text.trim()}
            onClick={() => {
              if (window.confirm("确认向收到本次作业的家庭发布补充说明？"))
                void after(desk.act({ op: "supplement", text, ...request() }));
            }}
          >
            发布说明
          </button>
        </div>
        {data.reviewers.length > 0 && (
          <div className={s.line}>
            <select
              aria-label="接手批阅的老师"
              data-choice-managed=""
              value={teacher}
              onChange={(e) => setTeacher(e.target.value)}
            >
              <option value="">选择同班老师</option>
              {data.reviewers.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.name}
                </option>
              ))}
            </select>
            <button
              disabled={!teacher}
              onClick={() => {
                if (window.confirm("确认交接本次作业？交接后由对方继续批阅，你将不能查看学生作品。"))
                  void after(desk.act({ op: "handoff", reviewer: teacher, ...request() }));
              }}
            >
              交接批阅
            </button>
          </div>
        )}
        {!data.closed && data.rows.some((r) => r.state === "revise") && (
          <small>有待订正的作业，当前不能停止收取。</small>
        )}
        {!data.closed && (
          <div>
            <button
              disabled={data.rows.some((r) => r.state === "revise")}
              onClick={() => {
                if (window.confirm("停止收取后，所有家庭都不能再提交或订正。已交作业仍可批阅。确认停止？"))
                  void after(desk.act({ op: "close", ...request() }));
              }}
            >
              停止收取
            </button>
          </div>
        )}
      </div>
    </details>
  );
}

function DeskPanel({ desk, board, pending }: { desk: ReviewDesk; board: TrailBoard; pending: boolean }) {
  const [filter, setFilter] = useState<RosterFilter>(pending ? "待批阅" : "全部");
  const [search, setSearch] = useState("");
  const row = desk.row,
    data = desk.data,
    work = data?.work,
    staff = desk.role === "staff";
  const rows = rosterList(data?.rows ?? [], filter).filter((r) => r.name.includes(search.trim()));
  const history = work?.history ?? [];
  const box = useRef<HTMLDivElement>(null);
  const sync = () => void board.sync();
  useEffect(() => {
    if (desk.preview || (!staff && row?.event)) {
      box.current?.scrollIntoView({ block: "start" });
    }
  }, [desk.preview, staff, row?.event, row?.slot]);
  const open = async (slot?: string) => {
    if (desk.stale && desk.dirty && !window.confirm("已有新版本，放弃本页未保存的修改并读取最新内容？"))
      return;
    if (await desk.open(slot, undefined, desk.stale)) {
      if (slot) requestAnimationFrame(() => box.current?.scrollIntoView({ block: "start" }));
      sync();
    }
  };
  return (
    <section className={s.desk} aria-label={staff ? "作业批阅" : "孩子的作业"}>
      <header className={s.line}>
        <BookOpenCheck size={22} />
        <h2 className={s.grow}>{staff ? "作业批阅" : "孩子的作业"}</h2>
        <button disabled={desk.busy} onClick={() => void open(row?.slot)}>
          <RefreshCw size={15} />
          刷新作业
        </button>
      </header>
      {!data && !desk.error && <p role="status">正在读取作业…</p>}
      {data && (
        <>
          <div className={s.line}>
            {staff && <strong className={s.grow}>{boardCounts(data.rows)}</strong>}
            <span className={s.time}>
              <Clock3 size={16} />
              {data.closed
                ? "已停止收取"
                : data.paused
                  ? "批阅老师的任课安排有变，暂停收取，请联系机构。"
                  : data.deadline
                    ? "截止 " + homeworkClock(data.deadline) + "（北京时间）"
                    : "不限提交时间"}
            </span>
          </div>
          {data.notices.map((msg, i) => (
            <p key={i}>补充说明 {msg}</p>
          ))}
          {staff && !!data.rows.length && <Management desk={desk} sync={sync} />}
          {staff ? (
            <div className={s.line} aria-label="筛选学生">
              {rosterFilters.map((item) => (
                <button key={item} aria-pressed={filter === item} onClick={() => setFilter(item)}>
                  {item}
                </button>
              ))}
              <input
                aria-label="搜索学生"
                type="search"
                placeholder="搜索学生"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          ) : (
            data.rows.length > 1 && <p>请先选择孩子。每个孩子的提交和批阅分别记录。</p>
          )}
          <div className={staff && row && work && !desk.stale ? s.split : s.block}>
            <div className={s.roster}>
              {rows.map((r) => (
                <button
                  key={r.slot}
                  data-student=""
                  aria-pressed={row?.slot === r.slot}
                  disabled={desk.busy || r.state === "unbound" || r.state === "exempt"}
                  onClick={() => void open(r.slot)}
                >
                  <UserRound size={17} />
                  <span className={s.grow}>
                    {r.name}
                    <small>
                      {workLabel(r.state, r.turn)}
                      {r.late ? " · 迟交" : ""}
                      {r.read && staff ? " · 家长已读" : ""}
                    </small>
                  </span>
                  {row?.slot === r.slot ? <Check size={17} /> : <ChevronRight size={16} />}
                </button>
              ))}
              {!rows.length && (
                <small>
                  {!data.rows.length
                    ? "当前没有可查看的学生。"
                    : filter === "待批阅" && !search
                      ? "暂无待批学生，可切换到「全部」查看记录。"
                      : "没有符合条件的学生。"}
                </small>
              )}
            </div>
            {row && work && !desk.stale && (
              <div className={s.student} ref={box}>
                <header className={s.line}>
                  <h3 className={s.grow}>
                    {row.name} · {desk.preview ? "预览批阅" : workLabel(row.state, row.turn)}
                  </h3>
                  {staff && desk.next && !desk.preview && (
                    <button disabled={desk.busy} onClick={() => void open(desk.next?.slot)}>
                      下一份待批
                      <ChevronRight size={15} />
                    </button>
                  )}
                </header>
                {desk.preview && <p>请核对孩子、提交次数和批注，发布后家长会收到站内消息。</p>}
                {desk.latest ? (
                  <Version
                    key={row.slot + row.turn + String(desk.preview)}
                    first
                    turn={desk.latest}
                    desk={desk}
                  />
                ) : (
                  <p>还没有交回作业。</p>
                )}
                {!staff &&
                  !data.closed &&
                  !data.paused &&
                  ["missing", "pending", "revise"].includes(row.state) && (
                    <small>请在「同芯相伴」小程序的「课后作业」中提交照片或视频。</small>
                  )}
                {staff && (
                  <fieldset disabled={desk.busy} className={s.block}>
                    <Grade key={row.slot + row.turn + row.state} desk={desk} sync={sync} />
                  </fieldset>
                )}
                {!desk.preview &&
                  history.slice(1).map((turn) => (
                    <details key={turn.turn}>
                      <summary>
                        对照第 {turn.turn} 次提交 · {homeworkClock(turn.at)}
                      </summary>
                      <Version desk={desk} turn={turn} first={false} />
                    </details>
                  ))}
                {work.more && !desk.preview && (
                  <button disabled={desk.busy} onClick={() => void desk.history()}>
                    查看更早的提交
                  </button>
                )}
              </div>
            )}
          </div>
        </>
      )}
      {staff && desk.stale && desk.dirty && desk.feedback.comment && (
        <p>本页未保存的总评 {desk.feedback.comment}</p>
      )}
      {desk.error && (
        <div className={s.warn} role="alert">
          {desk.error}{" "}
          <button disabled={desk.busy} onClick={() => void open(row?.slot)}>
            重新读取
          </button>
        </div>
      )}
      {desk.notice && (
        <span role="status" className={s.notice}>
          {desk.notice}
        </span>
      )}
    </section>
  );
}

export function HomeworkReview({
  board,
  id,
  receipt,
  dirty,
}: {
  board: TrailBoard;
  id: string;
  receipt: string;
  dirty: MutableRefObject<boolean>;
}) {
  const [desk, setDesk] = useState<ReviewDesk>();
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const scope = board.scope;
  useEffect(() => {
    if (board.role === "admin") return;
    const session = new ReviewDesk(
      { id, scope, role: board.role },
      (q) => board.call("review", q),
      () => {
        dirty.current = session.dirty;
        refresh();
      },
    );
    setDesk(session);
    void session.open(undefined, receipt);
    const recheck = () => {
      if (document.visibilityState === "visible") void session.recheck();
      else void session.flush();
    };
    const timer = window.setInterval(recheck, 30000);
    const guard = (e: BeforeUnloadEvent) => {
      if (session.dirty) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    document.addEventListener("visibilitychange", recheck);
    window.addEventListener("beforeunload", guard);
    return () => {
      session.close();
      dirty.current = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", recheck);
      window.removeEventListener("beforeunload", guard);
    };
  }, [board, id, receipt, scope, dirty]);
  return desk && desk.base.id === id && desk.base.scope === scope ? (
    <DeskPanel
      desk={desk}
      board={board}
      pending={board.role === "staff" && (!!receipt || board.reviewList === "pending")}
    />
  ) : null;
}
