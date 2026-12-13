/** A school day uses Beijing time regardless of browser or server timezone. */
export function beijingDate(now: number = Date.now()): string {
  return new Date(now + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function schoolDayLabel(day: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "long", day: "numeric", weekday: "short", timeZone: "Asia/Shanghai",
  }).format(new Date(day + "T00:00:00+08:00"));
}
