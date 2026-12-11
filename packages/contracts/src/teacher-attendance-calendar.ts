import type { AttendanceSlotRecord, StaffAttendanceView } from "./teacher-attendance.js";

export const attendanceWeekdays = ["一", "二", "三", "四", "五", "六", "日"] as const;

export const attendanceDayLabels = {
  normal: "正常",
  abnormal: "异常",
  pending: "待打卡",
  review: "待复核",
  exempt: "免打",
  unscheduled: "未排班",
} as const;

type AttendanceDayStatus = keyof typeof attendanceDayLabels;
type CalendarDay = {
  date: string;
  status: AttendanceDayStatus;
  slots: readonly AttendanceSlotRecord[];
};

function dayStatus(slots: CalendarDay["slots"]): AttendanceDayStatus {
  if (slots.some(({ status }) => status === "LATE" || status === "EARLY" || status === "MISSING"))
    return "abnormal";
  if (slots.some(({ status }) => status === "REVIEW")) return "review";
  if (slots.some(({ status }) => status === "PENDING")) return "pending";
  if (slots.some(({ status }) => status === "NORMAL")) return "normal";
  return slots.length ? "exempt" : "unscheduled";
}

export function attendanceCalendar(view: Pick<StaffAttendanceView, "month" | "days">) {
  const year = Number(view.month.slice(0, 4));
  const month = Number(view.month.slice(5, 7));
  const firstWeekday = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const slotsByDate = new Map(view.days.map((day) => [day.date, day.slots]));
  const days: CalendarDay[] = Array.from({ length: daysInMonth }, (_, index) => {
    const date = view.month + "-" + String(index + 1).padStart(2, "0");
    const slots = slotsByDate.get(date) ?? [];
    return { date, slots, status: dayStatus(slots) };
  });
  return { firstWeekday, days };
}

export function selectedAttendanceDay(
  days: readonly CalendarDay[],
  today: string,
  selectedDate: string,
  onlyAbnormal: boolean,
) {
  const available = onlyAbnormal ? days.filter((day) => day.status === "abnormal") : days;
  const lastScheduled = available.filter((day) => day.date <= today && day.slots.length);
  return (
    available.find((day) => day.date === selectedDate) ??
    available.find((day) => day.date === today) ??
    lastScheduled[lastScheduled.length - 1] ??
    available[available.length - 1]
  );
}

const workbenchSlotNames = {
  AM_IN: "上午上班", AM_OUT: "上午下班", PM_IN: "下午上班", PM_OUT: "下午下班",
} as const;
const workbenchSlotStatus = {
  NORMAL: "正常", LATE: "迟到", EARLY: "早退", PENDING: "待打卡",
  MISSING: "缺卡", REVIEW: "待核对", EXEMPT: "免打",
} as const;

export function staffAttendanceSummary(view: StaffAttendanceView) {
  const scheduled = (slots: readonly AttendanceSlotRecord[]) => slots.filter(slot => slot.status !== "EXEMPT");
  const today = view.days.find(day => day.date === view.today);
  const rows = scheduled(today?.slots ?? []).map(slot => ({
    id: slot.campus_id + "/" + slot.slot,
    name: workbenchSlotNames[slot.slot],
    target: slot.target,
    result: slot.actual_time ? slot.actual_time + " · " + workbenchSlotStatus[slot.status] : workbenchSlotStatus[slot.status],
  }));
  const next = view.days.find(day => day.date > view.today && scheduled(day.slots).length > 0);
  return { rows, nextDate: next?.date, campus: view.campus_name, month: view.month,
    scheduledDays: view.summary.scheduled_days, punchedDays: view.summary.punched_days };
}

export function teacherScheduleLabel(working: boolean, historical: boolean, eligible: boolean, workday: boolean) {
  if (working) return "上班";
  return historical || !eligible || workday ? "未排班" : "休息";
}
