export const CAMPUS_MEDIA_MIMES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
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
  kind: "ACTIVITY" | "TEACHER_INTRO" | "FAMILY_GUIDE";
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
    typeof value.publishedAt !== "string" ||
    !Number.isFinite(Date.parse(value.publishedAt)) ||
    new Date(value.publishedAt).toISOString() !== value.publishedAt ||
    !Array.isArray(value.images)
  )
    return null;
  for (const image of value.images) {
    if (
      !exact(image, ["id", "alt", "mime"]) ||
      typeof image.mime !== "string" ||
      !["image/png", "image/jpeg", "image/webp"].includes(image.mime)
    )
      return null;
  }
  const { publishedAt: _publishedAt, ...draft } = value;
  if (
    !parseCampusActivityDraft({
      ...draft,
      privateNotes: "",
      images: value.images.map((image) => ({ id: image.id, alt: image.alt })),
    })
  )
    return null;
  return value as PublicCampusActivity;
}
