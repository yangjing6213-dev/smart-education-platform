export function parseWorkbenchDraftDiscard(value: unknown): number | null {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 2 ||
    !("discard" in value) || value.discard !== true || !("version" in value) ||
    typeof value.version !== "number" || !Number.isSafeInteger(value.version) ||
    value.version < 1 || value.version >= 2147483647) return null;
  return value.version;
}

export const DAILY_CONFLICT_HELP = "当天已有日报或日报状态已变化，请刷新核对。如果看不到当天的记录，请联系管理员核对负责班级。";

type DailyInput = {
  arrival: string; homework: string; activity: string; classroom: string; followUp: string; reportNote?: string;
};

export function sameDailyValues(a: DailyInput, b: DailyInput): boolean {
  return a.arrival === b.arrival && a.homework === b.homework && a.activity === b.activity &&
    a.classroom === b.classroom && a.followUp === b.followUp &&
    (a.reportNote ?? "").trim() === (b.reportNote ?? "").trim();
}

export function parseUnavailableDailyDiscard(value: unknown): number | null {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      !("discard" in value) || value.discard !== "unavailable") return null;
  return parseWorkbenchDraftDiscard({ ...value, discard: true });
}
