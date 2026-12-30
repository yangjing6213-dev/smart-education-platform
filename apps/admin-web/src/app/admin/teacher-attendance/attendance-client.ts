import type { AdminAttendanceView } from "../../../../../../packages/contracts/src/teacher-attendance";

export type AttendanceDay = AdminAttendanceView["days"][number];
export type AttendanceSlotRow = AttendanceDay["slots"][number];
export type Slot = AttendanceSlotRow["slot"];
export type Rule = AdminAttendanceView["rules"][number];
export type RuleSlot = Rule["slots"][number];

export const slotNames: Record<Slot, string> = {
  AM_IN: "上午上班",
  AM_OUT: "上午下班",
  PM_IN: "下午上班",
  PM_OUT: "下午下班",
};
export const order: Slot[] = ["AM_IN", "AM_OUT", "PM_IN", "PM_OUT"];
export const stateNames: Record<AttendanceSlotRow["status"], string> = {
  PENDING: "待打",
  NORMAL: "正常",
  LATE: "迟到",
  EARLY: "早退",
  MISSING: "缺卡",
  REVIEW: "待核对",
  EXEMPT: "免打",
};
export const sourceNames = { WEB: "网站", MINI: "小程序", MANUAL: "人工补卡" };
export const weekNames = ["", "周一", "周二", "周三", "周四", "周五", "周六", "周日"];

export const defaultSlots: RuleSlot[] = [
  { slot: "AM_IN", target: "08:30", open: "07:30", close: "10:00", grace: 0, enabled: true },
  { slot: "AM_OUT", target: "12:00", open: "11:15", close: "12:45", grace: 0, enabled: true },
  { slot: "PM_IN", target: "14:00", open: "13:00", close: "15:30", grace: 0, enabled: true },
  { slot: "PM_OUT", target: "18:00", open: "17:00", close: "20:00", grace: 0, enabled: true },
];
export const addDays = (date: string, days: number) =>
  new Date(Date.parse(date + "T00:00:00Z") + days * 86400000).toISOString().slice(0, 10);

export function beijingMonth(now = new Date()) {
  return new Date(now.getTime() + 8 * 3600000).toISOString().slice(0, 7);
}

export function firstWorkday(date: string, weekdays: readonly number[]) {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(date) || !Number.isFinite(Date.parse(date)) || addDays(date, 0) !== date) return "";
  for (let offset = 0; offset < 7; offset++) {
    const day = addDays(date, offset);
    if (weekdays.includes(new Date(day + "T00:00:00Z").getUTCDay() || 7)) return day;
  }
  return "";
}

export function ruleIssue(slots: readonly RuleSlot[], weekdays: readonly number[]) {
  if (weekdays.length === 0) return "请至少选择一个工作日。";
  const enabled = slots.filter((slot) => slot.enabled);
  if (!enabled.length) return "请至少启用一个打卡时段。";
  let last = "";
  for (const slot of enabled) {
    if (
      ![slot.open, slot.close, slot.target].every((v) => /^(?:[01]\d|2[0-3]):[0-5]\d$/u.test(v)) ||
      slot.open > slot.target ||
      slot.target > slot.close
    ) {
      return slotNames[slot.slot] + "的应打时间须在可打窗口内。";
    }
    if (last && last >= slot.open) return "请按上午到下午的顺序设置，各时段的可打窗口不能重叠。";
    if (!Number.isInteger(slot.grace) || slot.grace < 0 || slot.grace > 180)
      return "宽限时间应为 0 至 180 分钟。";
    last = slot.close;
  }
  return "";
}

export async function attendanceRequest(path: string, body?: object, signal?: AbortSignal) {
  const response = await fetch("/api/admin/teacher-attendance" + path, {
    method: body ? "POST" : "GET",
    credentials: "same-origin",
    cache: "no-store",
    signal: signal ?? null,
    ...(body
      ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }
      : {}),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok || !payload || typeof payload !== "object" || !("data" in payload)) {
    const error =
      payload && typeof payload === "object" && "error" in payload ? payload.error : null;
    if (
      error &&
      typeof error === "object" &&
      "message" in error &&
      typeof error.message === "string"
    )
      throw Object.assign(new Error(error.message), { status: response.status });
    throw new Error("考勤服务暂时不可用，请刷新后重试。");
  }
  return payload.data;
}

export async function loadAttendance(
  month: string,
  all: boolean,
  signal: AbortSignal,
): Promise<AdminAttendanceView> {
  const query = new URLSearchParams({ month });
  if (all) query.set("scope", "all");
  const result = await attendanceRequest("?" + query, undefined, signal);
  if (
    !result ||
    typeof result !== "object" ||
    !("month" in result) ||
    result.month !== month ||
    !("days" in result) ||
    !Array.isArray(result.days) ||
    !("campus_reports" in result) ||
    !Array.isArray(result.campus_reports)
  )
    throw new Error("未能读取当前月份的考勤记录，请刷新。");
  // The same-origin proxy validates the complete shared contract before returning this document.
  return result as AdminAttendanceView;
}

export function assertSaved(result: unknown) {
  if (!result || typeof result !== "object" || !("saved" in result) || result.saved !== true)
    throw new Error("未能确认保存结果，请刷新检查后再操作。");
}
