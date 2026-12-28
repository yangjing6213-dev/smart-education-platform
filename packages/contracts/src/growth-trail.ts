// Only text, style values and private file ids cross the app boundary. No raw HTML or file URLs.
export type TrailText = {
  type: "text";
  text: string;
  bold?: true;
  size?: number;
  color?: string;
  background?: string;
};
export type TrailMedia = { type: "image" | "video"; id: string };
export type TrailBlock = TrailText | TrailMedia | { type: "divider" };
export type TrailClass = { ref: string; name: string };
export type TrailRole = "staff" | "parent" | "admin";
export type TrailKind = "trail" | "homework";
type PublicationKind = { kind?: "homework" };
export type TrailSummary = {
  id: string;
  classRef: string;
  className: string;
  day: string;
  version: number;
  publishedAt: string;
  updatedAt: string;
  excerpt: string;
  mediaCount: number;
  mine: boolean;
  liked: boolean;
  likeCount: number;
  commentCount: number;
  reported: boolean;
};
export type TrailComment = {
  id: string;
  author: string;
  text: string;
  version: number;
  createdAt: string;
  replyTo: string | null;
  replyLabel: string | null;
  mine: boolean;
  deleted: boolean;
  liked: boolean;
  likeCount: number;
  reported: boolean;
};
export type TrailNote = TrailSummary & {
  content: TrailBlock[];
  comments: TrailComment[];
  moreComments: boolean;
};
export type TrailNotification = {
  id: string;
  className: string;
  day: string;
  kind: "publish" | "like" | "comment-like" | "comment" | "reply";
  count: number;
  at: string;
  mine: boolean;
};

export const operationMessageKinds = [
  "arrival", "homework", "monthly", "attendance", "supply", "leave", "pickup",
  "report", "library", "binding", "care", "health", "teacherLeave", "notice", "account", "other",
] as const;
export type OperationMessage = { id: string; target?: string; kind: typeof operationMessageKinds[number]; title: string; at: string };
export const classVisibility = "仅本班获准的家长、任课老师和本校区机构管理员可见";
export const recipientLabel = (count: number) => count === 0
  ? "接收家庭为 0。没有家长会收到，后来绑定的家庭也看不到。请先核对绑定，或确认仅向老师和管理员发布。"
  : `当前有 ${count} 个家长账号可接收。发布后新绑定的家庭不会收到这条内容。`;
export type TrailFeed = {
  recipientCount?: number;
  messages?: OperationMessage[];
  campusId?: string;
  role: TrailRole;
  scope: string;
  classes: TrailClass[];
  records: TrailSummary[];
  notifications?: TrailNotification[];
  more: boolean;
};
export const TRAIL_MEDIA = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "video/quicktime",
  "video/webm",
] as const;
export type TrailMime = (typeof TRAIL_MEDIA)[number];
type Target = { scope: string; id: string };
export type TrailInput = {
  feed: PublicationKind & { inbox?: true | "operations"; includeCampus?: true; checkRecipients?: true; offset?: number; classRef?: string; scope?: string };
  detail: Target & PublicationKind & { offset?: number };
  publish: Target & PublicationKind & {
    version: number;
    classRef: string;
    day: string;
    content: TrailBlock[];
    confirmed: true;
    expectedRecipients?: number;
    mediaAuthorized?: true;
  };
  remove: Target & PublicationKind & { version: number };
  like: Target & { commentId?: string; liked: boolean };
  comment: Target & { commentId: string; replyTo?: string; text: string };
  "edit-comment": Target & { commentId: string; text: string; version: number };
  "remove-comment": Target & { commentId: string; version: number };
  report: Target & PublicationKind & { commentId?: string };
  upload: { scope: string; classRef: string; size: number; mime: TrailMime };
  discard: Target;
};
export type TrailAction = keyof TrailInput;
export type TrailCommand = { [K in TrailAction]: { action: K; body: TrailInput[K] } }[TrailAction];
export type TrailResult<K extends TrailAction> = K extends "feed"
  ? TrailFeed
  : K extends "detail"
    ? TrailNote
    : { id: string };
export const trailActions = [
  "feed",
  "detail",
  "publish",
  "remove",
  "like",
  "comment",
  "edit-comment",
  "remove-comment",
  "report",
  "upload",
  "discard",
] as const;
export const trailId = (s: unknown): s is string =>
  typeof s === "string" &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u.test(s);
export function trailShareUrl(id: string): string {
  if (!trailId(id)) throw new Error("无效的笔记链接");
  return "https://www.enhe-tongxin.com/web/growth-trail#" + id;
}
export function trailDayLabel(day: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(day)) return "";
  const d = new Date(day + "T00:00:00Z");
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== day) return "";
  return (
    d.getUTCFullYear() +
    "年" +
    (d.getUTCMonth() + 1) +
    "月" +
    d.getUTCDate() +
    "日  星期" +
    "日一二三四五六"[d.getUTCDay()]
  );
}
export const trailToday = (now = new Date()) =>
  new Date(now.getTime() + 8 * 3600000).toISOString().slice(0, 10);
export function trailMediaType(mime: string, filename: string): TrailMime | null {
  const type = mime.toLowerCase().split(";")[0]!.trim();
  if (type && type !== "application/octet-stream")
    return TRAIL_MEDIA.find((x) => x === type) ?? null;
  const ext = filename.toLowerCase().split(".").pop() ?? "";
  const types: Record<string, TrailMime> = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    mp4: "video/mp4",
    mov: "video/quicktime",
    webm: "video/webm",
  };
  return Object.prototype.hasOwnProperty.call(types, ext) ? types[ext]! : null;
}
export const trailVisibleText = (blocks: TrailBlock[]) =>
  blocks
    .map((b) => (b.type === "text" ? b.text : " "))
    .join("")
    .replace(/\s+/gu, " ")
    .trim();
export const trailSizes = [14, 16, 18, 20, 22, 24, 28, 32] as const;
export const trailEmojis = [
  "🎀",
  "⚡",
  "☀️",
  "🌈",
  "🌷",
  "🌱",
  "🍀",
  "🌻",
  "🏫",
  "📅",
  "✍️",
  "📚",
  "🎨",
  "🏀",
  "🎵",
  "🍱",
  "🍎",
  "🧸",
  "😊",
  "😄",
  "🥳",
  "🤗",
  "🥰",
  "💛",
  "❤️",
  "👏",
  "👍",
  "🙌",
  "💪",
  "🏆",
  "⭐",
  "✨",
] as const;
export function trailRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}
const allowed = (v: Record<string, unknown>, keys: string[]) =>
  Object.keys(v).every((k) => keys.includes(k));
const color = (v: unknown) => typeof v === "string" && /^#[a-f0-9]{6}$/iu.test(v);
const clean = (v: unknown): v is string =>
  typeof v === "string" && !/[^\t\n\u0020-\u007e\u0080-\u{10ffff}]/u.test(v);
const classRef = (v: unknown): v is string =>
  clean(v) && !!v.trim() && v.trim() === v && v.length <= 80 && !v.includes("\n");
const natural = (n: unknown) => Number.isSafeInteger(n) && Number(n) >= 0 && Number(n) < 2147483647;
const version = (n: unknown) => natural(n) && Number(n) > 0;
const scope = (v: unknown) => typeof v === "string" && /^[0-9a-f]{32}$/u.test(v);
const comment = (v: unknown) => clean(v) && !!v.trim() && v.length <= 2000;
export function validTrailBlock(b: unknown): b is TrailBlock {
  if (!trailRecord(b)) return false;
  if (b.type === "text")
    return (
      allowed(b, ["type", "text", "bold", "size", "color", "background"]) &&
      clean(b.text) &&
      !!b.text &&
      (b.bold === undefined || b.bold === true) &&
      (b.size === undefined || trailSizes.some((s) => s === b.size)) &&
      (b.color === undefined || color(b.color)) &&
      (b.background === undefined || color(b.background))
    );
  if (b.type === "divider") return allowed(b, ["type"]);
  return (b.type === "image" || b.type === "video") && allowed(b, ["type", "id"]) && trailId(b.id);
}
export function validTrailContent(v: unknown): v is TrailBlock[] {
  return (
    Array.isArray(v) &&
    v.every(validTrailBlock) &&
    v.some((b) => (b.type === "text" ? !!b.text.trim() : b.type !== "divider"))
  );
}
export function parseTrailCommand(action: string, v: unknown): TrailCommand | null {
  if (!trailRecord(v)) return null;
  if (v.kind !== undefined && v.kind !== "homework") return null;
  if (action === "feed") {
    return allowed(v, ["scope", "offset", "classRef", "inbox", "kind", "includeCampus", "checkRecipients"]) &&
      (v.checkRecipients === undefined || (v.checkRecipients === true && v.inbox === undefined &&
        v.offset === undefined && scope(v.scope) && classRef(v.classRef))) &&
      (v.includeCampus === undefined || (v.inbox === "operations" && v.includeCampus === true)) &&
      (v.inbox === undefined || ((v.inbox === true || v.inbox === "operations") && v.classRef === undefined && v.kind === undefined)) &&
      (v.offset === undefined || natural(v.offset)) &&
      (v.scope === undefined || scope(v.scope)) &&
      (v.classRef === undefined || classRef(v.classRef))
      ? { action, body: v as TrailInput["feed"] }
      : null;
  }
  if (!scope(v.scope)) return null;
  if (action === "upload") {
    return allowed(v, ["scope", "classRef", "size", "mime"]) &&
      classRef(v.classRef) &&
      Number.isSafeInteger(v.size) &&
      Number(v.size) > 0 &&
      TRAIL_MEDIA.some((m) => m === v.mime)
      ? { action, body: v as TrailInput["upload"] }
      : null;
  }
  if (!trailId(v.id)) return null;
  const only = (...keys: string[]) => allowed(v, ["scope", "id", ...keys]);
  const optionalComment = v.commentId === undefined || trailId(v.commentId);
  switch (action) {
    case "detail":
      if (!only("offset", "kind") || !(v.offset === undefined || natural(v.offset))) return null;
      break;
    case "publish":
      if (
        !only("version", "classRef", "day", "content", "confirmed", "mediaAuthorized", "kind", "expectedRecipients") ||
        (v.expectedRecipients !== undefined && (v.version !== 0 || !natural(v.expectedRecipients))) ||
        !natural(v.version) ||
        v.confirmed !== true ||
        !classRef(v.classRef) ||
        typeof v.day !== "string" ||
        !trailDayLabel(v.day) ||
        !validTrailContent(v.content) ||
        (v.mediaAuthorized !== undefined && v.mediaAuthorized !== true) ||
        (v.content.some((b) => b.type === "image" || b.type === "video") &&
          v.mediaAuthorized !== true)
      )
        return null;
      break;
    case "remove":
      if (!only("version", "kind") || !version(v.version)) return null;
      break;
    case "like":
      if (!only("commentId", "liked") || !optionalComment || typeof v.liked !== "boolean")
        return null;
      break;
    case "comment":
      if (
        !only("commentId", "replyTo", "text") ||
        !trailId(v.commentId) ||
        !comment(v.text) ||
        (v.replyTo !== undefined && !trailId(v.replyTo))
      )
        return null;
      break;
    case "edit-comment":
      if (
        !only("commentId", "version", "text") ||
        !trailId(v.commentId) ||
        !version(v.version) ||
        !comment(v.text)
      )
        return null;
      break;
    case "remove-comment":
      if (!only("commentId", "version") || !trailId(v.commentId) || !version(v.version))
        return null;
      break;
    case "report":
      if (!only("commentId", "kind") || !optionalComment || (v.kind && v.commentId)) return null;
      break;
    case "discard":
      if (!only()) return null;
      break;
    default:
      return null;
  }
  return { action, body: v } as TrailCommand;
}
