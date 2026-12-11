export const STAFF_CREDENTIAL_IMAGE_BYTES = 10 * 1024 * 1024;

export const STAFF_CREDENTIAL_CATEGORY_LABELS = {
  TEACHING_QUALIFICATION: "教学资格",
  FIRST_AID_TRAINING: "急救培训",
  CHILDCARE_TRAINING: "托育培训",
} as const;
export const STAFF_CREDENTIAL_RESPONSIBLE_LABELS = {
  CAMPUS_OWNER: "校区负责人",
  STAFF_MEMBER: "材料所属老师",
} as const;
export const STAFF_CREDENTIAL_EXPIRY_LABELS = {
  VALID: "有效",
  EXPIRING_SOON: "30天内到期",
  EXPIRED: "已过期",
} as const;
export type CredentialCategory = keyof typeof STAFF_CREDENTIAL_CATEGORY_LABELS;
export type CredentialResponsibleRole = keyof typeof STAFF_CREDENTIAL_RESPONSIBLE_LABELS;
export type StaffCredentialCreate = {
  staffId: string;
  category: CredentialCategory;
  issueDate: string;
  expiryDate: string;
  responsibleRole: CredentialResponsibleRole;
};
export type StaffCredentialEdit = {
  version: number;
  issueDate: string;
  expiryDate: string;
  responsibleRole: CredentialResponsibleRole;
};
export type StaffCredentialRevision = Omit<StaffCredentialEdit, "version"> & {
  version: number;
  action: "CREATED" | "UPDATED";
  updatedAt: string;
  byLabel: string;
};
export type StaffCredentialRow = StaffCredentialCreate & {
  id: string;
  version: number;
  staffLabel: string;
  updatedAt: string;
  expiryStatus: keyof typeof STAFF_CREDENTIAL_EXPIRY_LABELS;
  history: StaffCredentialRevision[];
};
export type StaffCredentialProjection = {
  asOf: string;
  staff: { id: string; label: string; status: "ACTIVE" | "INACTIVE" }[];
  records: StaffCredentialRow[];
};
const object = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const exact = (v: unknown, keys: readonly string[]): v is Record<string, unknown> =>
  object(v) &&
  Object.keys(v).length === keys.length &&
  keys.every((k) => Object.prototype.hasOwnProperty.call(v, k));
const uuid = (v: unknown): v is string =>
  typeof v === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(v);
const label = (v: unknown): v is string =>
  typeof v === "string" &&
  v.length > 0 &&
  v.length <= 240 &&
  v.trim() === v &&
  Array.from(v).every((c) => c.charCodeAt(0) >= 32 && c.charCodeAt(0) !== 127);
const day = (v: unknown): v is string =>
  typeof v === "string" &&
  /^(?!0000)\d{4}-\d{2}-\d{2}$/u.test(v) &&
  Number.isFinite(Date.parse(v + "T00:00:00.000Z")) &&
  new Date(v + "T00:00:00.000Z").toISOString().slice(0, 10) === v;
const version = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 1;
const stamp = (v: unknown): v is string =>
  typeof v === "string" && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;
const metadata = (v: Record<string, unknown>) =>
  day(v.issueDate) &&
  day(v.expiryDate) &&
  v.issueDate <= v.expiryDate &&
  typeof v.responsibleRole === "string" &&
  Object.prototype.hasOwnProperty.call(STAFF_CREDENTIAL_RESPONSIBLE_LABELS, v.responsibleRole);
export function credentialExpiry(
  expiryDate: string,
  asOf: string,
): keyof typeof STAFF_CREDENTIAL_EXPIRY_LABELS {
  if (expiryDate < asOf) return "EXPIRED";
  return Date.parse(expiryDate) - Date.parse(asOf) <= 30 * 86400000 ? "EXPIRING_SOON" : "VALID";
}
export function parseStaffCredentialCreate(v: unknown): StaffCredentialCreate | null {
  return exact(v, ["staffId", "category", "issueDate", "expiryDate", "responsibleRole"]) &&
    uuid(v.staffId) &&
    typeof v.category === "string" &&
    Object.prototype.hasOwnProperty.call(STAFF_CREDENTIAL_CATEGORY_LABELS, v.category) &&
    metadata(v)
    ? (v as StaffCredentialCreate)
    : null;
}
export function parseStaffCredentialEdit(v: unknown): StaffCredentialEdit | null {
  return exact(v, ["version", "issueDate", "expiryDate", "responsibleRole"]) &&
    version(v.version) &&
    metadata(v)
    ? (v as StaffCredentialEdit)
    : null;
}
export function parseStaffCredentialProjection(v: unknown): StaffCredentialProjection | null {
  if (
    !exact(v, ["asOf", "staff", "records"]) ||
    !day(v.asOf) ||
    !Array.isArray(v.staff) ||
    v.staff.length > 1000 ||
    !Array.isArray(v.records) ||
    v.records.length > 1000
  )
    return null;
  const staff = new Map<string, { label: string }>(),
    ids = new Set<string>(),
    categories = new Set<string>();
  let revisions = 0;
  for (const s of v.staff) {
    if (
      !exact(s, ["id", "label", "status"]) ||
      !uuid(s.id) ||
      !label(s.label) ||
      !["ACTIVE", "INACTIVE"].includes(String(s.status)) ||
      staff.has(s.id)
    )
      return null;
    staff.set(s.id, { label: s.label });
  }
  for (const r of v.records) {
    if (
      !exact(r, [
        "id",
        "version",
        "staffId",
        "staffLabel",
        "category",
        "issueDate",
        "expiryDate",
        "responsibleRole",
        "updatedAt",
        "expiryStatus",
        "history",
      ]) ||
      !uuid(r.id) ||
      ids.has(r.id) ||
      !uuid(r.staffId) ||
      !staff.has(r.staffId) ||
      staff.get(r.staffId)!.label !== r.staffLabel ||
      !version(r.version) ||
      typeof r.category !== "string" ||
      !Object.prototype.hasOwnProperty.call(STAFF_CREDENTIAL_CATEGORY_LABELS, r.category) ||
      !metadata(r) ||
      !stamp(r.updatedAt) ||
      r.expiryStatus !== credentialExpiry(r.expiryDate as string, v.asOf) ||
      !Array.isArray(r.history) ||
      r.history.length !== r.version
    )
      return null;
    const pair = r.staffId + "/" + r.category;
    if (categories.has(pair)) return null;
    categories.add(pair);
    ids.add(r.id);
    revisions += r.history.length;
    if (revisions > 10000) return null;
    for (let i = 0; i < r.history.length; i++) {
      const h = r.history[i];
      if (
        !exact(h, [
          "version",
          "action",
          "issueDate",
          "expiryDate",
          "responsibleRole",
          "updatedAt",
          "byLabel",
        ]) ||
        h.version !== i + 1 ||
        h.action !== (i === 0 ? "CREATED" : "UPDATED") ||
        !metadata(h) ||
        !stamp(h.updatedAt) ||
        !label(h.byLabel) ||
        (i > 0 && h.updatedAt < r.history[i - 1].updatedAt)
      )
        return null;
    }
    const last = r.history[r.history.length - 1]!;
    if (["issueDate", "expiryDate", "responsibleRole", "updatedAt"].some((k) => last[k] !== r[k]))
      return null;
  }
  return v as StaffCredentialProjection;
}
