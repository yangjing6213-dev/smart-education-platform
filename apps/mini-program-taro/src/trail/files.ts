import Taro from "@tarojs/taro";
import {
  trailMediaType,
  type TrailMedia,
  type TrailMime,
} from "../../../../packages/contracts/src/growth-trail";
import {
  uploadTrailFile,
  type TrailBoard,
} from "../../../../packages/contracts/src/growth-trail-client";
import type { useOrganizationPageSession } from "../auth/runtime-session";
import { clipboardPhoto } from "./blocks";

export type TrailSession = ReturnType<typeof useOrganizationPageSession>;
export type Attachment = {
  path: string;
  size: number;
  mime: TrailMime;
  bytes?: (offset: number, length: number) => Promise<ArrayBuffer>;
};

export function readPart(filePath: string, position: number, length: number) {
  return new Promise<ArrayBuffer>((resolve, reject) =>
    Taro.getFileSystemManager().readFile({
      filePath,
      position,
      length,
      success: ({ data }) => (typeof data === "string" ? reject(new Error()) : resolve(data)),
      fail: reject,
    }),
  );
}
export async function pickFile(path: string, size: number): Promise<Attachment> {
  let mime = trailMediaType("", path);
  if (!mime) {
    const first = new Uint8Array(await readPart(path, 0, Math.min(size, 24)));
    const tag = String.fromCharCode(...first);
    if (tag.slice(1, 4) === "PNG") mime = "image/png";
    else if (first[0] === 255 && first[1] === 216) mime = "image/jpeg";
    else if (tag.slice(8, 12) === "WEBP") mime = "image/webp";
    else if (tag.slice(4, 8) === "ftyp")
      mime = tag.slice(8, 12) === "qt  " ? "video/quicktime" : "video/mp4";
    else if (first[0] === 26 && first[1] === 69) mime = "video/webm";
  }
  if (!mime || !size) throw { code: "INVALID_MEDIA" };
  return { path, size, mime };
}
export async function chooseAttachments(kind: "image" | "video", camera: boolean) {
  const picked = await Taro.chooseMedia({
    count: camera || kind === "video" ? 1 : 9,
    mediaType: [kind],
    sourceType: [camera ? "camera" : "album"],
    sizeType: ["original"],
    // Use the longest supported camera recording. Album files have no duration filter.
    ...(camera && kind === "video" ? { maxDuration: 60 } : {}),
    camera: "back",
  });
  return Promise.all(picked.tempFiles.map((f) => pickFile(f.tempFilePath, f.size)));
}
export async function pastedAttachment(path: string): Promise<Attachment> {
  if (!clipboardPhoto(path)) throw { code: "INVALID_MEDIA" };
  if (path.startsWith("data:")) {
    const mime = trailMediaType(path.slice(5, path.indexOf(";")), "");
    if (!mime) throw { code: "INVALID_MEDIA" };
    const bytes = Taro.base64ToArrayBuffer(path.slice(path.indexOf(",") + 1));
    return {
      path,
      size: bytes.byteLength,
      mime,
      bytes: async (offset, length) => bytes.slice(offset, offset + length),
    };
  }
  const size = await new Promise<number>((resolve, reject) =>
    Taro.getFileSystemManager().getFileInfo({
      filePath: path,
      success: (r) => resolve(r.size),
      fail: reject,
    }),
  );
  const file = await pickFile(path, size);
  if (!file.mime.startsWith("image/")) throw { code: "INVALID_MEDIA" };
  return file;
}
export async function attach(
  file: Attachment,
  board: TrailBoard,
  session: TrailSession,
  classRef: string,
  active: () => boolean,
  progress: (percent: number) => void,
): Promise<TrailMedia> {
  const { scope } = board;
  const { id } = await board.call("upload", { scope, classRef, size: file.size, mime: file.mime });
  try {
    await uploadTrailFile(
      file.size,
      file.bytes ?? ((start, len) => readPart(file.path, start, len)),
      (part, bytes) => session.postTrailPart(id, part, bytes),
      progress,
      active,
    );
    if (!active()) throw new Error("已取消");
    return { type: file.mime.startsWith("image/") ? "image" : "video", id };
  } catch (error) {
    void board.call("discard", { scope, id }).catch(() => {});
    throw error;
  }
}

// Only delete ephemeral files returned by this page's authenticated downloads, never album originals.
export function releaseDownload(filePath: string) {
  if (
    !filePath ||
    !/^(?:wxfile:\/\/tmp|https?:\/\/tmp\/)/iu.test(filePath) ||
    filePath.includes("..")
  )
    return;
  Taro.getFileSystemManager().unlink({ filePath, fail: () => {} });
}
export async function confirm(title: string, content: string, confirmText: string) {
  return (
    await Taro.showModal({
      title,
      content,
      confirmText,
      cancelText: "取消",
      confirmColor: "#12644c",
    })
  ).confirm;
}
