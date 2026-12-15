export const CAMPUS_MEDIA_MIMES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
  "video/mp4",
] as const;
export const CAMPUS_MEDIA_STATE_LABELS = {
  PENDING: "待核对",
  AVAILABLE: "可用",
  REFERENCED: "已引用",
  EXPIRED: "已过期",
  ARCHIVED: "已归档",
  REVOKED: "已撤回",
  DELETED: "已软删除",
} as const;
export type CampusMediaMime = (typeof CAMPUS_MEDIA_MIMES)[number];
export type CampusMediaUpload = {
  id: string;
  title: string;
  mime: CampusMediaMime;
  base64: string;
  expiresOn: string | null;
};
export type CampusMediaCommand = {
  version: number;
  action: "APPROVE" | "ARCHIVE" | "REVOKE" | "SOFT_DELETE" | "RESTORE";
  confirmed: true;
};
export type CampusMediaMetadata = {
  version: number;
  title: string;
  expiresOn: string | null;
  confirmed: true;
};
export type CampusMediaReplacement = {
  version: number;
  targetId: string;
  targetVersion: number;
  confirmed: true;
};
export type CampusActivityDraft = {
  id: string;
  version: number;
  title: string;
  summary: string;
  body: string;
  startDate: string;
  endDate: string;
  location: string;
  images: { id: string; alt: string }[];
  privateNotes: string;
};
export type CampusActivityCommand = {
  version: number;
  action: "PUBLISH" | "UNPUBLISH";
  confirmed: true;
};
export type CampusMediaReference = {
  kind: "ACTIVITY" | "TEACHER_INTRO" | "FAMILY_GUIDE" | "CAROUSEL";
  id: string;
  title: string;
  version: number;
  usage: ("DRAFT" | "PUBLISHED")[];
};
export type CampusMediaRow = {
  id: string;
  title: string;
  mime: CampusMediaMime;
  sizeBytes: number;
  checksum: string;
  state: keyof typeof CAMPUS_MEDIA_STATE_LABELS;
  version: number;
  expiresOn: string | null;
  updatedAt: string;
  references: CampusMediaReference[];
};
export type PublicCampusActivity = {
  id: string;
  version: number;
  title: string;
  summary: string;
  body: string;
  startDate: string;
  endDate: string;
  location: string;
  images: {
    id: string;
    alt: string;
    mime: Exclude<CampusMediaMime, "application/pdf">;
  }[];
  publishedAt: string;
};
export type CampusActivityRow = {
  id: string;
  version: number;
  status: "DRAFT" | "PUBLISHED" | "UNPUBLISHED";
  draft: CampusActivityDraft;
  published: PublicCampusActivity | null;
  updatedAt: string;
};
export type CampusContentProjection = {
  media: CampusMediaRow[];
  activities: CampusActivityRow[];
};
export type CampusContentLinks = {
  teachers: {id:string;name:string;version:number;status:string;photoAssetId:string|null}[];
  libraries: {id:string;title:string;kind:"RESOURCE"|"GUIDE";version:number;status:string;assetIds:string[]}[];
};
export type CampusLibraryAttachment={id:string;title:string;mime:CampusMediaMime;sizeBytes:number};
export function parseCampusLibraryAttachments(v:unknown):CampusLibraryAttachment[]|undefined{
  if(!object(v)||Object.keys(v).length!==1||!Array.isArray(v.attachments)||v.attachments.length>8)return;
  const rows:CampusLibraryAttachment[]=[],seen=new Set<string>();
  for(const r of v.attachments){
    if(!object(r)||Object.keys(r).length!==4||!campusContentUuid(r.id)||seen.has(r.id)||typeof r.title!=="string"||!r.title.trim()||r.title.length>160||!(CAMPUS_MEDIA_MIMES as readonly unknown[]).includes(r.mime)||!Number.isInteger(r.sizeBytes)||Number(r.sizeBytes)<1||Number(r.sizeBytes)>5242880)return;
    seen.add(r.id);rows.push({id:r.id,title:r.title,mime:r.mime as CampusMediaMime,sizeBytes:Number(r.sizeBytes)});
  }
  return rows;
}
export function parseCampusContentLinks(v:unknown):CampusContentLinks|undefined{
  if(!object(v)||Object.keys(v).length!==2||!Array.isArray(v.teachers)||v.teachers.length>100||!Array.isArray(v.libraries)||v.libraries.length>1000)return;
  const teachers:CampusContentLinks["teachers"]=[],libraries:CampusContentLinks["libraries"]=[];
  const ids=new Set<string>();
  for(const r of v.teachers){
    if(!object(r)||Object.keys(r).length!==5||!campusContentUuid(r.id)||ids.has(r.id)||typeof r.name!=="string"||!r.name.trim()||r.name.length>160||!Number.isInteger(r.version)||Number(r.version)<1||!["DRAFT","PUBLISHED","ARCHIVED"].includes(String(r.status))||(r.photoAssetId!==null&&!campusContentUuid(r.photoAssetId)))return;
    ids.add(r.id);teachers.push({id:r.id,name:r.name,version:Number(r.version),status:String(r.status),photoAssetId:r.photoAssetId as string|null});
  }
  ids.clear();
  for(const r of v.libraries){
    if(!object(r)||Object.keys(r).length!==6||!campusContentUuid(r.id)||ids.has(r.id)||typeof r.title!=="string"||!r.title.trim()||r.title.length>160||!Number.isInteger(r.version)||Number(r.version)<1||!["RESOURCE","GUIDE"].includes(String(r.kind))||!["PUBLISHED","REVOKED"].includes(String(r.status))||!Array.isArray(r.assetIds)||r.assetIds.length>8||!r.assetIds.every(campusContentUuid)||new Set(r.assetIds).size!==r.assetIds.length)return;
    ids.add(r.id);libraries.push({id:r.id,title:r.title,version:Number(r.version),kind:r.kind as "RESOURCE"|"GUIDE",status:String(r.status),assetIds:r.assetIds as string[]});
  }
  return {teachers,libraries};
}
export function parseCampusContentLink(value:unknown,kind:"teacher"|"library"): {version:number;confirmed:true;assetId:string|null}|{version:number;confirmed:true;assetIds:string[]}|undefined {
  if(!object(value)||value.confirmed!==true||!Number.isInteger(value.version)||Number(value.version)<1||Number(value.version)>=2147483647)return;
  if(kind==="teacher"){
    if(Object.keys(value).length!==3||!("assetId" in value)||(value.assetId!==null&&!campusContentUuid(value.assetId)))return;
    return {version:Number(value.version),confirmed:true,assetId:value.assetId===null?null:String(value.assetId).toLowerCase()};
  }
  if(Object.keys(value).length!==3||!Array.isArray(value.assetIds)||value.assetIds.length>8||!value.assetIds.every(campusContentUuid))return;
  const assetIds=(value.assetIds as string[]).map(id=>id.toLowerCase());
  if(new Set(assetIds).size!==assetIds.length)return;
  return {version:Number(value.version),confirmed:true,assetIds};
}
const object = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const exact = (
  v: unknown,
  keys: readonly string[],
): v is Record<string, unknown> =>
  object(v) &&
  Object.keys(v).length === keys.length &&
  keys.every((k) => Object.prototype.hasOwnProperty.call(v, k));
export const campusContentUuid = (v: unknown): v is string =>
  typeof v === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(
    v,
  );
export const campusContentDay = (v: unknown): v is string =>
  typeof v === "string" &&
  /^(?!0000)\d{4}-\d{2}-\d{2}$/u.test(v) &&
  Number.isFinite(Date.parse(v + "T00:00:00.000Z")) &&
  new Date(v + "T00:00:00.000Z").toISOString().slice(0, 10) === v;
const version = (v: unknown, zero = false): v is number =>
  Number.isSafeInteger(v) &&
  (v as number) >= (zero ? 0 : 1) &&
  (v as number) <= 2147483647;
function text(
  v: unknown,
  max: number,
  empty = false,
  multiline = false,
): v is string {
  return (
    typeof v === "string" &&
    (empty || v.length > 0) &&
    v.trim() === v &&
    v.normalize("NFC") === v &&
    v.length <= max &&
    !/[<>]/u.test(v) &&
    Array.from(v).every((c) => {
      const n = c.charCodeAt(0);
      return (n >= 32 && n !== 127) || (multiline && [9, 10, 13].includes(n));
    })
  );
}
function base64(v: unknown): v is string {
  if (
    typeof v !== "string" ||
    v.length < 4 ||
    v.length > 6990508 ||
    v.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]*={0,2}$/u.test(v)
  )
    return false;
  const padding = v.endsWith("==") ? 2 : v.endsWith("=") ? 1 : 0;
  if ((v.length / 4) * 3 - padding > 5 * 1024 * 1024) return false;
  const last =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".indexOf(
      v[v.length - padding - 1]!,
    );
  return (
    last >= 0 &&
    (padding === 2 ? last % 16 === 0 : padding === 1 ? last % 4 === 0 : true)
  );
}
export function parseCampusMediaUpload(v: unknown): CampusMediaUpload | null {
  return exact(v, ["id", "title", "mime", "base64", "expiresOn"]) &&
    campusContentUuid(v.id) &&
    text(v.title, 120) &&
    typeof v.mime === "string" &&
    (CAMPUS_MEDIA_MIMES as readonly string[]).includes(v.mime) &&
    base64(v.base64) &&
    (v.expiresOn === null || campusContentDay(v.expiresOn))
    ? (v as CampusMediaUpload)
    : null;
}
export function parseCampusMediaCommand(v: unknown): CampusMediaCommand | null {
  return exact(v, ["version", "action", "confirmed"]) &&
    version(v.version) &&
    ["APPROVE", "ARCHIVE", "REVOKE", "SOFT_DELETE", "RESTORE"].includes(
      String(v.action),
    ) &&
    v.confirmed === true
    ? (v as CampusMediaCommand)
    : null;
}
export function parseCampusMediaMetadata(
  v: unknown,
): CampusMediaMetadata | null {
  return exact(v, ["version", "title", "expiresOn", "confirmed"]) &&
    version(v.version) &&
    text(v.title, 120) &&
    (v.expiresOn === null || campusContentDay(v.expiresOn)) &&
    v.confirmed === true
    ? (v as CampusMediaMetadata)
    : null;
}
export function parseCampusMediaReplacement(
  v: unknown,
): CampusMediaReplacement | null {
  return exact(v, ["version", "targetId", "targetVersion", "confirmed"]) &&
    version(v.version) &&
    version(v.targetVersion) &&
    campusContentUuid(v.targetId) &&
    v.confirmed === true
    ? (v as CampusMediaReplacement)
    : null;
}
export function parseCampusActivityDraft(
  v: unknown,
): CampusActivityDraft | null {
  if (
    !exact(v, [
      "id",
      "version",
      "title",
      "summary",
      "body",
      "startDate",
      "endDate",
      "location",
      "images",
      "privateNotes",
    ]) ||
    !campusContentUuid(v.id) ||
    !version(v.version, true) ||
    !text(v.title, 120) ||
    !text(v.summary, 500, true, true) ||
    !text(v.body, 5000, true, true) ||
    !campusContentDay(v.startDate) ||
    !campusContentDay(v.endDate) ||
    v.startDate > v.endDate ||
    !text(v.location, 120, true) ||
    !text(v.privateNotes, 500, true, true) ||
    !Array.isArray(v.images) ||
    v.images.length > 8
  )
    return null;
  const ids = new Set<string>();
  for (const image of v.images) {
    if (
      !exact(image, ["id", "alt"]) ||
      !campusContentUuid(image.id) ||
      !text(image.alt, 120) ||
      ids.has(image.id)
    )
      return null;
    ids.add(image.id);
  }
  return v as CampusActivityDraft;
}
export function parseCampusActivityCommand(
  v: unknown,
): CampusActivityCommand | null {
  return exact(v, ["version", "action", "confirmed"]) &&
    version(v.version) &&
    ["PUBLISH", "UNPUBLISH"].includes(String(v.action)) &&
    v.confirmed === true
    ? (v as CampusActivityCommand)
    : null;
}

export function parsePublicCampusActivity(
  value: unknown,
): PublicCampusActivity | null {
  if (
    !exact(value, [
      "id",
      "version",
      "title",
      "summary",
      "body",
      "startDate",
      "endDate",
      "location",
      "images",
      "publishedAt",
    ]) ||
    !version(value.version) ||
    !Array.isArray(value.images)
  )
    return null;
  for (const image of value.images) {
    if (
      !exact(image, ["id", "alt", "mime"]) ||
      typeof image.mime !== "string" ||
      !["image/png", "image/jpeg", "image/webp", "video/mp4"].includes(image.mime)
    )
      return null;
  }
  const { publishedAt, ...draft } = value;
  if (
    !instant(publishedAt) ||
    !parseCampusActivityDraft({
      ...draft,
      privateNotes: "",
      images: value.images.map((image) => ({ id: image.id, alt: image.alt })),
    })
  )
    return null;
  return value as PublicCampusActivity;
}

const instant = (value: unknown): value is string =>
  typeof value === "string" &&
  Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString() === value;
const uniqueIds = (rows: readonly { id: string }[]) =>
  new Set(rows.map((row) => row.id.toLowerCase())).size === rows.length;
export function parseCampusMediaRow(value: unknown): CampusMediaRow | null {
  if (
    !exact(value, [
      "id",
      "title",
      "mime",
      "sizeBytes",
      "checksum",
      "state",
      "version",
      "expiresOn",
      "updatedAt",
      "references",
    ]) ||
    !campusContentUuid(value.id) ||
    !text(value.title, 120) ||
    !(CAMPUS_MEDIA_MIMES as readonly unknown[]).includes(value.mime) ||
    !Number.isSafeInteger(value.sizeBytes) ||
    Number(value.sizeBytes) < 1 ||
    Number(value.sizeBytes) > 5242880 ||
    typeof value.checksum !== "string" ||
    !/^[a-f0-9]{64}$/u.test(value.checksum) ||
    typeof value.state !== "string" ||
    !Object.prototype.hasOwnProperty.call(
      CAMPUS_MEDIA_STATE_LABELS,
      value.state,
    ) ||
    !version(value.version) ||
    !(value.expiresOn === null || campusContentDay(value.expiresOn)) ||
    !instant(value.updatedAt) ||
    !Array.isArray(value.references) ||
    value.references.length > 1000
  )
    return null;
  const keys = new Set<string>();
  for (const ref of value.references) {
    if (
      !exact(ref, ["kind", "id", "title", "version", "usage"]) ||
      !["ACTIVITY", "TEACHER_INTRO", "FAMILY_GUIDE", "CAROUSEL"].includes(
        String(ref.kind),
      ) ||
      !campusContentUuid(ref.id) ||
      !text(ref.title, 120) ||
      !version(ref.version) ||
      !Array.isArray(ref.usage) ||
      ref.usage.length < 1 ||
      ref.usage.length > 2 ||
      ref.usage.some((u) => !["DRAFT", "PUBLISHED"].includes(u)) ||
      new Set(ref.usage).size !== ref.usage.length
    )
      return null;
    const key = ref.kind + ":" + ref.id.toLowerCase();
    if (keys.has(key)) return null;
    keys.add(key);
  }
  return value as CampusMediaRow;
}
export function parseCampusActivityRow(
  value: unknown,
): CampusActivityRow | null {
  if (
    !exact(value, [
      "id",
      "version",
      "status",
      "draft",
      "published",
      "updatedAt",
    ]) ||
    !campusContentUuid(value.id) ||
    !version(value.version) ||
    !["DRAFT", "PUBLISHED", "UNPUBLISHED"].includes(String(value.status)) ||
    !instant(value.updatedAt)
  )
    return null;
  const draft = parseCampusActivityDraft(value.draft);
  if (!draft || draft.id !== value.id || draft.version !== value.version)
    return null;
  const published =
    value.published === null
      ? null
      : parsePublicCampusActivity(value.published);
  if (
    (value.published !== null && !published) ||
    (published &&
      (published.id !== value.id || published.version > value.version)) ||
    (value.status === "PUBLISHED" && !published) ||
    (value.status === "DRAFT" && published)
  )
    return null;
  return value as CampusActivityRow;
}
export function parseCampusContentProjection(
  value: unknown,
): CampusContentProjection | null {
  if (
    !exact(value, ["media", "activities"]) ||
    !Array.isArray(value.media) ||
    !Array.isArray(value.activities) ||
    value.media.length > 200 ||
    value.activities.length > 1000 ||
    !value.media.every(parseCampusMediaRow) ||
    !value.activities.every(parseCampusActivityRow) ||
    !uniqueIds(value.media) ||
    !uniqueIds(value.activities)
  )
    return null;
  return value as CampusContentProjection;
}

export function parsePublicCampusActivities(
  value: unknown,
): PublicCampusActivity[] | null {
  if (
    !exact(value, ["activities"]) ||
    !Array.isArray(value.activities) ||
    value.activities.length > 1000 ||
    !value.activities.every(parsePublicCampusActivity) ||
    !uniqueIds(value.activities)
  )
    return null;
  return value.activities as PublicCampusActivity[];
}

export interface CampusServiceInfo {
  grades: string;
  schoolDays: string;
  holidays: string;
  fees: string;
  pickup: string;
  validThrough: string;
}
export function parseCampusServiceInfo(value: unknown): CampusServiceInfo | undefined {
  if (!object(value) || Object.keys(value).length !== 6 ||
      !text(value.grades, 80) || !text(value.schoolDays, 160) ||
      !text(value.holidays, 160) || !text(value.fees, 240) ||
      !text(value.pickup, 160) || !campusContentDay(value.validThrough)) return;
  const { grades, schoolDays, holidays, fees, pickup, validThrough } = value;
  return { grades, schoolDays, holidays, fees, pickup, validThrough };
}

export type CampusIntroductionCommand =
  | { campusId: string; version: number; action: "SAVE"; description: string; photoId: string; service?: CampusServiceInfo }
  | { campusId: string; version: number; action: "PUBLISH" | "UNPUBLISH"; confirmed: true };

export function parseCampusIntroductionCommand(value: unknown): CampusIntroductionCommand | undefined {
  if (!object(value) || !campusContentUuid(value.campusId) || !version(value.version, true) || value.version >= 2147483647) return;
  const base = { campusId: value.campusId.toLowerCase(), version: value.version };
  if (value.action === "SAVE" && text(value.description, 800, false, true) && campusContentUuid(value.photoId)) {
    const service = parseCampusServiceInfo(value.service);
    if (("service" in value && !service) || Object.keys(value).length !== (service ? 6 : 5)) return;
    return { ...base, action: value.action, description: value.description, photoId: value.photoId.toLowerCase(), ...(service && {service}) };
  }
  if ((value.action === "PUBLISH" || value.action === "UNPUBLISH") && Object.keys(value).length === 4 && value.confirmed === true && value.version > 0) {
    return { ...base, action: value.action, confirmed: true };
  }
}

export interface CampusIntroductionState {
  campusId: string;
  campusName: string;
  introduction: {
    version: number;
    description: string;
    photoId: string;
    service?: CampusServiceInfo;
    status: "DRAFT" | "PUBLISHED" | "UNPUBLISHED";
    publishedVersion: number;
  } | null;
}

export function parseCampusIntroductionState(value: unknown): CampusIntroductionState | undefined {
  if (!object(value) || !campusContentUuid(value.campusId) || typeof value.campusName !== "string" ||
    !value.campusName.trim() || value.campusName.length > 180) return;
  if (value.introduction === null) return { campusId: value.campusId, campusName: value.campusName, introduction: null };
  const draft = value.introduction;
  const service = object(draft) && parseCampusServiceInfo(draft.service);
  if (object(draft) && "service" in draft && !service) return;
  if (!object(draft) || !text(draft.description, 800, false, true) || !campusContentUuid(draft.photoId) ||
    !version(draft.version) || draft.version === 0 || !version(draft.publishedVersion, true) || draft.publishedVersion > draft.version ||
    (draft.status !== "DRAFT" && draft.status !== "PUBLISHED" && draft.status !== "UNPUBLISHED") ||
    (draft.status === "PUBLISHED") !== (draft.publishedVersion > 0)) return;
  return {
    campusId: value.campusId, campusName: value.campusName,
    introduction: { ...(service && {service}), version: draft.version, description: draft.description, photoId: draft.photoId, status: draft.status, publishedVersion: draft.publishedVersion },
  };
}

export interface PublicCampusIntroduction { id: string; name: string; description: string; hasPhoto: boolean; service?: CampusServiceInfo }
export function parsePublicCampusIntroductions(value: unknown): PublicCampusIntroduction[] | undefined {
  if (!Array.isArray(value)) return;
  const rows: PublicCampusIntroduction[] = [];
  const seen = new Set<string>();
  for (const row of value) {
    if (!object(row)) return;
    const service = parseCampusServiceInfo(row.service);
    if (("service" in row && !service) || Object.keys(row).length !== (service ? 5 : 4) || !campusContentUuid(row.id) || seen.has(row.id) || typeof row.name !== "string" ||
      !row.name.trim() || row.name.length > 180 || !text(row.description, 800, false, true) || typeof row.hasPhoto !== "boolean") return;
    seen.add(row.id);
    rows.push({ id: row.id, name: row.name, description: row.description, hasPhoto: row.hasPhoto, ...(service && {service}) });
  }
  return rows;
}

export function mealPhotoAssetId(value: unknown): string | undefined {
  const prefix = "file-ref:/campus-media/";
  if (typeof value !== "string" || !value.startsWith(prefix)) return;
  const id = value.slice(prefix.length);
  return campusContentUuid(id) ? id.toLowerCase() : undefined;
}

export function parseCampusMediaRange(value: unknown, size: number): { start: number; end: number } | null {
  if (typeof value !== "string" || !Number.isSafeInteger(size) || size < 1) return null;
  const match = /^bytes=([0-9]{0,15})-([0-9]{0,15})$/u.exec(value);
  if (!match || (!match[1] && !match[2])) return null;
  if (!match[1]) {
    const suffixLength = Number(match[2]);
    return suffixLength > 0 ? { start: Math.max(0, size - suffixLength), end: size - 1 } : null;
  }
  const start = Number(match[1]), end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start <= end ? { start, end } : null;
}
