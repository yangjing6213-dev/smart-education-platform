export const FEE_COLLECTION_LIMIT = 200;
export const FEE_QR_IMAGE_BYTES = 64 * 1024;
export const FEE_ISSUE_BODY_BYTES = 100 * 1024;
export const FEE_COLLECTION_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

type FeeCode = { mime: "image/png" | "image/jpeg"; base64: string };
export type ParentFeeCollection = { id: string; version: number; has_qr: boolean; confirmed: boolean };
type FeeClass = { ref: string; label: string; count: number };
type FeeConfirmation = { id: string; confirmed_at: string };

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const uuid = (value: unknown): value is string => typeof value === "string" && FEE_COLLECTION_UUID.test(value);
const positive = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value > 0;

export function parseFeeCode(value: unknown): FeeCode | null {
  if (!record(value) || Object.keys(value).length !== 2 || (value.mime !== "image/png" && value.mime !== "image/jpeg") ||
    typeof value.base64 !== "string" || value.base64.length < 24 || value.base64.length > 4 * Math.ceil(FEE_QR_IMAGE_BYTES / 3) ||
    value.base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/u.test(value.base64)) return null;
  return { mime: value.mime, base64: value.base64 };
}

export function parseParentFeeCollections(value: unknown): ParentFeeCollection[] | null {
  if (!Array.isArray(value) || value.length > FEE_COLLECTION_LIMIT) return null;
  const rows: ParentFeeCollection[] = [];
  for (const row of value) {
    if (!record(row) || !uuid(row.id) || !positive(row.version) ||
      typeof row.has_qr !== "boolean" || typeof row.confirmed !== "boolean") return null;
    rows.push({ id: row.id, version: row.version, has_qr: row.has_qr, confirmed: row.confirmed });
  }
  return rows;
}

export function parseAdminFeeCollections(value: unknown): { classes: FeeClass[]; confirmations: FeeConfirmation[] } | null {
  if (!record(value) || !Array.isArray(value.classes) || value.classes.length > FEE_COLLECTION_LIMIT ||
    !Array.isArray(value.confirmations) || value.confirmations.length > FEE_COLLECTION_LIMIT) return null;
  const classes: FeeClass[] = [], confirmations: FeeConfirmation[] = [];
  for (const row of value.classes) {
    if (!record(row) || typeof row.ref !== "string" || row.ref.length < 1 || row.ref.length > 80 ||
      typeof row.label !== "string" || row.label.length < 1 || row.label.length > 80 || !positive(row.count)) return null;
    classes.push({ ref: row.ref, label: row.label, count: row.count });
  }
  for (const row of value.confirmations) {
    if (!record(row) || !uuid(row.id) || typeof row.confirmed_at !== "string" || !Number.isFinite(Date.parse(row.confirmed_at))) return null;
    confirmations.push({ id: row.id, confirmed_at: row.confirmed_at });
  }
  return { classes, confirmations };
}
