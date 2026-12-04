/** Campus staff timekeeping, independent from student attendance. */
export const ATTENDANCE_SLOTS = ["AM_IN", "AM_OUT", "PM_IN", "PM_OUT"] as const;
export type AttendanceSlot = (typeof ATTENDANCE_SLOTS)[number];
export interface AttendanceSlotDefinition {
  slot: AttendanceSlot;
  enabled: boolean;
  target: string;
  open: string;
  close: string;
  grace: number;
}
export interface AttendanceRuleInput {
  enabled?: boolean;
  effective_date: string;
  point_name: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  weekdays: number[];
  slots: AttendanceSlotDefinition[];
}
export interface AttendanceExceptionInput {
  date: string;
  teacher_id: string | null;
  slots: AttendanceSlot[];
  reason: string;
}
export interface TeacherPunchInput {
  date: string;
  slot: AttendanceSlot;
  latitude: number;
  longitude: number;
  accuracy: number;
  located_at: string;
  source: "MINI" | "WEB";
}
export interface TeacherCorrectionInput {
  date: string;
  slot: AttendanceSlot;
  actual_time: string;
  reason: string;
}
export interface AttendanceCorrection extends TeacherCorrectionInput {
  id: string;
  campus_id: string;
  teacher_id: string;
  teacher_name: string;
  status: "PENDING" | "APPROVED" | "RETURNED";
  review_reason: string | null;
  can_review: boolean;
}
export interface AttendanceSlotRecord {
  slot: AttendanceSlot;
  campus_id: string;
  campus_name: string;
  target: string;
  open: string;
  close: string;
  status: "PENDING" | "NORMAL" | "LATE" | "EARLY" | "MISSING" | "REVIEW" | "EXEMPT";
  onsite_time?: string | null;
  onsite_source?: "WEB" | "MINI" | null;
  actual_time: string | null;
  source: "WEB" | "MINI" | "MANUAL" | null;
  can_correct: boolean;
}
export interface AttendanceDay {
  date: string;
  teacher_id: string;
  teacher_name: string;
  slots: AttendanceSlotRecord[];
}
export interface AttendanceSummary {
  scheduled_days: number;
  due_days: number;
  punched_days: number;
  onsite_days: number;
  complete_days: number;
  abnormal_days: number;
  late_count: number;
  early_count: number;
  missing_count: number;
  manual_count: number;
}
export interface AttendanceView {
  today: string;
  month: string;
  campus_id: string;
  campus_name: string;
  summary: AttendanceSummary;
  days: AttendanceDay[];
  corrections: AttendanceCorrection[];
}
export interface StaffAttendanceView extends AttendanceView {
  current_slot: AttendanceSlot | null;
  enrolled_from: string | null;
}
export interface AdminAttendanceView extends AttendanceView {
  teachers: { id: string; name: string; start_date: string | null }[];
  rules: (AttendanceRuleInput & { id: string })[];
  exceptions: AttendanceExceptionInput[];
  campus_reports: { campus_id: string; campus_name: string; summary: AttendanceSummary }[];
}
