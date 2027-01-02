import { Button, Checkbox, CheckboxGroup, Editor, Picker, Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import {
  trailDayLabel,
  classVisibility,
  recipientLabel,
  trailEmojis,
  trailRecord,
  trailSizes,
  trailToday,
  validTrailContent,
  type TrailBlock,
  type TrailFeed,
  type TrailMedia,
  type TrailNote,
} from "../../../../packages/contracts/src/growth-trail";
import {
  trailError,
  type TrailBoard,
} from "../../../../packages/contracts/src/growth-trail-client";
import { communityId } from "../community/client";
import { blocksToDelta, deltaToBlocks, videoMarker } from "./blocks";
import {
  chooseAttachments,
  pastedAttachment,
  attach,
  confirm,
  releaseDownload,
  type TrailSession,
  type Attachment,
} from "./files";
import { Deadline } from "./review";
import { homeworkClock } from "../../../../packages/contracts/src/homework-review";
import { JournalContent } from "./reader";

const colors = [
  "#193c32",
  "#166754",
  "#2486c5",
  "#473e9f",
  "#d25337",
  "#a33561",
  "#95621d",
  "#ffffff",
];
const highlights = [
  "#fff2aa",
  "#d9f2d3",
  "#cceafc",
  "#ebddff",
  "#ffe1ca",
  "#fcd7df",
  "#274a3f",
  "#ffffff",
];
type Props = {
  board: TrailBoard;
  item: string;
  filter: string;
  session: TrailSession;
  feed: TrailFeed;
  note?: TrailNote;
  busy: boolean;
  dirty: { current: boolean };
};

function readEditor(editor: Taro.EditorContext) {
  return new Promise<unknown>((resolve, reject) =>
    editor.getContents({
      success: (result) => {
        if (trailRecord(result) && result.delta) resolve(result.delta);
        else reject(new Error("读取失败"));
      },
      fail: reject,
    }),
  );
}

export function JournalEditor({ board, item, filter, session, feed, note, busy, dirty }: Props) {
  const { classes, scope } = feed;
  const [collect,setCollect]=useState(false),[deadline,setDeadline]=useState<string|null>(null);
  const [day, setDay] = useState(note?.day ?? trailToday()),
    [ref, setRef] = useState(note?.classRef ?? (filter || classes[0]?.ref || ""));
  const [initialized, setInitialized] = useState(false),
    [box, setBox] = useState(0),
    [palette, setPalette] = useState("");
  const [status, setStatus] = useState(""),
    [problem, setProblem] = useState("");
  const [filesInUse, setFilesInUse] = useState(false),
    [retry, setRetry] = useState<Attachment[]>([]);
  const [audience, setAudience] = useState<{ ref: string; count: number | null }>();
  const recipients = audience?.ref === ref ? audience.count : undefined;
  const checked = !!note || typeof recipients === "number";
  const [preview, setPreview] = useState<TrailBlock[] | null>(null),
    [consent, setConsent] = useState(false);
  useEffect(() => {
    if (!preview || note) return;
    let active = true;
    void board.countRecipients(ref).then(
      count => { if (active) setAudience({ ref: ref, count }); },
      () => { if (active) setAudience({ ref: ref, count: null }); },
    );
    return () => { active = false; };
  }, [preview, note, board, ref]);
  const audienceText = note ? "更新仅对原接收范围中仍有权限的家庭可见。"
    : recipients === undefined ? "正在核对接收家庭…"
    : recipients === null ? "暂时无法核对接收家庭，请返回编辑后重试。"
    : recipientLabel(recipients);
  const [videos, setVideos] = useState<TrailMedia[]>([]);
  const context = useRef<Taro.EditorContext | null>(null),
    alive = useRef(true),
    preparing = useRef(false),
    publishing = useRef(false),
    uploading = useRef(false),
    cancel = useRef(false),
    id = useRef(note?.id ?? "");
  const known = useRef(new Map<string, TrailMedia>()),
    paths = useRef(new Map<string, string>()),
    local = useRef(new Map<string, string>());
  const drafts = useRef(new Set<string>()),
    downloads = useRef(new Set<string>()),
    videoCount = useRef(0);
  const index = classes.findIndex((c) => c.ref === ref),
    selected = classes[index];
  const locked = busy || !!status || !initialized;
  useEffect(() => {
    alive.current = true;
    const temporary = drafts.current,
      stored = downloads.current;
    return () => {
      alive.current = false;
      dirty.current = false;
      for (const path of stored) releaseDownload(path);
      for (const file of temporary) void board.call("discard", { scope, id: file }).catch(() => {});
    };
  }, [scope, board, dirty]);

  function register(media: TrailMedia, path: string) {
    const source = media.type === "image" ? path : videoMarker(++videoCount.current);
    known.current.set(source, media);
    paths.current.set(media.id, source);
    if (path) local.current.set(media.id, path);
    return source;
  }
  function track(delta: unknown) {
    const parsed = deltaToBlocks(delta, known.current);
    setFilesInUse(parsed.pending.length > 0 || parsed.blocks.some((b) => "id" in b));
    setVideos(parsed.blocks.filter((b): b is TrailMedia => b.type === "video"));
  }
  async function load(editor: Taro.EditorContext) {
    context.current = editor;
    if (!note) {
      setInitialized(true);
      return;
    }
    setStatus("正在读取原" + item + "…");
    try {
      for (const block of note.content) {
        if (!("id" in block) || paths.current.has(block.id)) continue;
        let path = "";
        if (block.type === "image") {
          path = await session.downloadTrailMedia(block.id);
          if (!alive.current) {
            releaseDownload(path);
            return;
          }
          downloads.current.add(path);
        }
        register(block, path);
      }
      const delta = blocksToDelta(note.content, paths.current);
      await new Promise<void>((resolve, reject) =>
        editor.setContents({ delta, success: () => resolve(), fail: reject }),
      );
      if (!alive.current) return;
      track(delta);
      dirty.current = false;
      setInitialized(true);
      setProblem("");
    } catch {
      setProblem("原" + item + "未能完整读取，请重新加载后再编辑。");
    } finally {
      if (alive.current) setStatus("");
    }
  }
  function init() {
    Taro.createSelectorQuery()
      .select("#journal-editor")
      .context((result) => {
        const ctx = result?.context as Taro.EditorContext | undefined;
        if (ctx) void load(ctx);
        else setProblem("编辑器暂时无法打开，请重新加载。");
      })
      .exec();
  }
  async function insert(media: TrailMedia, path: string) {
    const src = register(media, path);
    const editor = context.current!;
    await new Promise<void>((resolve, reject) => {
      if (media.type === "image")
        editor.insertImage({
          src,
          alt: "班级照片",
          width: "100%",
          success: () => resolve(),
          fail: reject,
        });
      else editor.insertText({ text: src, success: () => resolve(), fail: reject });
    });
    // A native success callback alone does not ensure the attachment actually landed.
    const delta = await readEditor(editor);
    if (!deltaToBlocks(delta, known.current).blocks.some((b) => "id" in b && b.id === media.id))
      throw new Error("未能插入附件");
    track(delta);
  }
  const active = () => alive.current && !cancel.current;
  async function send(files: Attachment[], pasted = false) {
    if (!files.length || uploading.current || !selected) return;
    uploading.current = true;
    cancel.current = false;
    dirty.current = true;
    setProblem("");
    setRetry([]);
    try {
      for (const [i, file] of files.entries()) {
        if (!active()) break;
        const progress = (n: number) => setStatus(`上传中 ${i + 1}/${files.length} · ${n}%`);
        progress(0);
        try {
          const media = await attach(file, board, session, ref, active, progress);
          drafts.current.add(media.id);
          if (pasted) register(media, file.path);
          else {
            try {
              await insert(media, file.path);
            } catch (error) {
              drafts.current.delete(media.id);
              void board.call("discard", { scope, id: media.id }).catch(() => {});
              throw error;
            }
          }
          setFilesInUse(true);
        } catch (e) {
          if (active()) {
            if (!pasted) setRetry(files.slice(i));
            setProblem(trailError(e));
          }
          return false;
        }
      }
      if (pasted && active() && context.current) track(await readEditor(context.current));
      return active();
    } catch {
      setProblem("请检查附件是否已插入。");
      return false;
    } finally {
      uploading.current = false;
      if (alive.current) setStatus("");
    }
  }
  async function pick(kind: "image" | "video", camera: boolean) {
    if (locked) return;
    try {
      const files = await chooseAttachments(kind, camera);
      if (alive.current) await send(files);
    } catch (e) {
      if (!trailRecord(e) || !String(e.errMsg).includes("cancel"))
        setProblem(
          trailRecord(e) && e.code
            ? trailError(e)
            : "请允许使用相机或相册，也可以重新选择照片和视频。",
        );
    }
  }
  function tool(key: string) {
    if (locked || !context.current) return;
    const editor = context.current;
    if (key === "加粗") editor.format("bold");
    else if (key === "分隔线") editor.insertDivider();
    else if (key === "撤销") editor.undo();
    else if (key === "重做") editor.redo();
    else {
      setPalette(palette === key ? "" : key);
      return;
    }
    dirty.current = true;
    setPalette("");
  }
  async function prepare() {
    if (locked || preparing.current || uploading.current || !context.current || !selected) return;
    preparing.current = true;
    setProblem("");
    setPalette("");
    try {
      if (!id.current) id.current = await communityId();
      const delta = await readEditor(context.current);
      let parsed = deltaToBlocks(delta, known.current);
      if (parsed.unsupported) {
        setProblem("有无法读取的粘贴内容，请移除外部图片链接，改用「图片」添加。");
        return;
      }
      if (parsed.pending.length) {
        const files = await Promise.all([...new Set(parsed.pending)].map(pastedAttachment));
        if (!(await send(files, true))) return;
        if (!alive.current || !context.current) return;
        // Native editing stays enabled during uploads. Resolve by original path, preserving
        // text edits, deletions and moves made while the attachment was in flight.
        parsed = deltaToBlocks(await readEditor(context.current), known.current);
        if (parsed.unsupported || parsed.pending.length) {
          setProblem("附件有变化，请检查图片后重新预览。");
          return;
        }
      }
      if (parsed.pending.length || !validTrailContent(parsed.blocks)) {
        setProblem("请先写下文字，或添加照片和视频。");
        return;
      }
      if (!alive.current) return;
      setConsent(false);
      setAudience(undefined);
      setPreview(parsed.blocks);
      void Taro.pageScrollTo({ scrollTop: 0, duration: 150 });
    } catch {
      setProblem("未能读取完整内容，请重新选择图片或重试。");
    } finally {
      preparing.current = false;
    }
  }
  async function publish() {
    if (!preview || !checked || busy || !selected || !context.current || preparing.current || uploading.current || publishing.current) return;
    publishing.current = true;
    try {
      const live = deltaToBlocks(await readEditor(context.current), known.current);
      if (!alive.current || live.unsupported || live.pending.length || JSON.stringify(live.blocks) !== JSON.stringify(preview))
        throw new Error("内容有变化");
    } catch {
      publishing.current = false;
      if (alive.current) {
        setPreview(null);
        setConsent(false);
        setProblem("内容有变化或未读取完整，请重新预览后发布。");
      }
      return;
    }
    const pending = [...drafts.current];
    for (const b of preview) if ("id" in b) drafts.current.delete(b.id);
    const ok = await board.publish({
      id: id.current,
      classRef: ref,
      version: note?.version ?? 0,
      day,
      content: preview,
      ...(collect && !note && item==="作业"?{collect:{deadline}}:{}),
      confirmed: true,
      ...(!note && typeof recipients === "number" ? { expectedRecipients: recipients } : {}),
      ...(consent ? { mediaAuthorized: true } : {}),
    }).catch(() => false).finally(() => { publishing.current = false; });
    if (!ok && alive.current) {
      for (const file of pending) drafts.current.add(file);
      setPreview(null);
    }
    if (ok) {
      void Taro.showToast({ title: note ? "已更新" : recipients === 0 ? "已发布，接收家庭为 0" : "已发布", icon: recipients === 0 ? "none" : "success" });
      void Taro.pageScrollTo({ scrollTop: 0, duration: 120 });
    }
  }
  return (
    <View className="journal-card">
      <View className="journal-writing" style={{ display: preview ? "none" : "block" }}>
        <View className="journal-fields">
          <Picker
            mode="selector"
            range={classes.map((c) => c.name)}
            value={Math.max(0, index)}
            disabled={locked || filesInUse || !!note}
            onChange={(e) => setRef(classes[Number(e.detail.value)]?.ref ?? "")}
          >
            <View className="journal-field">
              班级{"\u3000"}
              {selected?.name ?? "选择班级"}
              {!note && !filesInUse ? " ﹀" : ""}
            </View>
          </Picker>
          <Picker
            mode="date"
            value={day}
            disabled={locked}
            onChange={(e) => {
              dirty.current = true;
              setDay(String(e.detail.value));
            }}
          >
            <View className="journal-field">
              日期{"\u3000"}
              {trailDayLabel(day)} ﹀
            </View>
          </Picker>
        </View>
        {item==="作业"&&!note&&<View className="work-form">
          <CheckboxGroup onChange={e=>{setCollect(e.detail.value.includes("yes"));dirty.current=true;}}>
            <Checkbox className="work-collect" value="yes" color="#28644b" disabled={locked} checked={collect}>需要交回</Checkbox>
          </CheckboxGroup>
          {collect ? <>
            <Deadline value={deadline} disabled={locked} set={v=>{setDeadline(v);dirty.current=true;}}/>
            <Text className="journal-muted">按孩子收取，超过截止时间仍可提交并标记迟交。发布后请用补充说明更正要求。</Text>
          </> : <Text className="journal-muted">只发布作业内容，家长无需提交。</Text>}
        </View>}
        <View className="journal-box">
          <View className="journal-toolbar">
            {["字号", "加粗", "字色", "底色", "分隔线", "表情", "撤销", "重做"].map((key) => (
              <Button size="mini" key={key} disabled={locked} onClick={() => tool(key)}>
                {key}
              </Button>
            ))}
          </View>
          {palette === "字号" && (
            <View className="journal-toolbar">
              {trailSizes.map((size) => (
                <Button
                  size="mini"
                  key={size}
                  onClick={() => {
                    context.current?.format("fontSize", size + "px");
                    dirty.current = true;
                    setPalette("");
                  }}
                >
                  {size} 号
                </Button>
              ))}
            </View>
          )}
          {(palette === "字色" || palette === "底色") && (
            <View className="journal-toolbar">
              {(palette === "字色" ? colors : highlights).map((color) => (
                <Button
                  size="mini"
                  key={color}
                  ariaLabel={palette + color}
                  onClick={() => {
                    context.current?.format(
                      palette === "字色" ? "color" : "backgroundColor",
                      color,
                    );
                    dirty.current = true;
                    setPalette("");
                  }}
                >
                  <View className="journal-color" style={{ backgroundColor: color }} />
                </Button>
              ))}
            </View>
          )}
          {palette === "表情" && (
            <View className="journal-toolbar journal-emojis">
              {trailEmojis.map((text) => (
                <Button
                  size="mini"
                  key={text}
                  onClick={() => {
                    context.current?.insertText({ text });
                    setPalette("");
                    dirty.current = true;
                  }}
                >
                  {text}
                </Button>
              ))}
            </View>
          )}
          {/* Native insertText silently drops the video marker when the editor is read-only during upload. */}
          <Editor
            id="journal-editor"
            className="journal-editor"
            placeholder={item === "作业" ? "请填写日期对应的作业内容" : "写下班级里值得记住的瞬间…"}
            showImgToolbar
            showImgResize={false}
            style={{ height: box ? box + "px" : "auto", minHeight: "210px" }}
            readOnly={busy || !initialized || !!preview}
            onReady={init}
            onInput={(e) => {
              if (initialized) {
                dirty.current = true;
                track(e.detail.delta);
              }
            }}
          />
          <View className="journal-row journal-secondary">
            <Button
              size="mini"
              ariaLabel="降低编辑框"
              onClick={() => setBox((n) => Math.max(210, (n || 300) - 80))}
            >
              缩小
            </Button>
            <Button
              size="mini"
              ariaLabel="增高编辑框"
              onClick={() => setBox((n) => (n || 300) + 80)}
            >
              加高
            </Button>
            <Button size="mini" onClick={() => setBox(0)}>
              自适应
            </Button>
          </View>
        </View>
        <View className="journal-toolbar journal-add">
          <Button size="mini" disabled={locked} onClick={() => void pick("image", false)}>
            图片
          </Button>
          <Button size="mini" disabled={locked} onClick={() => void pick("image", true)}>
            拍照
          </Button>
          <Button size="mini" disabled={locked} onClick={() => void pick("video", false)}>
            视频
          </Button>
          <Button size="mini" disabled={locked} onClick={() => void pick("video", true)}>
            拍摄
          </Button>
        </View>
        <View className="journal-muted">
          现场拍摄最长 60 秒。长视频请先用手机录制，再点「视频」从相册添加。
        </View>
        {videos.length > 0 && (
          <View>
            <View className="journal-muted">视频按正文中的标记插入。删除标记即可移除视频。</View>
            {videos.map((b, i) => (
              <View key={b.id + i}>
                <Text>{paths.current.get(b.id)}</Text>
                <JournalContent content={[b]} session={session} paths={local.current} />
              </View>
            ))}
          </View>
        )}
        {problem && <View className="journal-problem">{problem}</View>}
        {!initialized && problem && (
          <Button className="mini-refresh-button" onClick={init}>
            重新加载
          </Button>
        )}
        {status && (
          <View className="journal-row">
            <Text>{status}</Text>
            {uploading.current && (
              <Button
                size="mini"
                onClick={() => {
                  cancel.current = true;
                }}
              >
                取消上传
              </Button>
            )}
          </View>
        )}
        {retry.length > 0 && (
          <View className="journal-row">
            <Button size="mini" onClick={() => void send(retry)}>
              重新上传
            </Button>
            <Button
              size="mini"
              onClick={() => {
                setRetry([]);
                setProblem("");
              }}
            >
              忽略未上传附件
            </Button>
          </View>
        )}
        <View className="journal-muted">{classVisibility}</View>
        <View className="journal-stack">
          <Button disabled={locked || !!retry.length || !selected} onClick={() => void prepare()}>
            {note ? "更新" + item : "发布"}
          </Button>
          {note && (
            <Button
              disabled={busy || uploading.current}
              onClick={async () => {
                if (
                  !dirty.current ||
                  (await confirm("放弃本次修改？", "已发布的原" + item + "不会改变。", "放弃"))
                )
                  void board.open(note.id);
              }}
            >
              取消编辑
            </Button>
          )}
        </View>
      </View>
      {preview && (
        <View className="journal-stack">
          <View className="journal-title">{(note ? "确认更新" : "确认发布") + item + "？"}</View>
          <View>
            {selected?.name} · {trailDayLabel(day)}
          </View>
          <View aria-live="polite" className={recipients === 0 || recipients === null ? "journal-problem" : "journal-muted"}>{audienceText}</View>
          {collect&&<View>需要交回 · {deadline ? homeworkClock(deadline)+" 截止（北京时间）" : "不限提交时间"}</View>}
          <JournalContent content={preview} session={session} paths={local.current} />
          <View className="journal-muted">
            请核对班级和内容。{classVisibility}。
          </View>
          {preview.some((b) => "id" in b) && (
            <CheckboxGroup onChange={(e) => setConsent(e.detail.value.includes("granted"))}>
              <Checkbox value="granted" checked={consent} color="#12644c">
                已获得授权，并检查照片、视频中的隐私信息
              </Checkbox>
            </CheckboxGroup>
          )}
          <Button
            disabled={busy || !checked || (preview.some((b) => "id" in b) && !consent)}
            onClick={() => void publish()}
          >
            {note ? "确认更新" : recipients === 0 ? "确认无家庭接收，仍发布" : "确认发布"}
          </Button>
          <Button disabled={busy} onClick={() => setPreview(null)}>
            继续编辑
          </Button>
        </View>
      )}
    </View>
  );
}
