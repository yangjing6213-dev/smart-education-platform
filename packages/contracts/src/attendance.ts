export const ATTENDANCE_STATUSES = ["NOT_ARRIVED", "ARRIVED", "DEPARTED"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const ATTENDANCE_CORRECTION_STATUSES = ["PENDING", "APPROVED", "RETURNED"] as const;
export type AttendanceCorrectionStatus = (typeof ATTENDANCE_CORRECTION_STATUSES)[number];

export const ATTENDANCE_CORRECTION_REASONS = [
  "TIME_ENTRY_ERROR",
  "EVENT_ENTRY_ERROR",
  "LATE_ENTRY",
] as const;
export type AttendanceCorrectionReason = (typeof ATTENDANCE_CORRECTION_REASONS)[number];

export const ATTENDANCE_REVISION_ACTIONS = [
  "MIGRATED",
  "CREATED",
  "ARRIVED",
  "DEPARTED",
  "CORRECTION_REQUESTED",
  "CORRECTION_APPROVED",
  "CORRECTION_RETURNED",
  "ARRIVAL_WITHDRAWN",
] as const;
export type AttendanceRevisionAction = (typeof ATTENDANCE_REVISION_ACTIONS)[number];

export const ATTENDANCE_ACTIONS = [
  "create",
  "arrive",
  "depart",
  "correct",
  "approve",
  "return",
] as const;
export type AttendanceAction = (typeof ATTENDANCE_ACTIONS)[number];

export interface AttendanceValues {
  readonly status: AttendanceStatus;
  readonly arrival_time: string | null;
  readonly departure_time: string | null;
}

export interface AttendanceCreateInput {
  readonly student_id: string;
  readonly service_date: string;
}

export interface AttendanceTransitionInput {
  readonly version: number;
  readonly time: string;
}

export interface AttendanceCorrectionInput {
  readonly version: number;
  readonly reason: AttendanceCorrectionReason;
  readonly proposed: AttendanceValues;
}

export interface AttendanceReviewInput {
  readonly version: number;
  readonly action: "approve" | "return";
}

export interface AttendanceStaffStudentProjection {
  readonly id: string;
  readonly student_display_ref: string;
  readonly class_ref: string;
}

export interface AttendanceStaffProjection extends AttendanceValues {
  readonly id: string;
  readonly student_id: string;
  readonly student_display_ref: string;
  readonly class_ref: string;
  readonly service_date: string;
  readonly corrected: boolean;
  readonly version: number;
  readonly leave_overlap?: boolean;
  readonly correction_status: AttendanceCorrectionStatus | null;
  readonly actions: readonly AttendanceAction[];
}

export interface AttendanceParentProjection {
  readonly id: string;
  readonly service_date: string;
  readonly status: AttendanceStatus;
  readonly arrival_time: string | null;
  readonly departure_time: string | null;
  readonly corrected: boolean;
  readonly confirmed_leave: boolean;
}

export function parseAttendanceStaffList(
  value: unknown,
  serviceDate?: string,
): readonly AttendanceStaffProjection[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set<string>();
  const time = (v: unknown) =>
    v === null || (typeof v === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v));
  for (const row of value) {
    if (
      typeof row !== "object" ||
      row === null ||
      !["id", "student_id", "student_display_ref", "class_ref", "service_date"].every(
        (key) => typeof row[key] === "string" && row[key].length > 0,
      ) ||
      (serviceDate !== undefined && row.service_date !== serviceDate) ||
      !ATTENDANCE_STATUSES.includes(row.status) ||
      !time(row.arrival_time) ||
      !time(row.departure_time) ||
      !Number.isSafeInteger(row.version) ||
      row.version < 1 ||
      typeof row.corrected !== "boolean" ||
      (row.leave_overlap !== undefined && typeof row.leave_overlap !== "boolean") ||
      (row.correction_status !== null &&
        !ATTENDANCE_CORRECTION_STATUSES.includes(row.correction_status)) ||
      !Array.isArray(row.actions) ||
      !row.actions.every((action: AttendanceAction) => ATTENDANCE_ACTIONS.includes(action))
    )
      return undefined;
    const key = row.student_id + ":" + row.service_date;
    if (seen.has(key)) return undefined;
    seen.add(key);
  }
  return value as readonly AttendanceStaffProjection[];
}
