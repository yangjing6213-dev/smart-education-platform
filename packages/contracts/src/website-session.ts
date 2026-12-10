export const WEBSITE_SESSION_COOKIE = "student_care_session";
const PLATFORM_OWNER_SESSION_COOKIE = "student_care_platform_owner_session";
export const WEBSITE_KEEP_LOGIN_HEADER = "x-tongxin-keep-login";
const TOKEN = /^[A-Za-z0-9_-]{40,160}$/u;
const PLATFORM_TOKEN = /^[A-Za-z0-9_-]{43}$/u;
const LEGACY = [
  ["student_care_local_session", "/api-local"],
  ["student_care_admin_session", "/api/admin"],
] as const;

export function readWebsiteSession(
  header: string | null,
  legacyName: string,
): { readonly token: string; readonly legacy: boolean } | null {
  const cookies = (header ?? "").split(";").map((part) => part.trim());
  for (const [name, legacy] of [
    [WEBSITE_SESSION_COOKIE, false],
    [legacyName, true],
  ] as const) {
    const entry = cookies.find((part) => part.startsWith(name + "="));
    if (entry === undefined) continue;
    const token = entry.slice(name.length + 1);
    return TOKEN.test(token) ? { token, legacy } : null;
  }
  return null;
}

export function readPlatformOwnerSession(header: string | null): string | undefined {
  const name = PLATFORM_OWNER_SESSION_COOKIE + "=";
  const token = (header ?? "").split(";").map((part) => part.trim())
    .find((part) => part.startsWith(name))?.slice(name.length);
  return token && PLATFORM_TOKEN.test(token) ? token : undefined;
}

export function platformOwnerSessionCookie(token: string, requestUrl: string): string {
  if (token !== "" && !PLATFORM_TOKEN.test(token)) throw new Error("Invalid platform session cookie.");
  return PLATFORM_OWNER_SESSION_COOKIE + "=" + token + "; Path=/; HttpOnly; SameSite=Lax" +
    (token === "" ? "; Max-Age=0" : "") +
    (new URL(requestUrl).protocol === "https:" ? "; Secure" : "");
}

export function websiteSessionCookie(
  token: string,
  maxAge: number | undefined,
  requestUrl: string,
): string {
  if (
    (token !== "" && !TOKEN.test(token)) ||
    (maxAge !== undefined && (!Number.isSafeInteger(maxAge) || maxAge < 0))
  )
    throw new Error("Invalid website session cookie.");
  return (
    WEBSITE_SESSION_COOKIE +
    "=" +
    token +
    "; Path=/; HttpOnly; SameSite=Lax" +
    (maxAge === undefined ? "" : "; Max-Age=" + maxAge) +
    (new URL(requestUrl).protocol === "https:" ? "; Secure" : "")
  );
}

export function websiteLoginCookie(token: string, maxAge: number, request: Request): string {
  const temporary = request.headers.get(WEBSITE_KEEP_LOGIN_HEADER) === "0";
  return websiteSessionCookie(token, temporary ? undefined : maxAge, request.url);
}

export function clearLegacyWebsiteSessionCookies(headers: Headers, requestUrl: string): void {
  const secure = new URL(requestUrl).protocol === "https:" ? "; Secure" : "";
  for (const [name, path] of LEGACY)
    headers.append(
      "set-cookie",
      name + "=; Path=" + path + "; HttpOnly; SameSite=Lax; Max-Age=0" + secure,
    );
}

export function clearWebsiteSessionCookies(headers: Headers, requestUrl: string): void {
  headers.append("set-cookie", websiteSessionCookie("", 0, requestUrl));
  clearLegacyWebsiteSessionCookies(headers, requestUrl);
  headers.append(
    "set-cookie",
    "student_care_campus=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0" +
      (new URL(requestUrl).protocol === "https:" ? "; Secure" : ""),
  );
  headers.append(
    "set-cookie",
    "student_care_campus_v2=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0" +
      (new URL(requestUrl).protocol === "https:" ? "; Secure" : ""),
  );
}

// Browser Origin and the validated Host are authoritative across our same-origin reverse proxy.
// Never accept x-forwarded-host as an alternative supplied by the caller.
export function websiteSameOrigin(request: Request): boolean {
  const value = request.headers.get("origin"),
    host = request.headers.get("host");
  if (!value || !host) return false;
  try {
    const protocol = new URL(request.url).protocol;
    if (protocol !== "http:" && protocol !== "https:") return false;
    const source = new URL(value),
      destination = new URL(protocol + "//" + host);
    return (
      value === source.origin &&
      !source.username &&
      !source.password &&
      !destination.username &&
      !destination.password &&
      destination.host.toLowerCase() === host.toLowerCase() &&
      source.origin === destination.origin
    );
  } catch {
    return false;
  }
}
