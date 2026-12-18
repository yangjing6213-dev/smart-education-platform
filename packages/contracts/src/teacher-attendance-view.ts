import {
  DEFAULT_ATTENDANCE_RADIUS_M,
  isAttendanceRadius,
  type AdminAttendanceView,
  type AttendanceRadius,
  type StaffAttendanceView,
  type TeacherLeave,
  type AttendanceSlot,
} from "./teacher-attendance.ts";
const slots = ["AM_IN", "AM_OUT", "PM_IN", "PM_OUT"] as const satisfies readonly AttendanceSlot[];

type Reader<T> = (value: unknown) => T;
function invalid(): never {
  throw new Error("Invalid attendance response");
}
const text: Reader<string> = (x) => (typeof x === "string" ? x : invalid());
const bool: Reader<boolean> = (x) => (typeof x === "boolean" ? x : invalid());
const number: Reader<number> = (x) => (typeof x === "number" && Number.isFinite(x) ? x : invalid());
const radius: Reader<AttendanceRadius> = (x) => {
  if (x === undefined) return DEFAULT_ATTENDANCE_RADIUS_M;
  return isAttendanceRadius(x) ? x : invalid();
};
const optionalValue =
  <T>(read: Reader<T>): Reader<T | null> =>
  (v) =>
    v === null ? null : read(v);
const list =
  <T>(read: Reader<T>): Reader<T[]> =>
  (v) =>
    Array.isArray(v) ? v.map((item) => read(item)) : invalid();
const enumeration =
  <T extends string>(values: readonly T[]): Reader<T> =>
  (v) =>
    values.find((x) => x === v) ?? invalid();
type Fields = Record<string, Reader<unknown>>;
// Rebuild records from their declared fields. Staff responses never inherit extra administrative data.
function object<F extends Fields>(fields: F): Reader<{ [K in keyof F]: ReturnType<F[K]> }> {
  return (value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return invalid();
    const record = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(fields).map(([key, read]) => [key, read(record[key])]),
    ) as { [K in keyof F]: ReturnType<F[K]> };
  };
}
const slot = enumeration(slots),
  nullableText = optionalValue(text);
const summary = object({
  scheduled_days: number,
  due_days: number,
  punched_days: number,
  onsite_days: number,
  complete_days: number,
  abnormal_days: number,
  late_count: number,
  early_count: number,
  missing_count: number,
  manual_count: number,
});
const slotRecord = object({
  slot,
  campus_id: text,
  campus_name: text,
  target: text,
  open: text,
  close: text,
  status: enumeration([
    "PENDING",
    "NORMAL",
    "LATE",
    "EARLY",
    "MISSING",
    "REVIEW",
    "EXEMPT",
  ] as const),
  actual_time: nullableText,
  source: optionalValue(enumeration(["MINI", "WEB", "MANUAL"] as const)),
  onsite_time: (v) => (v === undefined ? null : nullableText(v)),
  onsite_source: (v) =>
    v === undefined ? null : optionalValue(enumeration(["WEB", "MINI"] as const))(v),
  can_correct: bool,
});
export const readTeacherLeaves: Reader<{ leaves: TeacherLeave[] }> = object({
  leaves: list(object({
    id: text,
    teacher_name: text,
    start_at: text,
    end_at: text,
    reason: text,
    status: enumeration(["PENDING", "APPROVED", "RETURNED"] as const),
    review_reason: nullableText,
    can_review: bool,
  })),
});
const correction = object({
  id: text,
  date: text,
  slot,
  campus_id: text,
  teacher_id: text,
  teacher_name: text,
  actual_time: text,
  reason: text,
  status: enumeration(["PENDING", "APPROVED", "RETURNED"] as const),
  review_reason: nullableText,
  can_review: bool,
});
const common = {
  today: text,
  month: text,
  campus_id: text,
  campus_name: text,
  summary,
  days: list(object({ date: text, teacher_id: text, teacher_name: text, slots: list(slotRecord) })),
  corrections: list(correction),
};
export const readStaffAttendance: Reader<StaffAttendanceView> = object({
  ...common,
  current_slot: optionalValue(slot),
  radius_m: radius,
  enrolled_from: nullableText,
});
export const readAdminAttendance: Reader<AdminAttendanceView> = object({
  ...common,
  teachers: list(object({ id: text, name: text, start_date: nullableText })),
  rules: list(
    object({
      id: text,
      enabled: (v) => (v === undefined ? true : bool(v)),
      radius_m: radius,
      effective_date: text,
      point_name: text,
      latitude: number,
      longitude: number,
      accuracy: number,
      weekdays: list(number),
      slots: list(
        object({ slot, enabled: bool, target: text, open: text, close: text, grace: number }),
      ),
    }),
  ),
  exceptions: list(
    object({
      date: text, teacher_id: nullableText, slots: list(slot), reason: text,
      revision: v => v == null ? undefined : text(v),
      schedule_override: v => v === "WORK" || v === "REST" || v === "DEFAULT" ? v : undefined,
    }),
  ),
  campus_reports: list(object({ campus_id: text, campus_name: text, summary })),
});
