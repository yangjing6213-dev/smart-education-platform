const beijing = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

// Use the same day for filtering and display, even when the API supplies an offset.
export function beijingMinute(value: string | number): string {
  if (typeof value === "string" && !/(?:Z|[+-]\d{2}:\d{2})$/u.test(value)) return "";
  const ms = typeof value === "number" ? value : Date.parse(value);
  if (!Number.isFinite(new Date(ms).getTime())) return "";
  const parts = Object.fromEntries(beijing.formatToParts(ms).map(({ type, value }) => [type, value]));
  return parts.year + "-" + parts.month + "-" + parts.day + " " + parts.hour + ":" + parts.minute;
}

export function beijingDay(value: string | number): string {
  return beijingMinute(value).slice(0, 10);
}
