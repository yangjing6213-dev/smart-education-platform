/** Format an instant, never a date picker value. WeChat runtimes may lack Intl time zone support. */
export function beijingDateTime(value: string | number): string {
  if (typeof value === "string" && !/(?:Z|[+-]\d{2}:\d{2})$/u.test(value)) return "";
  const ms = typeof value === "number" ? value : Date.parse(value);
  const local = new Date(ms + 8 * 3_600_000);
  return Number.isFinite(local.getTime()) ? local.toISOString().slice(0, 19).replace("T", " ") : "";
}
