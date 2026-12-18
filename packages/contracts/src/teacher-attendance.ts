/** Campus staff timekeeping, independent from student attendance. */
export const ATTENDANCE_SLOTS = ["AM_IN", "AM_OUT", "PM_IN", "PM_OUT"] as const;
export type AttendanceSlot = (typeof ATTENDANCE_SLOTS)[number];
export const ATTENDANCE_RADII_M = [50, 100, 200] as const;
export type AttendanceRadius = (typeof ATTENDANCE_RADII_M)[number];
export const DEFAULT_ATTENDANCE_RADIUS_M: AttendanceRadius = 200;

export function isAttendanceRadius(value: unknown): value is AttendanceRadius {
  return ATTENDANCE_RADII_M.some((radius) => radius === value);
}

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
  radius_m?: AttendanceRadius;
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
/** Minute-precise local timestamps in the Beijing business calendar. */
export interface TeacherLeave {
  id: string;
  teacher_name: string;
  start_at: string;
  end_at: string;
  reason: string;
  status: "PENDING" | "APPROVED" | "RETURNED";
  review_reason: string | null;
  can_review: boolean;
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
  radius_m: AttendanceRadius;
  enrolled_from: string | null;
}
export type TeacherCalendarMode = "WORK" | "REST" | "DEFAULT";
export interface TeacherCalendarDayChange {
  date: string;
  mode: TeacherCalendarMode;
  revision: string | null;
}
export interface AttendanceExceptionView extends AttendanceExceptionInput {
  revision?: string | undefined;
  schedule_override?: TeacherCalendarMode | undefined;
}
export interface AdminAttendanceView extends AttendanceView {
  teachers: { id: string; name: string; start_date: string | null }[];
  rules: (AttendanceRuleInput & { id: string })[];
  exceptions: AttendanceExceptionView[];
  campus_reports: { campus_id: string; campus_name: string; summary: AttendanceSummary }[];
}
export function summarizeAttendanceDays(days: AttendanceDay[], today: string): AttendanceSummary {
  const s: AttendanceSummary = {
    scheduled_days: 0,
    due_days: 0,
    punched_days: 0,
    onsite_days: 0,
    complete_days: 0,
    abnormal_days: 0,
    late_count: 0,
    early_count: 0,
    missing_count: 0,
    manual_count: 0,
  };
  const grouped = new Map<string, AttendanceSlotRecord[]>();
  for (const day of days) {
    const key = day.date + "/" + day.teacher_id;
    const group = grouped.get(key) ?? [];
    group.push(...day.slots.filter((r) => r.status !== "EXEMPT"));
    grouped.set(key, group);
  }
  for (const [key, rows] of grouped) {
    if (!rows.length) continue;
    s.scheduled_days++;
    if (key.slice(0, 10) <= today) s.due_days++;
    if (rows.some((x) => x.source !== null)) s.punched_days++;
    if (rows.some((x) => !!x.onsite_source || x.source === "WEB" || x.source === "MINI"))
      s.onsite_days++;
    if (rows.every((x) => x.source !== null)) s.complete_days++;
    if (rows.some((x) => ["LATE", "EARLY", "MISSING"].includes(x.status))) s.abnormal_days++;
    for (const row of rows) {
      if (row.status === "LATE") s.late_count++;
      if (row.status === "EARLY") s.early_count++;
      if (row.status === "MISSING") s.missing_count++;
      if (row.source === "MANUAL") s.manual_count++;
    }
  }
  return s;
}

export function parseAttendanceMapMarker(link: string): { latitude: number; longitude: number } | undefined {
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    return;
  }
  if (url.protocol !== "https:" || url.hostname !== "www.openstreetmap.org" || url.port || url.username || url.password) return;
  const latitudes = url.searchParams.getAll("mlat");
  const longitudes = url.searchParams.getAll("mlon");
  if (latitudes.length !== 1 || longitudes.length !== 1) return;
  const decimal = /^-?\d+(?:\.\d+)?$/u;
  if (!decimal.test(latitudes[0]!) || !decimal.test(longitudes[0]!)) return;
  const latitude = Number(latitudes[0]);
  const longitude = Number(longitudes[0]);
  if (Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180) return { latitude, longitude };
}
