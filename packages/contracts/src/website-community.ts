export type TeacherStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";
export type ReviewStatus = "SUBMITTED" | "APPROVED" | "REJECTED" | "WITHDRAWN";
export interface TeacherInput {
  name: string;
  education: string;
  position: string;
  specialties: string;
  status: TeacherStatus;
  version: number;
}
export interface ParentReviewInput {
  body: string;
  rating: number;
  consent: true;
  version: number;
}
export interface ReviewDecision {
  status: "APPROVED" | "REJECTED";
  featured: boolean;
  note: string;
  version: number;
}
export interface TeacherCard {
  id: string;
  name: string;
  education: string;
  position: string;
  specialties: string;
  has_photo: boolean;
}
export interface ParentReviewCard {
  id: string;
  body: string;
  rating: number;
  alias: "家长";
}
export interface ManagedTeacher extends TeacherCard {
  campus_id: string;
  status: TeacherStatus;
  version: number;
}
export interface ManagedReview {
  id: string;
  campus_id: string;
  body: string;
  rating: number;
  consent: boolean;
  status: ReviewStatus;
  featured: boolean;
  version: number;
  review_note: string;
  updated_at: string;
}
export interface CommunityCampus {
  id: string;
  name: string;
}
export interface PublicCommunity {
  teachers: TeacherCard[];
  reviews: ParentReviewCard[];
}
export interface ManagedCommunity {
  teachers: ManagedTeacher[];
  reviews: ManagedReview[];
  campuses: CommunityCampus[];
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
export const communityUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
export const communityRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
function exact(v: Record<string, unknown>, keys: string[]) {
  return (
    Object.keys(v).length === keys.length &&
    keys.every((k) => Object.prototype.hasOwnProperty.call(v, k))
  );
}
function text(v: unknown, max: number, empty = false): v is string {
  return (
    typeof v === "string" &&
    (empty || !!v.trim()) &&
    v === v.trim().normalize("NFC") &&
    v.length <= max &&
    ![...v].some(c=>{const n=c.charCodeAt(0);return c==="<"||c===">"||n<9||(n>=11&&n<=31)||n===127;})
  );
}
const version = (v: unknown, min = 0): v is number =>
  Number.isSafeInteger(v) && Number(v) >= min && Number(v) < 2147483647;
export function parseTeacherInput(v: unknown): TeacherInput | undefined {
  if (
    !communityRecord(v) ||
    !exact(v, ["name", "education", "position", "specialties", "status", "version"]) ||
    !text(v.name, 60) ||
    !text(v.education, 80) ||
    !text(v.position, 80) ||
    !text(v.specialties, 240) ||
    !["DRAFT", "PUBLISHED", "ARCHIVED"].includes(String(v.status)) ||
    !version(v.version)
  )
    return;
  return {
    name: v.name,
    education: v.education,
    position: v.position,
    specialties: v.specialties,
    status: v.status as TeacherStatus,
    version: v.version,
  };
}
export function parseParentReviewInput(v: unknown): ParentReviewInput | undefined {
  if (
    !communityRecord(v) ||
    !exact(v, ["body", "rating", "consent", "version"]) ||
    !text(v.body, 600) ||
    /(?:https?:|www\.|@|(?:\d[ -]?){7,})/iu.test(v.body) ||
    !Number.isInteger(v.rating) ||
    Number(v.rating) < 1 ||
    Number(v.rating) > 5 ||
    v.consent !== true ||
    !version(v.version)
  )
    return;
  return { body: v.body, rating: Number(v.rating), consent: true, version: v.version };
}
export function parseReviewDecision(v: unknown): ReviewDecision | undefined {
  if (
    !communityRecord(v) ||
    !exact(v, ["status", "featured", "note", "version"]) ||
    !["APPROVED", "REJECTED"].includes(String(v.status)) ||
    typeof v.featured !== "boolean" ||
    (v.featured && v.status !== "APPROVED") ||
    !text(v.note, 300, true) ||
    !version(v.version, 1)
  )
    return;
  return {
    status: v.status as ReviewDecision["status"],
    featured: v.featured,
    note: v.note,
    version: v.version,
  };
}
export function publicTeacher(v: Record<string, unknown>): TeacherCard | undefined {
  if (v.status !== "PUBLISHED") return;
  const { id, name, education, position, specialties, has_photo } = v;
  if (![id, name, education, position, specialties].every((x) => typeof x === "string")) return;
  return {
    id: id as string,
    name: name as string,
    education: education as string,
    position: position as string,
    specialties: specialties as string,
    has_photo: has_photo === true,
  };
}
export function publicReview(v: Record<string, unknown>): ParentReviewCard | undefined {
  if (
    v.status !== "APPROVED" ||
    v.consent !== true ||
    v.featured !== true ||
    typeof v.id !== "string" ||
    !text(v.body, 600) ||
    !Number.isInteger(v.rating) ||
    Number(v.rating) < 1 ||
    Number(v.rating) > 5
  )
    return;
  return { id: v.id, body: v.body, rating: Number(v.rating), alias: "家长" };
}
export function parseCommunityPayload(v: unknown, kind: "public"): PublicCommunity | undefined;
export function parseCommunityPayload(
  v: unknown,
  kind: "parent" | "admin",
): ManagedCommunity | undefined;
export function parseCommunityPayload(
  v: unknown,
  kind: "public" | "parent" | "admin",
): PublicCommunity | ManagedCommunity | undefined;
export function parseCommunityPayload(
  v: unknown,
  kind: "public" | "parent" | "admin",
): PublicCommunity | ManagedCommunity | undefined {
  if (
    !communityRecord(v) ||
    !Array.isArray(v.teachers) ||
    !Array.isArray(v.reviews) ||
    v.teachers.length > 100 ||
    v.reviews.length > 100
  )
    return;
  if (kind === "public") {
    const teachers: TeacherCard[] = [],
      reviews: ParentReviewCard[] = [];
    for (const row of v.teachers) {
      if (!communityRecord(row) || !communityUuid(row.id)) return;
      const p = publicTeacher({ ...row, status: "PUBLISHED" });
      if (
        !p ||
        !text(p.name, 60) ||
        !text(p.education, 80) ||
        !text(p.position, 80) ||
        !text(p.specialties, 240)
      )
        return;
      teachers.push(p);
    }
    for (const row of v.reviews) {
      if (!communityRecord(row) || !communityUuid(row.id)) return;
      const p = publicReview({ ...row, status: "APPROVED", consent: true, featured: true });
      if (!p) return;
      reviews.push(p);
    }
    return { teachers, reviews };
  }
  if (!Array.isArray(v.campuses) || v.campuses.length > 100) return;
  const campuses: CommunityCampus[] = [],
    teachers: ManagedTeacher[] = [],
    reviews: ManagedReview[] = [];
  for (const row of v.campuses) {
    if (!communityRecord(row) || !communityUuid(row.id) || !text(row.name, 120)) return;
    campuses.push({ id: row.id, name: row.name });
  }
  for (const row of v.teachers) {
    if (
      kind === "parent" ||
      !communityRecord(row) ||
      !communityUuid(row.id) ||
      !communityUuid(row.campus_id)
    )
      return;
    const parsed = parseTeacherInput({
      name: row.name,
      education: row.education,
      position: row.position,
      specialties: row.specialties,
      status: row.status,
      version: row.version,
    });
    if (!parsed || parsed.version < 1 || typeof row.has_photo !== "boolean") return;
    teachers.push({ id: row.id, campus_id: row.campus_id, ...parsed, has_photo: row.has_photo });
  }
  for (const row of v.reviews) {
    if (
      !communityRecord(row) ||
      !communityUuid(row.id) ||
      !communityUuid(row.campus_id) ||
      !text(row.body, 600) ||
      !version(row.version, 1) ||
      typeof row.consent !== "boolean" ||
      typeof row.featured !== "boolean" ||
      !text(row.review_note, 300, true) ||
      !["SUBMITTED", "APPROVED", "REJECTED", "WITHDRAWN"].includes(String(row.status)) ||
      !Number.isInteger(row.rating) ||
      Number(row.rating) < 1 ||
      Number(row.rating) > 5 ||
      typeof row.updated_at !== "string" ||
      !Number.isFinite(Date.parse(row.updated_at))
    )
      return;
    reviews.push({
      id: row.id,
      campus_id: row.campus_id,
      body: row.body,
      rating: Number(row.rating),
      consent: row.consent,
      status: row.status as ReviewStatus,
      featured: row.featured,
      version: row.version,
      review_note: row.review_note,
      updated_at: row.updated_at,
    });
  }
  return { teachers, reviews, campuses };
}
