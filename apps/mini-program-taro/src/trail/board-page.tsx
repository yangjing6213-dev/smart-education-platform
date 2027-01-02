import { Button, Picker, Text, View } from "@tarojs/components";
import Taro, { useDidHide, useDidShow, useRouter, useUnload } from "@tarojs/taro";
import { useRef, useState } from "react";
import { trailDayLabel, trailId, type TrailKind } from "../../../../packages/contracts/src/growth-trail";
import { emptyBoard, TrailBoard } from "../../../../packages/contracts/src/growth-trail-client";
import { useOrganizationPageSession } from "../auth/runtime-session";
import { hasRoleAccess } from "../auth/role-gate";
import { confirm } from "./files";
import { JournalEditor } from "./editor";
import { publicationClient } from "./publication";
import { JournalReader } from "./reader";
import { HomeworkReview } from "./review";
import { collectionLabel } from "../../../../packages/contracts/src/homework-review";
import "./index.css";
import "./review.css";

export function ClassPublications({ kind }: { kind: TrailKind }) {
  const homework = kind === "homework";
  const item = homework ? "作业" : "笔记";
  const session = useOrganizationPageSession();
  const { params } = useRouter();
  const id = params.id;
  const boardRef = useRef<TrailBoard | null>(null),
    owner = useRef<typeof session.snapshot | null>(null);
  const shown = useRef(false),
    generation = useRef(0),
    dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const [state, update] = useState(emptyBoard),
    [hidden, hide] = useState(true),
    [focused, setFocused] = useState(false);
  function stopTimer() {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  }
  function clear() {
    boardRef.current?.close();
    boardRef.current = null;
    owner.current = null;
    dirty.current = false;
    update(emptyBoard);
  }
  function verify() {
    if (!shown.current) return;
    if (owner.current && session.snapshot !== owner.current) {
      clear();
      void enter();
      return;
    }
    void boardRef.current?.sync();
  }
  async function enter() {
    const entry = ++generation.current;
    stopTimer();
    if (!boardRef.current || session.snapshot !== owner.current || !boardRef.current.scope) {
      clear();
      try {
        const auth = await session.restore();
        if (!shown.current || entry !== generation.current) return;
        const role = hasRoleAccess(auth, "ADMIN")
          ? "admin"
          : hasRoleAccess(auth, "STAFF")
            ? "staff"
            : hasRoleAccess(auth, "PARENT")
              ? "parent"
              : null;
        if (!role || session.snapshot !== auth) {
          hide(false);
          if (auth.status === "SIGNED_OUT")
            void Taro.redirectTo({ url: "/pages/auth/login/index" });
          else
            update({
              ...emptyBoard,
              error:
                auth.status === "READY"
                  ? homework
                    ? "请使用有权限的老师、家长或机构管理员账号查看班级作业。"
                    : "请用有权限的家长、老师或机构管理员账号打开班级笔记。"
                  : "登录状态暂时无法读取，请重试。",
            });
          return;
        }
        if (homework) void Taro.setNavigationBarTitle({ title: role === "staff" ? "发布作业" : "课后作业" });
        const call = publicationClient((path, data) => session.postAuthenticated(path, data), kind);
        owner.current = auth;
        const board = new TrailBoard(call, role, (s) => {
          if (session.snapshot === auth) update(s);
          else {
            clear();
            update({ ...emptyBoard, error: "登录账号或机构已变化，请重新进入。" });
          }
        });
        boardRef.current = board;
        hide(false);
        if (homework && role === "staff" && (params.pending==="1" || params.receipt))
          void board.start(trailId(id) ? id : "", "", params.pending==="1"?"pending":"assigned");
        else void board.start(trailId(id) ? id : "");
      } catch {
        if (entry === generation.current) {
          hide(false);
          update({ ...emptyBoard, error: "暂时无法连接，请重试。" });
        }
      }
    } else {
      hide(false);
      verify();
    }
    if (entry === generation.current && shown.current) timer.current = setInterval(verify, 30000);
  }
  useDidShow(() => {
    void Taro.hideShareMenu({ menus: ["shareAppMessage", "shareTimeline"] }).catch(() => {});
    shown.current = true;
    void enter();
  });
  useDidHide(() => {
    shown.current = false;
    generation.current++;
    hide(true);
    stopTimer();
  });
  useUnload(() => {
    generation.current++;
    stopTimer();
    boardRef.current?.close();
  });
  const { feed, note, mode, filter, busy, error } = state,
    board = boardRef.current;
  const teacher = board?.role === "staff",
    admin = board?.role === "admin";
  async function change(next: () => void) {
    if (
      busy ||
      (dirty.current &&
        !(await confirm("放弃未发布的内容？", "离开后，本次尚未发布的编辑不会保存。", "放弃")))
    )
      return;
    dirty.current = false;
    next();
    void Taro.pageScrollTo({ scrollTop: 0, duration: 100 });
  }
  return (
    <View className="journal" style={{ visibility: hidden ? "hidden" : "visible" }}>
      {!focused && <>
      <Button
        className={teacher || admin ? "journal-back" : "parent-return"}
        disabled={busy}
        onClick={() =>
          void change(() => {
            if (!teacher && !admin) {
              void Taro.reLaunch({ url: "/pages/parent/home/index" });
              return;
            }
            if (Taro.getCurrentPages().length > 1) {
              void Taro.navigateBack();
              return;
            }
            void Taro.redirectTo({
              url: admin
                ? "/pages/admin/community/index"
                : teacher
                  ? "/pages/staff/workbench/index"
                  : "/pages/parent/home/index",
            });
          })
        }
      >
        {teacher || admin ? "返回工作台" : "返回首页"}
      </Button>
      <View className="journal-heading">
        <View className="journal-heading-text">{homework ? (teacher ? "发布作业" : "课后作业") : "今日成长轨迹"}</View>
        <Text className="journal-muted">
          {homework
            ? (teacher ? (board?.reviewList ? "选择作业和学生，查看作品并发布批阅。" : "选择班级和日期，发布时可要求家长交回作业。") : admin ? "只读查看当前校区已发布的作业。" : "查看老师布置的作业，按要求交回照片或视频，查收批阅。")
            : admin
            ? "只读查看当前校区已发布的班级笔记。"
            : teacher
              ? "记录班级里的学习与生活，发布给本班家长。"
              : "读一读老师发布的班级日常，和孩子聊聊今天。"}
        </Text>
      </View>
      </>}
      {error && (
        <View className="journal-problem">
          {error}
          <Button
            className="mini-refresh-button"
            size="mini"
            disabled={busy}
            onClick={() => {
              if (board && note && mode === "read") void board.refreshNote();
              else void change(() => {
                clear();
                void enter();
              });
            }}
          >
            重新读取
          </Button>
        </View>
      )}
      {!board || !feed ? (
        !error && <Text>正在读取班级{item}…</Text>
      ) : (
        <>
          {homework&&!focused&&teacher&&<View className="work-tabs">
            {(["","assigned","pending"] as const).map((mode,i)=><Button key={i} size="mini" className={"work-tab-"+i+((board.reviewList||"")===mode?" work-on":"")} disabled={busy}
              onClick={()=>void change(()=>void board.start("",filter,mode||undefined))}>{["布置作业","作业批阅","仅看待批"][i]}</Button>)}
          </View>}
          {!focused && mode === "read" && teacher && !board.reviewList && !!feed.classes.length && (
            <Button onClick={() => void change(() => board.compose())} disabled={busy}>
              {homework ? "新建作业" : "写笔记"}
            </Button>
          )}
          {mode !== "read" && teacher && feed.classes.length > 0 ? (
            <JournalEditor
              key={feed.scope + (note?.id ?? "new") + filter}
              session={session}
              item={item}
              board={board}
              filter={filter}
              note={note}
              feed={feed}
              busy={busy}
              dirty={dirty}
            />
          ) : note ? (
            <>
            {!focused && <JournalReader
              key={feed.scope + note.id}
              item={item}
              board={board}
              note={note}
              session={session}
              busy={busy}
              onEdit={() => void change(() => board.compose(true))}
            />}
            {homework && !admin && note.collection && (!teacher || note.collection.assigned) && <HomeworkReview key={feed.scope+note.id} board={board}
              focus={setFocused} id={note.id} session={session} title={note.excerpt||"照片与视频"} receipt={id===note.id?params.receipt||"":""} dirty={dirty} hidden={hidden}/>}
            {homework&&teacher&&note.collection&&!note.collection.assigned&&<Text className="journal-muted">本次作业由其他老师批阅。</Text>}
            </>
          ) : (
            <View className="journal-card">
              {!feed.classes.length
                ? admin
                  ? "当前校区还没有已发布的班级" + item
                  : teacher
                    ? "暂无负责的班级"
                    : "暂无已绑定的班级"
                : feed.records.length
                  ? (homework ? "请选择一份班级作业" : "请选择一篇班级笔记")
                  : board.reviewList==="pending"?"目前没有待批作业":board.reviewList?"没有需要你批阅的作业":"还没有班级" + item}
              {board.role === "parent" && !feed.classes.length && (
                <Button
                  onClick={() => void Taro.navigateTo({ url: "/pages/parent/binding/index" })}
                >
                  查看家长关系绑定
                </Button>
              )}
            </View>
          )}
          {!focused && <View className="journal-card">
            <View className="journal-title">{teacher ? "发布记录" : "班级" + item}</View>
            {feed.classes.length > 1 && (
              <Picker
                mode="selector"
                range={["全部班级", ...feed.classes.map((c) => c.name)]}
                value={feed.classes.findIndex((c) => c.ref === filter) + 1}
                disabled={busy}
                onChange={(e) => {
                  const ref = feed.classes[Number(e.detail.value) - 1]?.ref ?? "";
                  void change(() => void board.start("", ref,board.reviewList));
                }}
              >
                <View className="journal-field">
                  {feed.classes.find((c) => c.ref === filter)?.name ?? "全部班级"} ﹀
                </View>
              </Picker>
            )}
            {!feed.records.length && (
              <Text className="journal-muted">
                {teacher ? "发布后的" + item + "会保存在这里。" : "老师发布后会自动显示在这里。"}
              </Text>
            )}
            {feed.records.map((r) => (
              <View
                key={r.id}
                className={"journal-record" + (note?.id === r.id ? " journal-current" : "")}
                onClick={() => void change(() => void board.open(r.id))}
              >
                <View className="journal-row">
                  <Text className="journal-byline">{r.className}</Text>
                  <Button
                    size="mini"
                    disabled={busy}
                    ariaLabel={"打开" + r.className + trailDayLabel(r.day) + "的" + item}
                  >
                    {note?.id === r.id ? "正在阅读" : "打开" + item}
                  </Button>
                </View>
                <View className="journal-muted">{trailDayLabel(r.day)}</View>
                <View className="journal-excerpt">{r.excerpt || "照片与视频"}</View>
                {r.collection && !admin && <Text className="work-badge">{collectionLabel(r.collection,teacher)}</Text>}
                {r.mediaCount > 0 && <View className="journal-muted">{r.mediaCount} 个附件</View>}
                {r.reported && r.mine && <View className="journal-muted">待核查</View>}
              </View>
            ))}
            {feed.more && (
              <Button onClick={() => void board.more()} disabled={busy}>
                更多记录
              </Button>
            )}
          </View>}
        </>
      )}
    </View>
  );
}
