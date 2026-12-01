import {
  parseOperationAuditFilter,
  parseOperationAuditPage,
} from "../contracts/src/operation-audit.ts";
import { resolveWebsiteIdentity } from "../contracts/src/website-role.ts";
import {
  readWebsiteSession,
  clearWebsiteSessionCookies,
  websiteSameOrigin,
} from "../contracts/src/website-session.ts";
import { websiteCampusHeaders } from "../contracts/src/website-campus.ts";
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
function json(value: unknown, status = 200, headers = new Headers()) {
  headers.set("content-type", "application/json; charset=utf-8");
  headers.set("cache-control", "private, no-store");
  return new Response(JSON.stringify(value), { status, headers });
}
function failure(status: number, headers?: Headers) {
  return json(
    {
      error: {
        code: "OPERATION_AUDIT_REQUEST_FAILED",
        message:
          status === 401
            ? "登录已失效，请重新登录。"
            : status === 403
              ? "当前账号没有这项权限。"
              : status === 409
                ? "查询范围已变化，请刷新确认。"
                : "审计记录暂时无法读取，请核对校区和日期后重试。",
      },
    },
    status,
    headers,
  );
}
async function bounded(source: Request | Response, max: number): Promise<unknown> {
  const reader = source.body?.getReader();
  if (!reader) throw new Error();
  const parts: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      bytes += part.value.length;
      if (bytes > max) {
        await reader.cancel();
        throw new Error();
      }
      parts.push(part.value);
    }
  } finally {
    reader.releaseLock();
  }
  const result = new Uint8Array(bytes);
  let at = 0;
  for (const part of parts) {
    result.set(part, at);
    at += part.length;
  }
  return JSON.parse(new TextDecoder().decode(result));
}
export async function forwardWebsiteOperationAudit(
  request: Request,
  path: readonly string[],
  configuredOrigin: string | undefined,
): Promise<Response | undefined> {
  if (path[0] !== "operation-audit") return;
  if (path.length !== 1) return failure(404);
  if (request.method !== "GET") return failure(405);
  const url = new URL(request.url),
    allowed = ["from", "to", "source", "cursor"];
  if (
    url.hash ||
    [...url.searchParams.keys()].some((k) => !allowed.includes(k)) ||
    allowed.some((k) => url.searchParams.getAll(k).length > 1) ||
    [
      "x-tenant-id",
      "x-campus-id",
      "x-actor-id",
      "x-user-id",
      "x-role",
      "x-roles",
      "x-member-id",
      "x-campus-selection",
    ].some((k) => request.headers.has(k))
  )
    return failure(400);
  const query = Object.fromEntries(url.searchParams),
    filter = url.search ? parseOperationAuditFilter(query) : null;
  if (!filter) return failure(400);
  if (request.headers.has("origin") && !websiteSameOrigin(request)) return failure(403);
  let base: URL;
  try {
    base = new URL(configuredOrigin ?? "");
    if (
      base.pathname !== "/" ||
      base.search ||
      base.hash ||
      base.username ||
      base.password ||
      !(
        base.protocol === "https:" ||
        (base.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(base.hostname))
      )
    )
      return failure(503);
  } catch {
    return failure(503);
  }
  const session = readWebsiteSession(request.headers.get("cookie"), "student_care_admin_session");
  if (!session) return failure(401);
  const responseHeaders = new Headers(),
    headers = new Headers({
      accept: "application/json",
      authorization: "Bearer " + session.token,
      ...websiteCampusHeaders(request.headers.get("cookie")),
    });
  const invoke = (path: string) =>
    fetch(new URL(path, base), {
      headers,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
  try {
    const identity = await invoke("/me");
    if (identity.status === 401) {
      clearWebsiteSessionCookies(responseHeaders, request.url);
      return failure(401, responseHeaders);
    }
    if (!identity.ok) return failure(503);
    const me = await bounded(identity, 262144);
    if (resolveWebsiteIdentity(record(me) ? me.data : undefined)?.role !== "admin")
      return failure(403);
    const suffix = filter ? "?" + new URLSearchParams({ ...filter }).toString() : "";
    const response = await invoke("/admin/operation-audit" + suffix);
    if (!response.ok) {
      if (response.status === 401) clearWebsiteSessionCookies(responseHeaders, request.url);
      return failure(
        [400, 401, 403, 404, 429].includes(response.status) ? response.status : 503,
        responseHeaders,
      );
    }
    if (response.status !== 200) return failure(502);
    const payload = await bounded(response, 131072),
      parsed = parseOperationAuditPage(record(payload) ? payload.data : undefined);
    if (
      !parsed ||
      (filter &&
        (parsed.filters.from !== filter.from ||
          parsed.filters.to !== filter.to ||
          parsed.filters.source !== filter.source ||
          (filter.cursor !== undefined && parsed.nextCursor === filter.cursor)))
    )
      return failure(502);
    return json({ data: parsed }, 200, responseHeaders);
  } catch {
    return failure(503);
  }
}
