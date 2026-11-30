const directoryUuid = (v: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(v);
export const WEBSITE_CAMPUS_COOKIE = "student_care_campus";
export function readWebsiteCampus(cookie: string | null): string | undefined {
  const values = (cookie ?? "")
    .split(";")
    .map((s) => s.trim())
    .filter((s) => s.startsWith(WEBSITE_CAMPUS_COOKIE + "="));
  if (values.length !== 1) return;
  const value = values[0]!.slice(WEBSITE_CAMPUS_COOKIE.length + 1);
  return directoryUuid(value) ? value : undefined;
}
export function websiteCampusHeaders(cookie: string | null): Record<string, string> {
  const id = readWebsiteCampus(cookie);
  return id ? { "x-campus-selection": id } : {};
}
export function websiteCampusCookie(id: string, requestUrl: string): string {
  if (id && !directoryUuid(id)) throw new Error("Invalid campus cookie.");
  return (
    WEBSITE_CAMPUS_COOKIE +
    "=" +
    id +
    "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" +
    (id ? "28800" : "0") +
    (new URL(requestUrl).protocol === "https:" ? "; Secure" : "")
  );
}
