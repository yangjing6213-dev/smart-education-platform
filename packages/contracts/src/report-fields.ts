import type { StaffDailyValues } from "./staff-daily.js";
import type { MonthlyFeedbackSupplements } from "./monthly-feedback.js";

export function validReportNote(value: unknown, required = false): boolean {
  if (value === undefined) return !required;
  if (typeof value !== "string" || value.length > 500 || (required && !value.trim())) return false;
  return !/(?![\n\r\t])\p{Cc}|(?:https?:\/\/|www\.|javascript:|data:)|(?:\d[ -]?){11}/iu.test(value);
}

const daily = {
  arrival: ["ARRIVED_AS_PLANNED", "LATE", "ABSENT", "CUSTOM"],
  homework: ["COMPLETED", "IN_PROGRESS", "NEEDS_SUPPORT", "CUSTOM"],
  activity: ["PARTICIPATED", "OBSERVED", "NOT_RECORDED", "NONE", "CUSTOM"],
  classroom: ["ROUTINE", "NEEDS_ATTENTION", "NEEDS_FOLLOW_UP", "CUSTOM"],
  followUp: ["NONE", "OBSERVE_TOMORROW", "OWNER_ATTENTION", "SEE_NOTE", "CUSTOM"],
} as const;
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
  if (!projection && Object.keys(input).some((key) => key !== "reportNote" && !Object.hasOwn(fields, key))) return;
  const result: Record<string, string> = {};
  let required = false;
  for (const [key, choices] of Object.entries(fields)) {
    const choice = input[key];
    if (typeof choice !== "string" || !choices.includes(choice)) return;
    result[key] = choice;
    required ||= choice === "CUSTOM" || choice === "SEE_NOTE";
  }
  if (!validReportNote(input.reportNote, required)) return;
  if (typeof input.reportNote === "string" && input.reportNote.trim()) result.reportNote = input.reportNote.trim();
  return result;
}

export function parseDailyReportFields(value: unknown): StaffDailyValues | undefined {
  return reportFields(value, daily, false) as unknown as StaffDailyValues | undefined;
}

export function parseMonthlyReportFields(value: unknown, projection = false): MonthlyFeedbackSupplements | undefined {
  return reportFields(value, monthly, projection) as unknown as MonthlyFeedbackSupplements | undefined;
}
