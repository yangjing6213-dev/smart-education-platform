"use client";
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import {
  Bold,
  Camera,
  Clapperboard,
  Highlighter,
  ImagePlus,
  Minus,
  Smile,
  Type,
  Video,
  Send,
  Undo2,
  Redo2,
} from "lucide-react";
import {
  trailDayLabel,
  classVisibility,
  recipientLabel,
  trailEmojis,
  trailMediaType,
  trailSizes,
  trailToday,
  validTrailContent,
  type TrailBlock,
  type TrailFeed,
  type TrailNote,
} from "../../../../../../packages/contracts/src/growth-trail";
import {
  trailError,
  uploadTrailFile,
  type TrailBoard,
} from "../../../../../../packages/contracts/src/growth-trail-client";
import { blockNode, clipboardBlocks, post, readBlocks, request } from "./trail-dom";
import { Sheet, TrailContent } from "./trail-content";
import { TrailCamera } from "./trail-camera";
import s from "./trail.module.css";
import h from "./homework.module.css";
import { beijingDue } from "../../../../../../packages/contracts/src/homework-review";

type Props = {
  board: TrailBoard;
  item: string;
  feed: TrailFeed;
  note: TrailNote | undefined;
  dirty: MutableRefObject<boolean>;
  busy: boolean;
  filter: string;
};

export function TrailEditor({ board, item, feed, note, dirty, busy, filter }: Props) {
  const { scope, classes } = feed;
  const root = useRef<HTMLDivElement>(null),
    saved = useRef<Range | null>(null);
  const fontSize = useRef(18),
    height = useRef(0),
    manual = useRef(false),
    active = useRef(true),
    cancel = useRef(false);
  const files = useRef<HTMLInputElement>(null),
    video = useRef<HTMLInputElement>(null);
  const own = useRef(new Set<string>()),
    known = useRef(new Set<string>());
  const uploadLock = useRef(false),
    target = useRef(note?.id ?? "");
  const [collect, setCollect] = useState(false);
  const [cutoff, setCutoff] = useState("");
  const [day, setDay] = useState(note?.day ?? trailToday()),
    [classRef, setClassRef] = useState(note?.classRef ?? (filter || classes[0]?.ref || ""));
  const [format, setFormat] = useState({ size: 18, foreColor: "#174737", hiliteColor: "#ffefa8" });
  const [emojis, setEmojis] = useState(false),
    [manualSize, setManualSize] = useState(false);
  const [hint, setHint] = useState(""),
    [sending, setSending] = useState(""),
    [hasFiles, setHasFiles] = useState(false);
  const [audience, setAudience] = useState<{ ref: string; count: number | null }>();
  const recipients = audience?.ref === classRef ? audience.count : undefined;
  const checked = !!note || typeof recipients === "number";
  const [preview, setPreview] = useState<TrailBlock[] | null>(null),
    [consent, setConsent] = useState(false);
  useEffect(() => {
    if (!preview || note) return;
    let active = true;
    void board.countRecipients(classRef).then(
      count => { if (active) setAudience({ ref: classRef, count }); },
      () => { if (active) setAudience({ ref: classRef, count: null }); },
    );
    return () => { active = false; };
  }, [preview, note, board, classRef]);
  const audienceText = note ? "更新仅对原接收范围中仍有权限的家庭可见。"
    : recipients === undefined ? "正在核对接收家庭…"
    : recipients === null ? "暂时无法核对接收家庭，请返回编辑后重试。"
    : recipientLabel(recipients);
  const [camera, setCamera] = useState<"image" | "video" | null>(null);
  const [retry, setRetry] = useState<(File | TrailBlock)[]>([]);
  const selected = classes.find((c) => c.ref === classRef);
  const locked = busy || !!sending;
  const adapt = () => {
    const el = root.current;
    if (!el || manual.current) return;
    el.style.height = "auto";
    el.style.height = el.scrollHeight + 2 + "px";
    height.current = el.offsetHeight;
  };
  useEffect(() => {
    active.current = true;
    const el = root.current!;
    el.replaceChildren(
      ...(note?.content ?? []).map((block) => {
        if ("id" in block) known.current.add(block.id);
        return blockNode(block);
      }),
    );
    adapt();
    function beforeUnload(e: BeforeUnloadEvent) {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    window.addEventListener("beforeunload", beforeUnload);
    window.addEventListener("resize", adapt);
    const drafts = own.current;
    return () => {
      active.current = false;
      dirty.current = false;
      window.removeEventListener("beforeunload", beforeUnload);
      window.removeEventListener("resize", adapt);
      for (const id of drafts) void request("discard", { scope, id }).catch(() => {});
    };
  }, [scope, note, dirty]);

  function remember() {
    const sel = window.getSelection();
    if (sel?.rangeCount && root.current?.contains(sel.getRangeAt(0).commonAncestorContainer))
      saved.current = sel.getRangeAt(0).cloneRange();
  }
  function selection() {
    const sel = window.getSelection()!;
    const el = root.current!;
    const prior = saved.current;
    el.focus({ preventScroll: true });
    let range = prior;
    if (!range || !el.contains(range.commonAncestorContainer)) {
      range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
    }
    sel.removeAllRanges();
    sel.addRange(range);
    return range;
  }
  function changed() {
    dirty.current = true;
    remember();
    adapt();
    setHasFiles(!!root.current?.querySelector("[data-trail-id]"));
  }
  function insert(blocks: TrailBlock[]) {
    if (!blocks.length) return;
    const range = selection();
    range.deleteContents();
    const fragment = document.createDocumentFragment();
    for (const block of blocks) fragment.append(blockNode(block));
    if (blocks.at(-1)?.type !== "text") fragment.append(document.createTextNode("\u200b"));
    const last = fragment.lastChild!;
    range.insertNode(fragment);
    range.setStartAfter(last);
    range.collapse(true);
    saved.current = range.cloneRange();
    selection();
    changed();
    setEmojis(false);
  }
  function command(key: string, value = "") {
    selection();
    if (key === "fontSize") {
      fontSize.current = Number(value);
      document.execCommand("styleWithCSS", false, "false");
      document.execCommand("fontSize", false, "7");
      setFormat((old) => ({ ...old, size: Number(value) }));
      applySize(Number(value));
    } else {
      document.execCommand("styleWithCSS", false, "true");
      document.execCommand(key, false, value);
    }
    changed();
  }
  function applySize(size: number) {
    for (const el of root.current!.querySelectorAll<HTMLElement>('font[size="7"]')) {
      el.style.fontSize = size + "px";
      el.removeAttribute("size");
    }
  }
  const discard = (id: string) => {
    own.current.delete(id);
    void request("discard", { scope, id }).catch(() => {});
  };
  async function upload(list: (File | TrailBlock)[]) {
    if (!selected || !list.length || uploadLock.current) return;
    const count = list.filter((item) => item instanceof File).length;
    let index = 0;
    uploadLock.current = true;
    cancel.current = false;
    dirty.current = true;
    setRetry([]);
    setHint("");
    try {
      for (const [i, file] of list.entries()) {
        if (!active.current || cancel.current) break;
        if (!(file instanceof File)) {
          insert([file]);
          continue;
        }
        index++;
        const mime = trailMediaType(file.type, file.name);
        if (!mime || !file.size) {
          setHint("请选择 JPG、PNG、WebP 照片或 MP4、MOV、WebM 视频。");
          continue;
        }
        let id = "";
        const status = (n: number) => setSending(`正在上传 ${index}/${count} · ${n}%`);
        status(0);
        try {
          ({ id } = await request("upload", { scope, classRef, size: file.size, mime }));
          own.current.add(id);
          await uploadTrailFile(
            file.size,
            (start, length) => file.slice(start, start + length).arrayBuffer(),
            (part, bytes) => post(`/growth-trail/media/${id}/parts/${part}`, bytes),
            status,
            () => active.current && !cancel.current,
          );
          if (!active.current || cancel.current) {
            discard(id);
            break;
          }
          known.current.add(id);
          insert([{ type: mime.startsWith("image/") ? "image" : "video", id }]);
        } catch (error) {
          if (id) discard(id);
          if (active.current && !cancel.current) {
            setHint(trailError(error));
            setRetry(list.slice(i));
          }
          break;
        }
      }
    } finally {
      uploadLock.current = false;
      if (active.current) setSending("");
    }
  }
  function prepare() {
    if (locked || uploadLock.current) return;
    const value = readBlocks(root.current!, known.current);
    if (!selected || !trailDayLabel(day)) {
      setHint("请选择有效班级和日期。");
      return;
    }
    if (!validTrailContent(value)) {
      setHint("请先写下文字，或添加照片和视频。");
      root.current!.focus();
      return;
    }
    if (!target.current) target.current = crypto.randomUUID();
    setHint("");
    setConsent(false);
    setAudience(undefined);
      setPreview(value);
  }
  async function publish() {
    if (!preview || !checked || locked || !selected) return;
    const pending = [...own.current];
    // Do not discard an attachment while the server is finalizing this note.
    const included = new Set(preview.flatMap((b) => ("id" in b ? [b.id] : [])));
    for (const id of included) own.current.delete(id);
    const done = await board.publish({
      classRef,
      day,
      id: target.current,
      version: note?.version ?? 0,
      content: preview,
      ...(collect && !note && item === "作业" ? {collect: { deadline: cutoff ? beijingDue(cutoff.slice(0,10), cutoff.slice(11,16)) : null }} : {}),
      confirmed: true,
      ...(!note && typeof recipients === "number" ? { expectedRecipients: recipients } : {}),
      ...(consent ? { mediaAuthorized: true } : {}),
    });
    if (!done && active.current) {
      for (const id of pending) own.current.add(id);
      setPreview(null);
    }
  }
  return (
    <section className={s.card} aria-label={item === "作业" ? "编辑作业" : "编辑成长轨迹"}>
      <div className={s.fields}>
        <label>
          班级
          <select
            data-choice-managed=""
            value={classRef}
            disabled={!!note || locked || hasFiles}
            onChange={(e) => setClassRef(e.target.value)}
          >
            {classes.map((c) => (
              <option value={c.ref} key={c.ref}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          日期
          <input
            type="date"
            value={day}
            onChange={(e) => setDay(e.target.value)}
            disabled={locked}
          />
        </label>
        <strong>{trailDayLabel(day).split("  ")[1]}</strong>
      </div>
      <div className={s.paper}>
        <div
          className={s.toolbar}
          role="group"
          aria-label="文字和附件"
          onMouseDown={(e) => {
            remember();
            if ((e.target as Element).closest("button")) e.preventDefault();
          }}
        >
          <select
            data-choice-managed=""
            aria-label="字号"
            value={format.size}
            onChange={(e) => command("fontSize", e.target.value)}
          >
            {trailSizes.map((size) => (
              <option key={size} value={size}>
                {size} 号
              </option>
            ))}
          </select>
          <button title="加粗" aria-label="加粗" onClick={() => command("bold")}>
            <Bold size={18} />
          </button>
          {(["foreColor", "hiliteColor"] as const).map((key) => {
            const name = key === "foreColor" ? "字体颜色" : "背景颜色";
            return (
              <label key={key} title={name} className={s.color}>
                {key === "foreColor" ? <Type size={18} /> : <Highlighter size={18} />}
                <input
                  aria-label={name}
                  type="color"
                  value={format[key]}
                  onChange={(event) => {
                    const value = event.target.value;
                    setFormat((prev) => ({ ...prev, [key]: value }));
                    command(key, value);
                  }}
                />
                <span style={{ background: format[key] }} />
              </label>
            );
          })}
          <button
            aria-label="分隔线"
            title="插入分隔线"
            onClick={() => insert([{ type: "divider" }])}
          >
            <Minus size={19} />
          </button>
          <button aria-label="表情" aria-expanded={emojis} onClick={() => setEmojis((v) => !v)}>
            <Smile size={19} />
          </button>
          <button aria-label="撤销" title="撤销" onClick={() => command("undo")}>
            <Undo2 size={17} />
          </button>
          <button aria-label="重做" title="重做" onClick={() => command("redo")}>
            <Redo2 size={17} />
          </button>
          <div className={s.tools}>
            <button disabled={locked} onClick={() => files.current?.click()}>
              <ImagePlus size={17} />
              图片
            </button>
            <button disabled={locked} onClick={() => video.current?.click()}>
              <Video size={17} />
              视频
            </button>
            <button disabled={locked} onClick={() => setCamera("image")}>
              <Camera size={17} />
              拍照
            </button>
            <button disabled={locked} onClick={() => setCamera("video")}>
              <Clapperboard size={17} />
              录像
            </button>
          </div>
        </div>
        <input
          type="file"
          hidden
          ref={files}
          multiple
          aria-label="添加照片"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            void upload(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
        <input
          type="file"
          hidden
          ref={video}
          multiple
          aria-label="添加视频"
          accept="video/mp4,video/webm,video/quicktime,.mov"
          onChange={(e) => {
            void upload(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
        {emojis && (
          <div className={s.emojis}>
            {trailEmojis.map((text) => (
              <button
                key={text}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insert([{ type: "text", text }])}
              >
                {text}
              </button>
            ))}
          </div>
        )}
        <div
          ref={root}
          className={s.editor}
          role="textbox"
          aria-label={item + "内容"}
          aria-multiline="true"
          contentEditable={!busy}
          suppressContentEditableWarning
          data-empty={item === "作业" ? "请填写日期对应的作业内容" : "今天班里有什么值得记住的瞬间？"}
          onMouseUp={remember}
          onKeyUp={remember}
          onBlur={remember}
          onFocus={remember}
          onPointerUp={() => {
            if (height.current && Math.abs(root.current!.offsetHeight - height.current) > 3) {
              manual.current = true;
              setManualSize(true);
            }
          }}
          onLoadCapture={adapt}
          onLoadedMetadataCapture={adapt}
          onInput={() => {
            applySize(fontSize.current);
            changed();
          }}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files.length) void upload(Array.from(e.dataTransfer.files));
            else if (e.dataTransfer.getData("text/plain"))
              insert([{ type: "text", text: e.dataTransfer.getData("text/plain") }]);
          }}
          onPaste={(e) => {
            e.preventDefault();
            remember();
            const clipboard = e.clipboardData,
              html = clipboard.getData("text/html"),
              text = clipboard.getData("text/plain");
            if (uploadLock.current) {
              setHint("正在插入附件，请稍后再粘贴。");
              return;
            }
            const { items, hasExternal } = clipboardBlocks(
              html,
              known.current,
              Array.from(clipboard.files),
            );
            if (text && !items.some((b) => !(b instanceof File) && b.type === "text"))
              items.unshift({ type: "text", text });
            if (items.every((b): b is TrailBlock => !(b instanceof File))) insert(items);
            else void upload(items);
            if (hasExternal) setHint("未插入仅含链接的图片。请复制图片本身或从本地添加。");
          }}
        />
        <div className={s.resize}>
          <span>可粘贴图文，也可拖入照片或视频</span>
          <button
            className={s.quiet}
            onClick={() => {
              manual.current = !manual.current;
              setManualSize(manual.current);
              if (manual.current) root.current!.style.height = "450px";
              else adapt();
            }}
          >
            {manualSize ? "恢复自适应" : "调整高度"}
          </button>
        </div>
      </div>
      {item === "作业" && !note && <div className={h.collect}>
        <label><input type="checkbox" checked={collect} disabled={locked}
          onChange={e=>{setCollect(e.target.checked);dirty.current=true;}}/>需要交回</label>
        {collect ? <>
          <label>截止时间（选填，北京时间）<input type="datetime-local" value={cutoff} disabled={locked}
            onChange={e=>{setCutoff(e.target.value);dirty.current=true;}}/></label>
          <small>按孩子收取，超过截止时间仍可提交并标记迟交。发布后请用补充说明更正要求。</small>
        </> : <small>只发布作业内容，家长无需提交照片或视频。</small>}
      </div>}
      {hint && (
        <p role="alert" className={s.warn}>
          {hint}
        </p>
      )}
      {retry.length > 0 && (
        <div className={s.actions}>
          <button className={s.quiet} onClick={() => void upload(retry)}>
            重试上传
          </button>
          <button
            className={s.quiet}
            onClick={() => {
              setRetry([]);
              setHint("");
            }}
          >
            忽略未上传附件
          </button>
        </div>
      )}
      {sending && (
        <div role="status" className={s.actions}>
          {sending}
          <button
            onClick={() => {
              cancel.current = true;
            }}
          >
            取消上传
          </button>
        </div>
      )}
      <footer className={s.row}>
        <small>{classVisibility}</small>
        <div className={s.actions}>
          {note && (
            <button
              className={s.quiet}
              disabled={locked}
              onClick={() => {
                if (!dirty.current || window.confirm("放弃这次修改？")) void board.open(note.id);
              }}
            >
              取消编辑
            </button>
          )}
          <button
            className={s.primary}
            disabled={locked || !!retry.length || !selected}
            onClick={prepare}
          >
            <Send size={17} />
            {note ? "更新" + item : "发布"}
          </button>
        </div>
      </footer>
      {camera && (
        <TrailCamera
          kind={camera}
          close={() => setCamera(null)}
          save={(file) => {
            setCamera(null);
            void upload([file]);
          }}
        />
      )}
      {preview && (
        <Sheet
          title={(note ? "确认更新" : "确认发布") + item + "？"}
          close={() => setPreview(null)}
          busy={busy}
        >
          <p>
            {selected?.name} · {trailDayLabel(day)}
          </p>
          <p className={recipients === 0 || recipients === null ? s.warn : undefined} role="status">{audienceText}</p>
          {collect&&<p>需要交回 · {cutoff ? cutoff.replace("T"," ")+" 截止（北京时间）" : "不限提交时间"}</p>}
          <TrailContent blocks={preview} />
          <p>
            请核对班级和内容。{classVisibility}。
            {note && item !== "作业" && "原有点赞和评论会保留。"}
          </p>
          {preview.some((b) => "id" in b) && (
            <label className={s.consent}>
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              已获得所需授权，并检查照片、视频中的隐私信息
            </label>
          )}
          <div className={s.actions}>
            <button disabled={busy} onClick={() => setPreview(null)}>
              继续编辑
            </button>
            <button
              className={s.primary}
              disabled={busy || !checked || (!consent && preview.some((b) => "id" in b))}
              onClick={() => void publish()}
            >
              {note ? "确认更新" : recipients === 0 ? "确认无家庭接收，仍发布" : "确认发布"}
            </button>
          </div>
        </Sheet>
      )}
    </section>
  );
}
