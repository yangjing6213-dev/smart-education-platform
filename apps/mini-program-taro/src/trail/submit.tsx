import {
  Button,
  Canvas,
  Checkbox,
  CheckboxGroup,
  Image,
  Text,
  Textarea,
  Video,
  View,
} from "@tarojs/components";
import Taro from "@tarojs/taro";
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import {
  type HomeworkFile,
  trailRecord,
  homeworkLimit,
} from "../../../../packages/contracts/src/growth-trail";
import { trailError, type TrailBoard } from "../../../../packages/contracts/src/growth-trail-client";
import { type ReviewDesk, homeworkClock } from "../../../../packages/contracts/src/homework-review";
import { communityId } from "../community/client";
import { confirm, pickFile, readPart, releaseDownload, type Attachment, type TrailSession } from "./files";
import { checkSelection, mergeFiles, readyFile, reorder, sendItem, type StagedFile } from "./review-files";

// Export upright pixels at reading resolution. The output has no original filename or location.
async function photo(path: string): Promise<Attachment> {
  const info = await Taro.getImageInfo({ src: path });
  if (!info.width || !info.height || info.width * info.height > 50000000) throw { code: "INVALID_MEDIA" };
  const canvas = await new Promise<Taro.Canvas>((resolve, reject) => {
    Taro.createSelectorQuery()
      .select("#work-photo-canvas")
      .fields({ node: true }, (node) => (node?.node ? resolve(node.node) : reject(new Error())))
      .exec();
  });
  const image = canvas.createImage();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject({ code: "INVALID_MEDIA" });
    image.src = path;
  });
  try {
    if (!image.width || !image.height) throw { code: "INVALID_MEDIA" };
    const scale = Math.min(1, 2400 / Math.max(image.width, image.height));
    const w = Math.max(1, Math.round(image.width * scale)),
      h = Math.max(1, Math.round(image.height * scale));
    // Some decoders return the display dimensions. Do not rotate an already upright portrait again.
    const rotate = info.orientation && /^(left|right)/.test(info.orientation);
    const oriented =
      rotate && info.width !== info.height && info.width === image.height && info.height === image.width;
    const dir = oriented ? "up" : info.orientation || "up";
    const swap = /^(left|right)/.test(dir);
    canvas.width = swap ? h : w;
    canvas.height = swap ? w : h;
    const c = canvas.getContext("2d") as CanvasRenderingContext2D;
    c.fillStyle = "#fff";
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.translate(canvas.width / 2, canvas.height / 2);
    if (dir.endsWith("-mirrored")) c.scale(-1, 1);
    if (dir.startsWith("right")) c.rotate(Math.PI / 2);
    else if (dir.startsWith("left")) c.rotate(-Math.PI / 2);
    else if (dir.startsWith("down")) c.rotate(Math.PI);
    c.drawImage(image as unknown as CanvasImageSource, -w / 2, -h / 2, w, h);
    // Keep the normalized copy in memory only until its chunks are acknowledged.
    // The original path belongs to the picker and is only used for local preview.
    const uri = canvas.toDataURL("image/jpeg", 0.9);
    const mime = uri.startsWith("data:image/jpeg;base64,")
      ? "image/jpeg"
      : uri.startsWith("data:image/png;base64,")
        ? "image/png"
        : null;
    if (!mime) throw { code: "INVALID_MEDIA" };
    const bytes = Taro.base64ToArrayBuffer(uri.slice(uri.indexOf(",") + 1));
    return {
      size: bytes.byteLength,
      path,
      mime,
      bytes: async (offset: number, length: number) => bytes.slice(offset, offset + length),
    };
  } finally {
    canvas.width = 1;
    canvas.height = 1;
  }
}

function cleanup(file: StagedFile) {
  if (file.source) delete file.source.bytes;
}
function pickerError(e: unknown) {
  if (trailRecord(e) && typeof e.errMsg === "string") {
    if (/cancel/i.test(e.errMsg)) return "";
    if (/deny|denied|auth|permission|privacy/i.test(e.errMsg))
      return "没有相册、相机或麦克风权限。可在微信设置中修改，也可换一种方式。";
    return "未能读取照片或视频，请检查权限或重新选择。";
  }
  return trailError(e);
}

type Props = {
  desk: ReviewDesk;
  board: TrailBoard;
  session: TrailSession;
  title: string;
  dirty: MutableRefObject<boolean>;
  hold: (v: boolean) => void;
};
export function Submission({ desk, board, session, title, dirty, hold }: Props) {
  const row = desk.row!,
    work = desk.data!.work!;
  const [files, setFiles] = useState<StagedFile[]>(() => work.uploads.map((f) => ({ ...f })));
  const current = useRef(files),
    alive = useRef(true),
    lock = useRef(false),
    token = useRef("");
  const [message, say] = useState(""),
    [authorized, consent] = useState(false),
    [error, problem] = useState("");
  const [busy, sending] = useState(false),
    [preview, show] = useState<{ path: string; file: HomeworkFile }>();
  const previewTemp = useRef("");
  const close = () => {
    if (previewTemp.current) releaseDownload(previewTemp.current);
    previewTemp.current = "";
    show(undefined);
  };
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      current.current.forEach(cleanup);
      if (previewTemp.current) releaseDownload(previewTemp.current);
      dirty.current = false;
      hold(false);
    };
  }, []);
  const active = () =>
    alive.current &&
    !!desk.row &&
    row.slot === desk.row.slot &&
    row.version === desk.row.version &&
    !desk.stale;
  const target = { ...desk.base, slot: row.slot, version: row.version };
  function update(items: StagedFile[]) {
    current.current = items;
    token.current = "";
    dirty.current = items.length > 0 || !!message;
    if (alive.current) setFiles(items.slice());
  }
  async function run(task: () => Promise<void>) {
    if (lock.current || desk.busy || !active()) return;
    lock.current = true;
    hold(true);
    sending(true);
    problem("");
    try {
      await task();
    } catch (e) {
      if (alive.current) problem(pickerError(e));
    } finally {
      lock.current = false;
      if (alive.current) {
        hold(false);
        sending(false);
      }
    }
  }
  async function upload(file: StagedFile) {
    if (!authorized || !active()) return;
    try {
      await sendItem(
        file,
        target,
        (q) => board.call("review", q),
        readPart,
        (id, index, bytes) => session.postTrailPart(id, index, bytes),
        active,
        () => {
          if (active()) setFiles(current.current.slice());
        },
      );
    } catch (e) {
      if (!active()) return;
      file.error = trailError(e);
      setFiles(current.current.slice());
      if (trailRecord(e) && [401, 403, 404, 409].includes(Number(e.statusCode))) await desk.recheck();
    }
  }
  async function choose(type: "image" | "video", camera: boolean) {
    if (!authorized) {
      problem("请先确认有权提交这份作品。");
      return;
    }
    const count = files.filter((f) => f.type === type).length;
    if (type === "image" ? count >= 9 : count >= 1) {
      problem(type === "image" ? "最多 9 张照片。" : "已选视频，请移除后再选择。");
      return;
    }
    const result = await Taro.chooseMedia({
      count: camera || type === "video" ? 1 : 9 - count,
      mediaType: [type],
      sourceType: [camera ? "camera" : "album"],
      sizeType: ["original"],
      maxDuration: 60,
      camera: "back",
    });
    if (!active()) return;
    await desk.recheck();
    if (!active()) return;
    for (const item of result.tempFiles) {
      if (!active()) break;
      if (type === "video" && item.size > homeworkLimit) throw { code: "WORK_LIMIT" };
      const seconds =
        type === "video"
          ? Number(item.duration || (await Taro.getVideoInfo({ src: item.tempFilePath })).duration)
          : 0;
      const source =
        type === "image" ? await photo(item.tempFilePath) : await pickFile(item.tempFilePath, item.size);
      const file: StagedFile = { id: "", type, size: source.size, seconds, source, offset: 0, progress: 0 };
      if (!active()) {
        cleanup(file);
        break;
      }
      const next = [...current.current, file],
        issue = checkSelection(next);
      if (issue || !source.mime.startsWith(type + "/")) {
        cleanup(file);
        problem(issue || "请选择可播放的 MP4 或 MOV 视频。");
        break;
      }
      update(next);
      await upload(file);
    }
  }
  async function remove(file: StagedFile) {
    if (file.id && !file.retained) await board.call("review", { ...target, op: "discard", file: file.id });
    close();
    cleanup(file);
    update(current.current.filter((f) => f !== file));
  }
  async function open(file: StagedFile) {
    close();
    const path = file.source?.path ?? (await session.downloadTrailMedia(file.id));
    if (!active()) {
      if (!file.source) releaseDownload(path);
      return;
    }
    if (!file.source) previewTemp.current = path;
    show({ file, path });
  }
  function reuse() {
    if (!desk.latest) return;
    const next = mergeFiles(
      files,
      desk.latest.files.map((f) => ({ ...f, retained: true })),
    );
    const issue = checkSelection(next);
    if (issue) problem(issue);
    else {
      problem("");
      update(next);
    }
  }
  const ready = authorized && files.length > 0 && files.every(readyFile) && !checkSelection(files);
  const label = row.state === "revise" ? "提交订正" : row.state === "pending" ? "替换提交" : "发布作业";
  async function submit() {
    if (!ready || !active()) return;
    const photos = files.filter((f) => f.type === "image").length;
    const summary =
      row.name +
      " · 第 " +
      (row.turn + 1) +
      " 次\n" +
      title.slice(0, 46) +
      "\n" +
      photos +
      " 张照片 · " +
      (files.length - photos) +
      " 段视频\n" +
      (row.state === "pending" ? "本次将替换当前提交，保留原记录。" : "确认提交给负责老师？");
    if (!(await confirm("核对提交信息", summary, "确认提交")) || !active()) return;
    if (!token.current) token.current = await communityId();
    if (!active()) return;
    const done = await desk.act({
      op: "submit",
      request: token.current,
      confirmed: true,
      authorized: true,
      files: files.map((f) => f.id),
      message,
    });
    if (done) {
      dirty.current = false;
      void board.sync();
    } else if (alive.current && !desk.stale) {
      await desk.recheck();
      if (active()) problem("尚未收到提交成功的回执。请核对提交状态，确认后再试。");
    }
  }
  return (
    <View className="work-section work-submit">
      <Canvas
        id="work-photo-canvas"
        type="2d"
        style={{ position: "fixed", left: "-5000px", width: "1px", height: "1px" }}
      />
      <Text className="journal-byline">
        {row.turn ? label : "交回作业"} · {row.name}
      </Text>
      {work.due && (
        <Text className="journal-muted">
          截止 {homeworkClock(work.due)}（北京时间），超过时间将标记迟交。
        </Text>
      )}
      <Text className="journal-muted">
        最多 9 张照片、1 段 60 秒以内的视频，合计 50 MB。只拍作品，避开人脸、姓名和住址。
      </Text>
      <CheckboxGroup onChange={(e) => consent(e.detail.value.includes("yes"))}>
        <Checkbox className="work-consent" value="yes" color="#216449" disabled={busy} checked={authorized}>
          我有权提交，已检查作品中的隐私信息
        </Checkbox>
      </CheckboxGroup>
      <View className="work-grid">
        {(["image", "video"] as const).map((type, i) => (
          <Button
            key={type}
            size="mini"
            disabled={busy || desk.busy}
            className={"work-album-" + type}
            onClick={() => void run(() => choose(type, false))}
          >
            {i ? "选视频" : "从相册选照片"}
          </Button>
        ))}
        <Button
          size="mini"
          className="work-camera"
          disabled={busy || desk.busy}
          onClick={() => void run(() => choose("image", true))}
        >
          拍照
        </Button>
        <Button
          size="mini"
          className="work-film"
          disabled={busy || desk.busy}
          onClick={() => void run(() => choose("video", true))}
        >
          录视频
        </Button>
      </View>
      {!!desk.latest && (
        <Button size="mini" disabled={busy} onClick={reuse}>
          沿用上次附件，再按需移除
        </Button>
      )}
      {files.map((file, i) => (
        <View key={file.id || file.source?.path || i} className="work-file">
          <View className="work-head">
            <Text>
              {i + 1} · {file.type === "image" ? "照片" : "视频"}{" "}
              {file.retained
                ? "沿用上次"
                : file.error
                  ? "上传失败"
                  : readyFile(file)
                    ? "已上传"
                    : (file.progress ?? 0) + "%"}
            </Text>
          </View>
          {file.error && <Text className="journal-problem">{file.error}</Text>}
          <View className="journal-row">
            <Button size="mini" disabled={busy} onClick={() => void run(() => open(file))}>
              预览
            </Button>
            {i > 0 && (
              <Button size="mini" disabled={busy} onClick={() => update(reorder(files, i, i - 1))}>
                上移
              </Button>
            )}
            {i + 1 < files.length && (
              <Button size="mini" disabled={busy} onClick={() => update(reorder(files, i, i + 1))}>
                下移
              </Button>
            )}
            {file.error && (
              <Button
                size="mini"
                className="mini-refresh-button"
                disabled={busy || !authorized}
                onClick={() => void run(() => upload(file))}
              >
                重试
              </Button>
            )}
            <Button size="mini" disabled={busy} onClick={() => void run(() => remove(file))}>
              移除
            </Button>
          </View>
          {preview?.file === file && (
            <View className="work-section">
              {file.type === "image" ? (
                <Image className="work-photo" mode="widthFix" src={preview.path} />
              ) : (
                <Video className="work-video" src={preview.path} controls />
              )}
              <Button size="mini" onClick={close}>
                收起预览
              </Button>
            </View>
          )}
        </View>
      ))}
      <Text className="journal-muted">
        上传后需点击「{label}」才会交给老师。未提交的临时附件可保留 24 小时。
      </Text>
      <Textarea
        className="work-input work-message"
        disabled={busy}
        maxlength={500}
        value={message}
        placeholder="给老师留言（选填）"
        onInput={(e) => {
          say(e.detail.value);
          dirty.current = true;
          token.current = "";
        }}
      />
      {!!error && <Text className="journal-problem">{error}</Text>}
      <Button
        className="work-primary work-send"
        disabled={!ready || busy || desk.busy}
        onClick={() => void run(submit)}
      >
        {label}
      </Button>
    </View>
  );
}
