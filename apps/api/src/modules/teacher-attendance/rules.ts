import {
  ATTENDANCE_SLOTS,
  DEFAULT_ATTENDANCE_RADIUS_M,
  isAttendanceRadius,
  type AttendanceRadius,
  type AttendanceRuleInput,
  type AttendanceSlot,
  type AttendanceSlotDefinition,
  type AttendanceSlotRecord,
} from "@student-care/contracts";

const messages = {
  INVALID_INPUT: "请核对填写内容、日期与时间窗口。",
  UNAUTHENTICATED: "请先登录。",
  FORBIDDEN_SCOPE: "当前账号无权进行此操作。",
  NOT_SCHEDULED: "当前校区或时段尚无有效排班。",
  OUTSIDE_RADIUS: "当前位置已超出校区打卡范围。",
  LOCATION_ACCURACY: "定位精度不足，请到开阔处重试。",
  LOCATION_STALE: "定位已过期，请重新定位。",
  WINDOW_CLOSED: "当前不在该时段的打卡窗口内。",
  ALREADY_PENDING: "该时段已有申请待审核。",
  LEAVE_CONFLICT: "所选时间与待审批或已通过的请假重叠，请核对起止时间。",
  CONFLICT: "记录已变化，请刷新后重试。",
  REVIEW_REQUIRED: "校区归属发生变更，此时段请申请人工核对。",
  TOO_OLD: "已超过 7 天补卡期限。",
  UNAVAILABLE: "考勤资料暂时无法读取，请稍后重试。",
};
export class AttendanceProblem extends Error {
  constructor(
    readonly code: keyof typeof messages,
    readonly status: number,
    readonly distance?: number,
    readonly radius?: AttendanceRadius,
  ) {
    super(code);
  }
  response() {
    return {
      error: {
        code: this.code,
        message:
          this.radius === undefined
            ? messages[this.code]
            : `当前位置已超出校区 ${this.radius} 米打卡范围。`,
        ...(this.distance === undefined ? {} : { distance_m: Math.round(this.distance) }),
        ...(this.radius === undefined ? {} : { radius_m: this.radius }),
      },
    };
  }
}
export function reject(code: keyof typeof messages, status = 400): never {
  throw new AttendanceProblem(code, status);
}
export function businessDate(now: Date): string {
  return new Date(now.getTime() + 28800000).toISOString().slice(0, 10);
}
export function businessTime(now: Date): string {
  return new Date(now.getTime() + 28800000).toISOString().slice(11, 16);
}
export function dateShift(date: string, days: number): string {
  return new Date(Date.parse(date + "T00:00:00Z") + days * 86400000).toISOString().slice(0, 10);
}
export function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const timestamp = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().startsWith(value);
}
export function validTime(value: unknown): value is string {
  return typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}
export function validSlot(value: unknown): value is AttendanceSlot {
  return ATTENDANCE_SLOTS.some((slot) => slot === value);
}
export function validUuid(value: unknown): value is string {
  return typeof value === "string" && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value);
}
export function validText(value: unknown, max: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= max;
}
export function record(value: unknown, keys: string[]): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    Object.keys(value).every((key) => keys.includes(key))
  );
}
function finite(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}
export function validPoint(p: { latitude?: unknown; longitude?: unknown }): boolean {
  return finite(p.latitude, -90, 90) && finite(p.longitude, -180, 180);
}
export function validAccuracy(n: unknown): boolean {
  return finite(n, 0, 50) && n > 0;
}
export function ruleInput(value: unknown): AttendanceRuleInput {
  const optional =
    typeof value === "object" && value !== null
      ? ["enabled", "radius_m"].filter((key) => key in value)
      : [];
  if (
    !record(value, [
      "effective_date",
      "point_name",
      "latitude",
      "longitude",
      "accuracy",
      "weekdays",
      "slots",
      ...optional,
    ]) ||
    ("enabled" in value && typeof value.enabled !== "boolean") ||
    ("radius_m" in value && !isAttendanceRadius(value.radius_m)) ||
    !validDate(value.effective_date) ||
    !validText(value.point_name, 80) ||
    !validPoint(value) ||
    !validAccuracy(value.accuracy) ||
    !Array.isArray(value.weekdays) ||
    value.weekdays.length < 1 ||
    value.weekdays.length > 7 ||
    !value.weekdays.every((n) => Number.isInteger(n) && n >= 1 && n <= 7) ||
    new Set(value.weekdays).size !== value.weekdays.length ||
    !Array.isArray(value.slots) ||
    value.slots.length !== 4
  )
    reject("INVALID_INPUT");
  const rows = value.slots as unknown[];
  let lastEnd = "";
  for (const code of ATTENDANCE_SLOTS) {
    const row = rows.find(
      (x) => typeof x === "object" && x !== null && "slot" in x && x.slot === code,
    );
    if (
      !record(row, ["slot", "enabled", "target", "open", "close", "grace"]) ||
      typeof row.enabled !== "boolean" ||
      !validTime(row.open) ||
      !validTime(row.target) ||
      !validTime(row.close) ||
      !Number.isInteger(row.grace) ||
      !finite(row.grace, 0, 180) ||
      row.open > row.target ||
      row.target > row.close
    )
      reject("INVALID_INPUT");
    if (row.enabled) {
      if (row.open <= lastEnd) reject("INVALID_INPUT");
      lastEnd = row.close;
    }
  }
  if (!lastEnd) reject("INVALID_INPUT");
  return value as unknown as AttendanceRuleInput;
}
export function validateOverride(rule: AttendanceRuleInput, slots: AttendanceSlot[]): void {
  let end = "";
  for (const code of ATTENDANCE_SLOTS) {
    if (!slots.includes(code)) continue;
    const definition = rule.slots.find((s) => s.slot === code);
    if (!definition || definition.open <= end) reject("INVALID_INPUT");
    end = definition.close;
  }
}
export function checkLocation(
  point: { latitude: number; longitude: number; accuracy: number; located_at: string },
  center: Pick<AttendanceRuleInput, "latitude" | "longitude" | "radius_m">,
  now: Date,
): number {
  if (!validPoint(point) || !validPoint(center)) reject("INVALID_INPUT");
  if (!validAccuracy(point.accuracy)) reject("LOCATION_ACCURACY");
  const measured = Date.parse(point.located_at),
    age = now.getTime() - measured;
  if (!Number.isFinite(measured) || age > 60000 || age < -5000) reject("LOCATION_STALE");
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const angle =
    Math.sin(radians(point.latitude - center.latitude) / 2) ** 2 +
    Math.cos(radians(center.latitude)) *
      Math.cos(radians(point.latitude)) *
      Math.sin(radians(point.longitude - center.longitude) / 2) ** 2;
  const distance = 2 * 6371008.8 * Math.asin(Math.sqrt(Math.min(1, angle)));
  const radius = center.radius_m === undefined ? DEFAULT_ATTENDANCE_RADIUS_M : center.radius_m;
  if (!isAttendanceRadius(radius)) reject("UNAVAILABLE", 503);
  if (distance > radius + 1e-9) throw new AttendanceProblem("OUTSIDE_RADIUS", 422, distance, radius);
  return distance;
}
export function intervalContains(d: AttendanceSlotDefinition, time: string): boolean {
  return d.enabled && time >= d.open && time <= d.close;
}
function minutes(time: string): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
}
export function statusAt(
  d: AttendanceSlotDefinition,
  actual: string,
): AttendanceSlotRecord["status"] {
  const delta = minutes(actual) - minutes(d.target);
  if (d.slot.endsWith("_IN") && delta > d.grace) return "LATE";
  if (d.slot.endsWith("_OUT") && delta < -d.grace) return "EARLY";
  return "NORMAL";
}
export { summarizeAttendanceDays as summarize } from "@student-care/contracts";
