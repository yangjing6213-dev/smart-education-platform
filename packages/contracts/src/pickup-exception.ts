export const PICKUP_EXCEPTION_CATEGORIES = [
  "NO_AUTHORIZATION",
  "INFORMATION_MISMATCH",
  "INVALID_CREDENTIAL",
  "OVERDUE",
] as const;
export const PICKUP_EXCEPTION_OUTCOMES = [
  "CONTACT_GUARDIAN",
  "INFORMATION_RECHECKED",
  "ARRANGEMENT_CONFIRMED",
] as const;
export type PickupExceptionCategoryValue = (typeof PICKUP_EXCEPTION_CATEGORIES)[number];
export type PickupExceptionOutcomeValue = (typeof PICKUP_EXCEPTION_OUTCOMES)[number];
export type PickupExceptionInput = {
  studentId: string;
  date: string;
  category: PickupExceptionCategoryValue;
};
export type PickupExceptionDecision = {
  version: number;
  action: "FOLLOW" | "RESOLVE";
  outcome: PickupExceptionOutcomeValue;
};
export type PickupExceptionView = {
  id: string;
  studentId: string;
  studentLabel: string;
  classRef: string;
  date: string;
  category: PickupExceptionCategoryValue;
  status: "OPEN" | "FOLLOWING" | "RESOLVED";
  version: number;
  outcome: PickupExceptionOutcomeValue | null;
  createdAt: string;
  reviewedAt: string | null;
};
export type PickupExceptionProjection = {
  records: PickupExceptionView[];
  candidates: { id: string; label: string; classRef: string }[];
  canReport: boolean;
  canReview: boolean;
};
const uuid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(value);
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const exact = (value: Record<string, unknown>, keys: string[]) =>
  Object.keys(value).length === keys.length &&
  keys.every((key) => Object.prototype.hasOwnProperty.call(value, key));
const positive = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) > 0;
const label = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.trim().length > 0 && value.length <= max;
const category = (value: unknown): value is PickupExceptionCategoryValue =>
  PICKUP_EXCEPTION_CATEGORIES.some((item) => item === value);
const outcome = (value: unknown): value is PickupExceptionOutcomeValue =>
  PICKUP_EXCEPTION_OUTCOMES.some((item) => item === value);
function date(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const parsed = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
const timestamp = (value: unknown): value is string =>
  typeof value === "string" &&
  Number.isFinite(new Date(value).getTime()) &&
  new Date(value).toISOString() === value;
export function parsePickupExceptionInput(value: unknown): PickupExceptionInput | undefined {
  if (
    !record(value) ||
    !exact(value, ["studentId", "date", "category"]) ||
    !uuid(value.studentId) ||
    !date(value.date) ||
    !category(value.category)
  )
    return;
  return { studentId: value.studentId, date: value.date, category: value.category };
}
export function parsePickupExceptionDecision(value: unknown): PickupExceptionDecision | undefined {
  if (!record(value) || !positive(value.version)) return;
  if (
    (value.action === "FOLLOW" || value.action === "RESOLVE") &&
    exact(value, ["version", "action", "outcome"]) &&
    outcome(value.outcome)
  )
    return { version: value.version, action: value.action, outcome: value.outcome };
  return;
}
export function parsePickupExceptionProjection(
  value: unknown,
): PickupExceptionProjection | undefined {
  if (
    !record(value) ||
    !exact(value, ["records", "candidates", "canReport", "canReview"]) ||
    !Array.isArray(value.records) ||
    !Array.isArray(value.candidates) ||
    typeof value.canReport !== "boolean" ||
    typeof value.canReview !== "boolean"
  )
    return;
  const records: PickupExceptionView[] = [],
    candidates: PickupExceptionProjection["candidates"] = [];
  const ids = new Set<string>(),
    studentIds = new Set<string>();
  for (const row of value.records) {
    if (
      !record(row) ||
      !exact(row, [
        "id",
        "studentId",
        "studentLabel",
        "classRef",
        "date",
        "category",
        "status",
        "version",
        "outcome",
        "createdAt",
        "reviewedAt",
      ]) ||
      !uuid(row.id) ||
      ids.has(row.id) ||
      !uuid(row.studentId) ||
      !label(row.studentLabel, 160) ||
      !label(row.classRef, 80) ||
      !date(row.date) ||
      !category(row.category) ||
      !positive(row.version) ||
      !timestamp(row.createdAt)
    )
      return;
    if (row.status !== "OPEN" && row.status !== "FOLLOWING" && row.status !== "RESOLVED") return;
    if (
      row.status === "OPEN"
        ? row.outcome !== null || row.reviewedAt !== null
        : !outcome(row.outcome) || !timestamp(row.reviewedAt)
    )
      return;
    ids.add(row.id);
    records.push(row as PickupExceptionView);
  }
  for (const row of value.candidates) {
    if (
      !record(row) ||
      !exact(row, ["id", "label", "classRef"]) ||
      !uuid(row.id) ||
      studentIds.has(row.id) ||
      !label(row.label, 160) ||
      !label(row.classRef, 80)
    )
      return;
    studentIds.add(row.id);
    candidates.push({ id: row.id, label: row.label, classRef: row.classRef });
  }
  return { records, candidates, canReport: value.canReport, canReview: value.canReview };
}
