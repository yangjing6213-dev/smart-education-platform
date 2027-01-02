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
  collection?: HomeworkSummary;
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
  review: HomeworkInput;
  feed: PublicationKind & { reviewList?: "assigned"|"pending"; inbox?: true | "operations"; includeCampus?: true; checkRecipients?: true; offset?: number; classRef?: string; scope?: string };
  detail: Target & PublicationKind & { offset?: number };
  publish: Target & PublicationKind & {
    version: number;
    classRef: string;
    day: string;
    content: TrailBlock[];
    confirmed: true;
    expectedRecipients?: number;
    mediaAuthorized?: true;
    collect?: Collection;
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
export type TrailResult<K extends TrailAction> = K extends "review" ? HomeworkBoard : K extends "feed"
  ? TrailFeed
  : K extends "detail"
    ? TrailNote
    : { id: string };
export const trailActions = [
  "review",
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
  if(action==="review")return validHomework(v)?{action,body:v}:null;
  if (v.kind !== undefined && v.kind !== "homework") return null;
  if (action === "feed") {
    return allowed(v, ["scope", "offset", "classRef", "inbox", "kind", "includeCampus", "checkRecipients", "reviewList"]) &&
      (v.reviewList===undefined||((v.reviewList==="assigned"||v.reviewList==="pending") && v.kind==="homework" && v.inbox===undefined && v.checkRecipients===undefined)) &&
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
        !only("version", "classRef", "day", "content", "confirmed", "mediaAuthorized", "kind", "expectedRecipients", "collect") ||
        (v.collect!==undefined && (v.kind!=="homework"||v.version!==0||!validCollection(v.collect))) ||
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

// Private student work never appears in class notes or comments. Slots are opaque ids
// scoped to a single assignment. Coordinates are thousandths of the upright image.
export const homeworkLimit = 50 * 1024 * 1024;
export const inkColors = ["#e33b3b", "#1264c2", "#087a45"] as const;
export const penSizes = [2, 4, 8] as const;
export type Pen = { color: typeof inkColors[number]; width: typeof penSizes[number] };
export type Point = [number, number];
export type PictureMark = Pen & {file:string} & (
  | {kind:"ink"; points:Point[]}
  | {kind:"text"; x:number; y:number; text:string}
);
export type TimeMark = {kind:"time";file:string;second:number;text:string};
export type WorkMark = PictureMark | TimeMark;
export type Collection = {deadline:string|null};
export type Feedback = Collection & {outcome:"done"|"revise"; comment:string; marks:WorkMark[]};
export const blankFeedback = ():Feedback => ({outcome:"done",comment:"",marks:[],deadline:null});
export const homeworkStates = {
  missing:"待提交", pending:"待批阅", grading:"批阅中", revise:"待订正", done:"已完成",
  unbound:"未关联", exempt:"已免交",
} as const;
export type WorkState = keyof typeof homeworkStates;
export type HomeworkSummary = Collection & {
  closed:boolean; assigned:boolean; waiting:number; submitted:number; total:number; corrections:number;
};
export type HomeworkFile = {
  id:string; type:"image"|"video"; size:number; seconds:number;
};
export type RosterItem = {
  slot:string; name:string; state:WorkState; version:number; turn:number; late:boolean;
  read:boolean; event:string|null;
};
export type WorkTurn = {
  turn:number; message:string; files:HomeworkFile[]; at:string; late:boolean;
  review:Feedback|null; gradedAt:string|null; corrected:boolean;
};
export type HomeworkBoard = Collection & {
  id:string; role:"staff"|"parent"; scope:string; closed:boolean; version:number;
  rows:RosterItem[]; reviewers:{key:string;name:string}[]; notices:string[];
  paused?:boolean;
  fileId?:string;
  work?:{
    slot:string; history:WorkTurn[]; more:boolean; draft:Feedback|null;
    uploads:HomeworkFile[]; due:string|null;
  };
};
type WorkTarget = {slot:string;version:number};
type Confirm = {confirmed:true;request:string};
export type HomeworkInput = {scope:string;id:string} & (
  | {op:"board";slot?:string;before?:number}
  | ({op:"seen"|"begin"|"unlock"} & WorkTarget)
  | ({op:"file";size:number;mime:"image/jpeg"|"image/png"|"image/webp"|"video/mp4"|"video/quicktime"} & WorkTarget)
  | ({op:"discard";file:string} & WorkTarget)
  | ({op:"submit";files:string[];message:string;authorized:true} & WorkTarget & Confirm)
  | ({op:"save";review:Feedback} & WorkTarget)
  | ({op:"grade";review:Feedback} & WorkTarget & Confirm)
  | ({op:"withdraw";reason:string} & WorkTarget & Confirm)
  | ({op:"close";version:number} & Confirm)
  | ({op:"supplement";version:number;text:string} & Confirm)
  | ({op:"handoff";version:number;reviewer:string} & Confirm)
);
const exact = (v:Record<string,unknown>,...keys:string[]) => Object.keys(v).every(k=>keys.includes(k));
const digest = (v:unknown) => typeof v==="string" && /^[0-9a-f]{32}$/u.test(v);
const num = (v:unknown,max=2147483646,min=0) => Number.isSafeInteger(v) && Number(v)>=min && Number(v)<=max;
const workText = (v:unknown,limit:number,empty=false): v is string =>
  typeof v==="string" && (empty || !!v.trim()) && v.length<=limit && !/[^\t\n\u0020-\u007e\u0080-\ud7ff\ue000-\u{10ffff}]/u.test(v);
const date = (v:unknown) => typeof v==="string" && Number.isFinite(Date.parse(v));
export function validDue(s:unknown):s is string|null {
  if (s===null) return true;
  if (typeof s!=="string" || !/^20\d\d-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:00\+08:00$/u.test(s)) return false;
  const d = new Date(s.slice(0,10)+"T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10)===s.slice(0,10);
}
export const validCollection = (v:unknown):v is Collection => trailRecord(v) && exact(v,"deadline") && validDue(v.deadline);
export function validMark(v:unknown):v is WorkMark {
  if(!trailRecord(v) || !trailId(v.file)) return false;
  if(v.kind==="time") return exact(v,"kind","file","second","text") && num(v.second,60) && workText(v.text,240);
  if(!inkColors.some(c=>c===v.color) || !penSizes.some(s=>s===v.width)) return false;
  const base=["kind","file","color","width"];
  if(v.kind==="text") return exact(v,...base,"x","y","text") && num(v.x,1000) && num(v.y,1000) && workText(v.text,60) && !v.text.includes("\n");
  return v.kind==="ink" && exact(v,...base,"points") && Array.isArray(v.points) && v.points.length>=2 && v.points.length<=512 &&
    v.points.every((p:unknown)=>Array.isArray(p) && p.length===2 && num(p[0],1000) && num(p[1],1000));
}
// Leave space for the command envelope inside the existing 64 KiB gateway limit.
export function validFeedback(v:unknown,publish=true):v is Feedback {
  if(!trailRecord(v) || !exact(v,"outcome","comment","deadline","marks") || !validDue(v.deadline) ||
     !(v.outcome==="revise" || (v.outcome==="done" && v.deadline===null)) ||
     !workText(v.comment,1500,true) || !Array.isArray(v.marks) || v.marks.length>120 || !v.marks.every(validMark)) return false;
  if(publish && !v.comment.trim() && (v.outcome==="revise" || !v.marks.length)) return false;
  return encodeURIComponent(JSON.stringify(v)).replace(/%../gu,".").length<=61440;
}
export function marksMatch(review:Feedback,files:HomeworkFile[]) {
  return review.marks.every(mark=>files.some(f=>f.id===mark.file &&
    (mark.kind==="time"?f.type==="video" && mark.second<=f.seconds:f.type==="image")));
}
export function validHomework(v:unknown):v is HomeworkInput {
  if(!trailRecord(v)||!digest(v.scope)||!trailId(v.id)) return false;
  const only=(...keys:string[])=>exact(v,"id","op","scope",...keys);
  if(v.op==="board") return only("slot","before") && (v.slot===undefined || trailId(v.slot)) &&
    (v.before===undefined || (trailId(v.slot)&&num(v.before,2147483646,1)));
  if(!num(v.version)) return false;
  const confirm = ["confirmed","request"];
  const ok = v.confirmed===true && trailId(v.request);
  if(v.op==="close") return ok && only("version",...confirm);
  if(v.op==="supplement") return ok && only("version","text",...confirm) && workText(v.text,500);
  if(v.op==="handoff") return ok && only("version","reviewer",...confirm) && digest(v.reviewer);
  if(!trailId(v.slot)) return false;
  const work=(...keys:string[])=>only("slot","version",...keys);
  switch(v.op) {
    case "file":return work("size","mime") && num(v.size,homeworkLimit,1) &&
      ["image/jpeg","image/png","image/webp","video/mp4","video/quicktime"].some(m=>m===v.mime);
    case "discard":return work("file") && trailId(v.file);
    case "submit":return ok && work("authorized","message","files",...confirm) && v.authorized===true &&
      workText(v.message,500,true) && Array.isArray(v.files) && v.files.length>=1 && v.files.length<=10 &&
      v.files.every(trailId) && new Set(v.files).size===v.files.length;
    case "seen":case "begin":case "unlock":return work();
    case "save":return work("review") && validFeedback(v.review,false);
    case "grade":return ok && work("review",...confirm) && validFeedback(v.review);
    case "withdraw":return ok && work("reason",...confirm) && workText(v.reason,300);
    default:return false;
  }
}
export function validHomeworkSummary(v:unknown):v is HomeworkSummary {
  return trailRecord(v) && (date(v.deadline)||v.deadline===null) && typeof v.closed==="boolean" && typeof v.assigned==="boolean" &&
    [v.total,v.waiting,v.submitted,v.corrections].every(n=>num(n));
}
function validFile(f:unknown):f is HomeworkFile {
  return trailRecord(f) && exact(f,"id","type","size","seconds") && trailId(f.id) && num(f.size,homeworkLimit,1) &&
    (f.type==="image" ? f.seconds===0 : f.type==="video" && typeof f.seconds==="number" && f.seconds>0 && f.seconds<=60);
}
function validTurn(v:unknown) {
  return trailRecord(v) && exact(v,"turn","message","files","at","late","review","gradedAt","corrected") &&
    num(v.turn,2147483646,1) && date(v.at) && typeof v.late==="boolean" && workText(v.message,500,true) &&
    Array.isArray(v.files) && v.files.length>0 && v.files.length<=10 && v.files.every(validFile) &&
    typeof v.corrected==="boolean" && (v.review===null ? v.gradedAt===null :
      date(v.gradedAt) && validFeedback(v.review) && marksMatch(v.review,v.files));
}
export function validHomeworkBoard(v:unknown):v is HomeworkBoard {
  if(!trailRecord(v) || !exact(v,"id","role","scope","closed","version","deadline","notices","reviewers","rows","work","fileId","paused") ||
    !trailId(v.id)||!digest(v.scope)||!(v.role==="staff"||v.role==="parent")||!num(v.version)||
    !(date(v.deadline)||v.deadline===null)||typeof v.closed!=="boolean"||!Array.isArray(v.rows)||
    !v.rows.every((r:unknown)=>trailRecord(r)&&exact(r,"slot","name","turn","version","state","late","read","event")&&
      trailId(r.slot)&&workText(r.name,200)&&num(r.version)&&num(r.turn)&&typeof r.state==="string"&&Object.prototype.hasOwnProperty.call(homeworkStates,r.state)&&
      typeof r.late==="boolean"&&typeof r.read==="boolean"&&(r.event===null||digest(r.event)))||
    !Array.isArray(v.notices)||!v.notices.every(s=>workText(s,500))||
    !Array.isArray(v.reviewers)||(v.role==="parent"&&v.reviewers.length>0)||
    !v.reviewers.every((r:unknown)=>trailRecord(r)&&exact(r,"key","name")&&digest(r.key)&&workText(r.name,200))||
    (v.paused!==undefined && typeof v.paused!=="boolean") || (v.fileId!==undefined && !trailId(v.fileId)))return false;
  const w=v.work;
  return w===undefined||(trailRecord(w)&&exact(w,"slot","history","more","draft","uploads","due")&&trailId(w.slot)&&v.rows.some(r=>r.slot===w.slot)&&
    Array.isArray(w.history)&&w.history.every(validTurn)&&typeof w.more==="boolean"&&(date(w.due)||w.due===null)&&
    Array.isArray(w.uploads)&&w.uploads.every(validFile)&&(v.role==="parent"||!w.uploads.length)&&
    (w.draft===null||(v.role==="staff"&&validFeedback(w.draft,false)&&w.history.length>0&&marksMatch(w.draft,w.history[0].files))));
}
