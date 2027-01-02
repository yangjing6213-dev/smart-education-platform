"use client";

import { useEffect, useRef, useState, type MutableRefObject } from "react";
import {
  BookOpen,
  Check,
  Copy,
  MessageCircle,
  PenLine,
  Plus,
  Share2,
  ThumbsUp,
  Trash2,
} from "lucide-react";
import { encodeTrailLinkQr } from "../../../../../../packages/contracts/src/credential-qr";
import {
  trailDayLabel,
  trailId,
  trailShareUrl,
  type TrailComment,
  type TrailKind,
  type TrailNote,
  type TrailRole,
} from "../../../../../../packages/contracts/src/growth-trail";
import {
  emptyBoard,
  TrailBoard,
} from "../../../../../../packages/contracts/src/growth-trail-client";
import { request, adminRequest, adminHomeworkRequest, homeworkRequest } from "./trail-dom";
import { TrailEditor } from "./trail-editor";
import { Sheet, TrailContent } from "./trail-content";
import s from "./trail.module.css";
import { HomeworkReview } from "./homework-review";
import { collectionLabel } from "../../../../../../packages/contracts/src/homework-review";
import h from "./homework.module.css";

export function TrailLanding({ path }: { path: string | null }) {
  useEffect(() => {
    const id = location.hash.slice(1);
    if (trailId(id)) window.location.replace(path ? path + "#" + id : "/web/login#trail=" + id);
  }, [path]);
  return (
    <main id="main-content">
      <h1>今日成长轨迹</h1>
      <a href={path ?? "/web/login"}>打开我的班级</a>
    </main>
  );
}

function Share({ id, close }: { id: string; close: () => void }) {
  const link = trailShareUrl(id),
    qr = encodeTrailLinkQr(link);
  const input = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied("已复制链接");
    } catch {
      input.current?.select();
      setCopied("已选中链接，请手动复制。");
    }
  }
  return (
    <Sheet title="分享今日成长轨迹" close={close}>
      <svg
        data-trail-qr
        className={s.qr}
        role="img"
        aria-label="班级笔记二维码"
        viewBox={`0 0 ${qr.length} ${qr.length}`}
        shapeRendering="crispEdges"
      >
        <rect width="100%" height="100%" fill="#fff" />
        <path
          fill="#10291e"
          d={qr.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1Z` : ""))).join("")}
        />
      </svg>
      <p>
        仅限本班获准的家长、任课老师和本校区机构管理员阅读。扫码或打开链接后，须登录有权限的账号。
      </p>
      <input
        aria-label="分享链接"
        readOnly
        ref={input}
        onFocus={(e) => e.target.select()}
        value={link}
      />
      <div className={s.actions}>
        <button className={s.primary} onClick={() => void copy()}>
          {copied === "已复制链接" ? <Check size={18} /> : <Copy size={18} />}复制链接
        </button>
        <span role="status">{copied}</span>
      </div>
    </Sheet>
  );
}

function when(iso: string) {
  const d = new Date(Date.parse(iso) + 8 * 3600000);
  return d.toISOString().slice(5, 16).replace("T", " ");
}
function Reading({ board, note, busy, dirty, onEdit, homework }: {
  board: TrailBoard;
  note: TrailNote;
  busy: boolean;
  dirty: MutableRefObject<boolean>;
  onEdit: () => void;
  homework: boolean;
}) {
  const readOnly = board.role === "admin";
  const item = homework ? "作业" : "笔记";
  const [share, setShare] = useState(false);
  const [text, setText] = useState(""),
    [reply, setReply] = useState<TrailComment | null>(null),
    [edit, setEdit] = useState<TrailComment | null>(null);
  const form = useRef<HTMLTextAreaElement>(null);
  const currentId = useRef("");
  useEffect(() => {
    dirty.current = text !== (edit?.text ?? "");
    return () => { dirty.current = false; };
  }, [text, edit, dirty]);
  function focus() {
    form.current?.focus({ preventScroll: true });
    form.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  function select(action: "edit" | "reply" | "cancel", entry?: TrailComment) {
    if (action !== "cancel") {
      if ((action === "edit" ? edit : reply)?.id === entry?.id) return focus();
      if (
        text !== (edit?.text ?? "") &&
        (action === "edit" || edit || reply) &&
        !window.confirm("切换评论会清空尚未发送的内容，确认放弃？")
      )
        return;
    }
    setEdit(action === "edit" ? entry! : null);
    setReply(action === "reply" ? entry! : null);
    if (action === "edit") setText(entry!.text);
    else if (action === "cancel" || edit || reply) setText("");
    currentId.current = "";
    if (action !== "cancel") focus();
  }
  async function comment() {
    if (!text.trim()) return;
    if (!currentId.current) currentId.current = crypto.randomUUID();
    const ok = await (edit
      ? board.interact("edit-comment", {
          commentId: edit.id,
          version: edit.version,
          text: text.trim(),
        })
      : board.interact("comment", {
          commentId: currentId.current,
          text: text.trim(),
          ...(reply ? { replyTo: reply.id } : {}),
        }));
    if (ok) select("cancel");
  }
  function like(c?: TrailComment) {
    const likeable = c ?? note;
    const label = (likeable.liked ? "取消点赞" : "点赞") + (c ? "评论" : "笔记");
    return (
      <button
        disabled={busy}
        aria-label={label}
        aria-pressed={likeable.liked}
        className={s.social}
        onClick={() =>
          void board.interact("like", { ...(c ? { commentId: c.id } : {}), liked: !likeable.liked })
        }
      >
        <span className={s.thumb}>
          <ThumbsUp size={18} fill="currentColor" />
        </span>
        <span>
          {likeable.liked ? "已赞" : c ? "赞" : "点赞"} {likeable.likeCount}
        </span>
      </button>
    );
  }
  function report(c?: TrailComment) {
    if ((c ?? note).reported) return <small>{note.mine ? "收到举报，请核查" : "已举报"}</small>;
    if ((c ?? note).mine) return null;
    return (
      <button
        className={s.quiet}
        disabled={busy}
        onClick={() => {
          if (window.confirm("确认向发布老师反馈这条内容？"))
            void board.interact("report", c ? { commentId: c.id } : {});
        }}
      >
        举报
      </button>
    );
  }
  return (
    <article className={s.card} data-trail-note>
      <header className={s.row}>
        <div>
          <h2>{note.className}</h2>
          <small>
            {trailDayLabel(note.day)}
            {note.version > 1 ? " · 已编辑" : ""}
          </small>
        </div>
        {!readOnly && !note.mine && report()}
        {!readOnly && note.mine && !note.collection && (
          <div className={s.actions}>
            <button className={s.quiet} disabled={busy} onClick={onEdit}>
              <PenLine size={16} />
              编辑{item}
            </button>
            <button
              className={s.quiet}
              disabled={busy}
              onClick={() => {
                const question = homework
                  ? "确认删除这份作业及其附件？"
                  : "确认删除这篇笔记及全部附件和评论？分享链接也会失效。";
                if (window.confirm(question))
                  void board.remove();
              }}
            >
              <Trash2 size={16} />
              删除{item}
            </button>
          </div>
        )}
      </header>
      <TrailContent blocks={note.content} admin={readOnly} />
      {!homework && (readOnly ? (
        <small>
          点赞 {note.likeCount} · 评论 {note.commentCount}
        </small>
      ) : (
        <div className={s.socials}>
          {like()}
          <button onClick={focus} className={s.social}>
            <span>
              <MessageCircle size={19} fill="currentColor" />
            </span>
            评论 {note.commentCount}
          </button>
          <button onClick={() => setShare(true)} className={s.social}>
            <span>
              <Share2 size={18} fill="currentColor" />
            </span>
            分享
          </button>
        </div>
      ))}
      {!homework && <section className={s.conversation} aria-label="班级评论">
        <h3>
          班级评论 <small>{note.commentCount}</small>
        </h3>
        {!readOnly && (
          <>
            {(reply || edit) && (
              <div className={s.row}>
                <strong>{edit ? "编辑我的评论" : "回复 " + reply?.author}</strong>
                <button className={s.quiet} disabled={busy} onClick={() => select("cancel")}>
                  取消
                </button>
              </div>
            )}
            <textarea
              ref={form}
              disabled={busy}
              rows={3}
              aria-label="评论内容"
              placeholder="写下想和老师、家长分享的话…"
              maxLength={2000}
              value={text}
              onChange={(e) => {
                currentId.current = "";
                setText(e.target.value);
              }}
            />
            <div className={s.row}>
              <small>评论对本班和本校区机构管理员可见，请勿填写孩子全名或联系方式</small>
              <button
                disabled={busy || !text.trim()}
                className={s.primary}
                onClick={() => void comment()}
              >
                {edit ? "保存评论" : reply ? "发送回复" : "发表评论"}
              </button>
            </div>
          </>
        )}
        {note.comments.map((c) => (
          <div data-trail-comment className={s.comment} key={c.id}>
            <div className={s.row}>
              <strong>
                {c.author}
                {c.mine ? "（我）" : ""}
                {c.replyTo && (
                  <>
                    {" "}
                    <small>回复</small> {c.replyLabel}
                  </>
                )}
              </strong>
              <small>
                {when(c.createdAt)}
                {c.version > 1 && !c.deleted ? " · 已编辑" : ""}
              </small>
            </div>
            {c.replyTo && (
              <small className={s.quote}>
                {note.comments.find((parent) => parent.id === c.replyTo)?.text.slice(0, 90) ||
                  "原评论已删除"}
              </small>
            )}
            <p>{c.deleted ? "评论已删除" : c.text}</p>
            {readOnly && !c.deleted && <small>点赞 {c.likeCount}</small>}
            {!readOnly && !c.deleted && (
              <div className={s.actions}>
                {like(c)}
                <button disabled={busy} onClick={() => select("reply", c)} className={s.quiet}>
                  回复
                </button>
                {c.mine && (
                  <button disabled={busy} onClick={() => select("edit", c)} className={s.quiet}>
                    编辑
                  </button>
                )}
                {(c.mine || (note.mine && c.reported)) && (
                  <button
                    disabled={busy}
                    className={s.quiet}
                    onClick={async () => {
                      if (!window.confirm("确定删除这条评论？")) return;
                      if (
                        (await board.interact("remove-comment", {
                          commentId: c.id,
                          version: c.version,
                        })) &&
                        (reply?.id === c.id || edit?.id === c.id)
                      )
                        select("cancel");
                    }}
                  >
                    删除
                  </button>
                )}
                {report(c)}
              </div>
            )}
          </div>
        ))}
        {note.moreComments && (
          <button disabled={busy} onClick={() => void board.moreComments()}>
            加载更多评论
          </button>
        )}
      </section>}
      {!homework && share && <Share id={note.id} close={() => setShare(false)} />}
    </article>
  );
}

export function TrailPanel({ role, kind = "trail" }: { role: TrailRole; kind?: TrailKind }) {
  const homework = kind === "homework";
  const item = homework ? "作业" : "笔记";
  const boardRef = useRef<TrailBoard | null>(null),
    dirty = useRef(false);
  const [state, changed] = useState(emptyBoard);
  const [receipt, setReceipt] = useState("");
  const [reload, setReload] = useState(0);
  const area = useRef<HTMLDivElement>(null);
  const canLeave = () =>
    !dirty.current || window.confirm("尚有未发布的内容，确认离开并放弃这次编辑？");
  useEffect(() => {
    const call = role === "admin"
      ? homework ? adminHomeworkRequest : adminRequest
      : homework ? homeworkRequest : request;
    const board = new TrailBoard(call, role, changed);
    boardRef.current = board;
    const id = location.hash.slice(1);
    const message = new URLSearchParams(location.search).get("receipt") || "";
    setReceipt(message);
    void board.start(trailId(id) ? id : "", "", homework && message && role==="staff" ? "assigned" : undefined);
    const refresh = () => {
      if (document.visibilityState === "visible") void board.sync();
    };
    function openMessage(event: Event) {
      if (!(event instanceof CustomEvent) || !(event.target instanceof HTMLAnchorElement)) return;
      const dialog = event.target.closest("dialog");
      const target = event.detail?.id;
      if (homework !== (event.detail?.kind === "homework") || !dialog?.open || !trailId(target) || !board.scope || board.scope !== event.detail.scope) return;
      event.preventDefault();
      if (board.state.busy || !canLeave()) return;
      dirty.current = false;
      dialog.close();
      const receipt = typeof event.detail.receipt === "string" ? event.detail.receipt : "";
      setReceipt(receipt);
      history.replaceState(history.state, "", location.pathname + (receipt?"?receipt="+encodeURIComponent(receipt):"") + "#" + target);
      void board.start(target,"",receipt && role==="staff" ? "assigned" : undefined).then(() => {
        if (boardRef.current === board) area.current?.scrollIntoView({ block: "start" });
      });
    }
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
    if (homework || role !== "admin") window.addEventListener("trail-inbox-open", openMessage);
    return () => {
      board.close();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("trail-inbox-open", openMessage);
    };
  }, [role, reload, homework]);
  const board = boardRef.current;
  const { note, feed, busy, error, mode, filter } = state;
  const staff = role === "staff";
  const change = (action: () => void) => {
    if (busy || !canLeave()) return;
    dirty.current = false;
    setReceipt("");
    if (location.hash || location.search) history.replaceState(null, "", location.pathname);
    action();
    area.current?.scrollIntoView({ block: "start" });
  };
  return (
    <div className={s.board} data-trail-role={role}>
      <header className={staff && homework && board && feed && mode === "new" ? `${s.heading} ${h.writing}` : s.heading}>
        <div>
          <h1>{homework ? (staff ? "发布作业" : "课后作业") : "今日成长轨迹"}</h1>
          <p>
            {homework
              ? (staff ? (board?.reviewList ? "选择作业和学生，查看已交回的作品并发布批阅。" : "选择班级和日期，发布作业时可要求家长交回。") : role === "admin" ? "只读查看当前校区已发布的作业。" : "查看作业要求和老师已发布的批阅，交回作业请用小程序。")
              : role === "admin"
              ? "只读查看当前校区已发布的班级笔记与互动。"
              : staff
                ? "记录班级里的学习与生活，分享给本班家长。"
                : "读一读老师分享的班级日常，和孩子聊聊今天。"}
          </p>
        </div>
        {staff && mode === "read" && board && !board.reviewList && !!feed?.classes.length && (
          <button
            className={s.primary}
            disabled={busy}
            onClick={() => change(() => board.compose())}
          >
            <Plus size={18} />
            {homework ? "新建作业" : "写笔记"}
          </button>
        )}
      </header>
      {staff && homework && board && feed && <nav className={h.tabs} aria-label="作业功能">
        <button disabled={busy} aria-pressed={!board.reviewList} onClick={()=>change(()=>void board.start("",filter))}>布置作业</button>
        <button disabled={busy} aria-pressed={board.reviewList==="assigned"} onClick={()=>change(()=>void board.start("",filter,"assigned"))}>作业批阅</button>
        <button disabled={busy} aria-pressed={board.reviewList==="pending"} onClick={()=>change(()=>void board.start("",filter,"pending"))}>仅看待批</button>
      </nav>}
      {error && (
        <div className={s.warn} role="alert">
          {error}
          <button
            disabled={busy}
            onClick={() => {
              if (board && note && mode === "read") void board.refreshNote();
              else if (canLeave()) setReload((r) => r + 1);
            }}
          >
            重新读取
          </button>
        </div>
      )}
      {!feed || !board ? (
        busy || !error ? (
          <p role="status">正在读取班级{item}…</p>
        ) : null
      ) : (
        <div className={s.grid}>
          <div ref={area} className={s.main}>
            {mode !== "read" && staff && feed.classes.length > 0 ? (
              <TrailEditor
                key={feed.scope + (note?.id ?? "new") + filter}
                dirty={dirty}
                item={item}
                board={board}
                feed={feed}
                note={note}
                busy={busy}
                filter={filter}
              />
            ) : note ? (
              <>
              <Reading
                key={feed.scope + note.id}
                note={note}
                board={board}
                busy={busy}
                dirty={dirty}
                homework={homework}
                onEdit={() => change(() => board.compose(true))}
              />
              {homework && role !== "admin" && note.collection && (role==="parent" || note.collection.assigned) &&
                <HomeworkReview key={feed.scope+note.id+receipt} board={board} id={note.id} receipt={receipt} dirty={dirty}/>}
              {homework && staff && note.collection && !note.collection.assigned && <p>本次作业由其他老师批阅。</p>}
              </>
            ) : (
              <div className={s.blank}>
                <BookOpen size={34} />
                <h2>
                  {!feed.classes.length
                    ? role === "admin"
                      ? "当前校区还没有已发布的班级" + item
                      : staff
                        ? "暂无负责的班级"
                        : "暂无已绑定的班级"
                    : feed.records.length
                      ? (homework ? "请选择一份班级作业" : "请选择一篇班级笔记")
                      : board.reviewList==="pending"?"目前没有待批作业":board.reviewList?"没有需要你批阅的作业":"还没有班级" + item}
                </h2>
                {role === "parent" && !feed.classes.length && (
                  <a href="/web/parent/binding">查看家长关系绑定</a>
                )}
              </div>
            )}
          </div>
          <aside className={s.rail}>
            <h2>
              <BookOpen size={21} />
              {staff ? "发布记录" : "班级" + item}
            </h2>
            {feed.classes.length > 1 && (
              <select
                data-choice-managed=""
                aria-label="按班级筛选"
                disabled={busy}
                value={filter}
                onChange={(e) => {
                  const value = e.currentTarget.value;
                  change(() => void board.start("", value,board.reviewList));
                }}
              >
                <option value="">全部班级</option>
                {feed.classes.map((c) => (
                  <option key={c.ref} value={c.ref}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
            {!feed.records.length && (
              <p>{staff ? "发布后的" + item + "会保存在这里。" : "老师发布后会自动显示在这里。"}</p>
            )}
            {feed.records.map((r) => (
              <button
                className={s.record}
                aria-current={note?.id === r.id ? "true" : undefined}
                disabled={busy}
                key={r.id}
                onClick={() => change(() => void board.open(r.id))}
              >
                <small>{trailDayLabel(r.day)}</small>
                <strong>{r.className}</strong>
                <span>{r.excerpt || "照片与视频"}</span>
                  {r.collection && role!=="admin" && <small>{collectionLabel(r.collection,staff)}</small>}
                {homework ? (
                  <small>{[r.mediaCount ? `${r.mediaCount} 个附件` : "", r.reported && r.mine ? "待核查" : ""].filter(Boolean).join(" · ")}</small>
                ) : (
                  <small>
                    {r.mediaCount ? `${r.mediaCount} 个附件 · ` : ""}
                    {r.likeCount} 赞 · {r.commentCount} 条评论
                    {r.reported && r.mine ? " · 待核查" : ""}
                  </small>
                )}
              </button>
            ))}
            {feed.more && (
              <button disabled={busy} onClick={() => void board.more()}>
                更多记录
              </button>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
