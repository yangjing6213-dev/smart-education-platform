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
