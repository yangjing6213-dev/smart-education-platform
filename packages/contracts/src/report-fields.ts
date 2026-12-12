import type { StaffDailyValues } from "./staff-daily.js";
import type { MonthlyFeedbackSupplements } from "./monthly-feedback.js";

export function validReportNote(value: unknown, required = false): boolean {
  if (value === undefined) return !required;
  if (typeof value !== "string" || value.length > 500 || (required && !value.trim())) return false;
  return !/(?![\n\r\t])\p{Cc}|(?:https?:\/\/|www\.|javascript:|data:)|(?:\d[ -]?){11}/iu.test(
    value,
  );
}

export const DAILY_REPORT_OPTIONS = {
  arrival: [
    ["ARRIVED_AS_PLANNED", "按计划到校"],
    ["LATE", "迟到"],
    ["ABSENT", "未到"],
    ["CUSTOM", "自定义（见补充说明）"],
  ],
  homework: [
    ["COMPLETED", "已完成批改"],
    ["IN_PROGRESS", "正在完成"],
    ["NEEDS_SUPPORT", "需要协助"],
    ["CUSTOM", "自定义（见补充说明）"],
  ],
  activity: [
    ["PARTICIPATED", "参与活动"],
    ["OBSERVED", "观察活动"],
    ["NOT_RECORDED", "未记录"],
    ["NONE", "无"],
    ["CUSTOM", "自定义（见补充说明）"],
  ],
  classroom: [
    ["ROUTINE", "日常状态"],
    ["NEEDS_ATTENTION", "需要老师留意"],
    ["NEEDS_FOLLOW_UP", "需要后续跟进"],
    ["CUSTOM", "自定义（见补充说明）"],
  ],
  followUp: [
    ["NONE", "无需跟进"],
    ["OBSERVE_TOMORROW", "明日继续观察"],
    ["OWNER_ATTENTION", "交负责人关注"],
    ["SEE_NOTE", "查看补充说明"],
    ["CUSTOM", "自定义（见补充说明）"],
  ],
} as const;
const daily = Object.fromEntries(
  Object.entries(DAILY_REPORT_OPTIONS).map(([field, choices]) => [
    field,
    choices.map(([code]) => code),
  ]),
);
const options = ["KEEP_WATCHING", "PROGRESSING", "FOLLOW_UP", "EXCELLENT", "CUSTOM"] as const;
const monthly = {
  learningParticipation: options,
  dailyHabits: options,
  activityParticipation: options,
  familySchoolCollaboration: options,
} as const;

// Requests reject unknown keys. Read projections copy only approved fields.
function reportFields(
  value: unknown,
  fields: Readonly<Record<string, readonly string[]>>,
  projection: boolean,
) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const input = value as Record<string, unknown>;
  if (
    !projection &&
    Object.keys(input).some((key) => key !== "reportNote" && !Object.hasOwn(fields, key))
  )
    return;
  const result: Record<string, string> = {};
  let required = false;
  for (const [key, choices] of Object.entries(fields)) {
    const choice = input[key];
    if (typeof choice !== "string" || !choices.includes(choice)) return;
    result[key] = choice;
    required ||= choice === "CUSTOM" || choice === "SEE_NOTE";
  }
  if (!validReportNote(input.reportNote, required)) return;
  if (typeof input.reportNote === "string" && input.reportNote.trim())
    result.reportNote = input.reportNote.trim();
  return result;
}

export function parseDailyReportFields(value: unknown): StaffDailyValues | undefined {
  return reportFields(value, daily, false) as unknown as StaffDailyValues | undefined;
}

export function parseMonthlyReportFields(
  value: unknown,
  projection = false,
): MonthlyFeedbackSupplements | undefined {
  return reportFields(value, monthly, projection) as unknown as
    MonthlyFeedbackSupplements | undefined;
}
