import {
  homeworkLimit,
  type HomeworkFile,
  type HomeworkBoard,
  type HomeworkInput,
} from "../../../../packages/contracts/src/growth-trail.ts";
import { uploadTrailFile } from "../../../../packages/contracts/src/growth-trail-client.ts";
import type { Attachment } from "./files.ts";

type Upload = Extract<HomeworkInput, { op: "file" }>;
export type Target = Pick<Upload, "scope" | "id" | "slot" | "version">;
export type StagedFile = HomeworkFile & {
  source?: Attachment;
  offset?: number;
  error?: string;
  progress?: number;
  retained?: boolean;
};
export function checkSelection(files: HomeworkFile[]) {
  const clips = files.filter((f) => f.type === "video");
  if (files.length - clips.length > 9) return "每份作业最多 9 张照片。";
  if (clips.length > 1) return "每份作业最多 1 段视频。";
  if (clips.some((f) => !Number.isFinite(f.seconds) || f.seconds <= 0))
    return "无法确认视频时长，请重新选择。";
  if (clips.some((f) => f.seconds > 60)) return "视频时长不能超过 60 秒。";
  if (files.some((f) => !Number.isSafeInteger(f.size) || f.size <= 0)) return "请重新选择完整的文件。";
  if (files.reduce((sum, f) => sum + f.size, 0) > homeworkLimit) return "照片和视频合计不能超过 50 MB。";
  return "";
}
export function reorder<T>(items: T[], from: number, to: number) {
  if (from < 0 || to < 0 || from >= items.length || to >= items.length) return items;
  const copy = items.slice();
  copy.splice(to, 0, ...copy.splice(from, 1));
  return copy;
}
export function mergeFiles<T extends HomeworkFile>(existing: T[], extra: T[]) {
  return [...existing, ...extra.filter((f) => !existing.some((old) => old.id === f.id))];
}
export const readyFile = (file: StagedFile) =>
  !!file.id && (!file.source || file.size === file.offset) && !file.error;
export async function sendItem(
  file: StagedFile,
  context: Target,
  allocate: (q: Upload) => Promise<HomeworkBoard>,
  read: (path: string, offset: number, length: number) => Promise<ArrayBuffer>,
  send: (id: string, part: number, bytes: ArrayBuffer) => Promise<unknown>,
  active: () => boolean,
  changed: () => void,
) {
  const source = file.source;
  if (!active() || !source || readyFile(file)) return;
  const { mime, size, path } = source;
  if (
    mime !== "image/jpeg" &&
    mime !== "image/png" &&
    mime !== "image/webp" &&
    mime !== "video/quicktime" &&
    mime !== "video/mp4"
  )
    throw { code: "INVALID_MEDIA" };
  file.error = "";
  if (!file.id) {
    const result = await allocate({ ...context, op: "file", size, mime });
    if (
      !result.fileId ||
      result.work?.slot !== context.slot ||
      result.rows.find((r) => r.slot === context.slot)?.version !== context.version
    )
      throw { code: "WORK_CHANGED" };
    file.id = result.fileId;
  }
  const readBytes = source.bytes ?? ((start: number, length: number) => read(path, start, length));
  await uploadTrailFile(
    size,
    readBytes,
    async (part, bytes) => {
      const reply = await send(file.id, part, bytes);
      const offset = file.offset ?? 0;
      if (
        reply &&
        typeof reply === "object" &&
        "received" in reply &&
        reply.received === offset + bytes.byteLength
      )
        file.offset = reply.received;
      return reply;
    },
    (value) => {
      file.progress = value;
      changed();
    },
    active,
    file.offset ?? 0,
  );
  if (!active()) return;
  delete source.bytes;
  file.offset = size;
  file.progress = 100;
  changed();
}
