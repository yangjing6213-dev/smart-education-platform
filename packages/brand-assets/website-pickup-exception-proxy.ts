import {
  parsePickupExceptionDecision,
  parsePickupExceptionInput,
  parsePickupExceptionProjection,
} from "../contracts/src/pickup-exception.ts";
import { resolveWebsiteIdentity } from "../contracts/src/website-role.ts";
import {
  readWebsiteSession,
  clearWebsiteSessionCookies,
  websiteSameOrigin,
} from "../contracts/src/website-session.ts";
import { websiteCampusHeaders } from "../contracts/src/website-campus.ts";
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const uuid = (value: string | undefined) =>
  !!value &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(value);
function json(value: unknown, status = 200, headers = new Headers()) {
  headers.set("content-type", "application/json; charset=utf-8");
  headers.set("cache-control", "private, no-store");
  return new Response(JSON.stringify(value), { status, headers });
}
function failure(status: number, headers?: Headers) {
  return json(
    {
      error: {
        code: "PICKUP_EXCEPTION_REQUEST_FAILED",
        message:
          status === 401
            ? "登录已失效，请重新登录。"
            : status === 403
              ? "当前账号没有这项权限。"
              : status === 409
                ? "记录已更新或已有同类待处理异常，请刷新确认。"
                : "接送异常暂时无法处理，请刷新后重试。",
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
export async function forwardWebsitePickupException(
  request: Request,
  path: readonly string[],
  configuredOrigin: string | undefined,
  admin = false,
): Promise<Response | undefined> {
  const relevant = admin
    ? path[0] === "pickup-exceptions"
    : path[0] === "staff" && path[1] === "pickup-exceptions";
  if (!relevant) return;
  const method = request.method.toUpperCase(),
    tail = path.slice(admin ? 1 : 2),
    url = new URL(request.url);
  const list = method === "GET" && tail.length === 0,
    report = !admin && method === "POST" && tail.length === 0;
  const review =
    admin && method === "POST" && tail.length === 2 && uuid(tail[0]) && tail[1] === "review";
  if (!list && !report && !review) return failure(404);
  if (
    url.search ||
    url.hash ||
    [
      "x-tenant-id",
      "x-campus-id",
      "x-actor-id",
      "x-user-id",
      "x-role",
      "x-roles",
      "x-member-id",
      "x-campus-selection",
    ].some((name) => request.headers.has(name))
  )
    return failure(400);
  if ((method !== "GET" || request.headers.has("origin")) && !websiteSameOrigin(request))
    return failure(403);
  let input: unknown;
  if (!list) {
    if (!request.headers.get("content-type")?.startsWith("application/json")) return failure(400);
    try {
      input = (review ? parsePickupExceptionDecision : parsePickupExceptionInput)(
        await bounded(request, 16_384),
      );
    } catch {
      return failure(400);
    }
    if (!input) return failure(400);
  }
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
  const session = readWebsiteSession(
    request.headers.get("cookie"),
    admin ? "student_care_admin_session" : "student_care_local_session",
  );
  if (!session) return failure(401);
  const responseHeaders = new Headers();
  const headers = new Headers({
    accept: "application/json",
    authorization: "Bearer " + session.token,
    ...websiteCampusHeaders(request.headers.get("cookie")),
  });
  const invoke = (target: string, extra: RequestInit = {}) =>
    fetch(new URL(target, base), {
      headers,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      ...extra,
    });
  try {
    const identity = await invoke("/me");
    if (identity.status === 401) {
      clearWebsiteSessionCookies(responseHeaders, request.url);
      return failure(401, responseHeaders);
    }
    if (!identity.ok) return failure(503);
    const payload = await bounded(identity, 262_144);
    if (
      resolveWebsiteIdentity(record(payload) ? payload.data : undefined)?.role !==
      (admin ? "admin" : "staff")
    )
      return failure(403);
    if (input) headers.set("content-type", "application/json");
    const upstream = await invoke(
      `/${admin ? "admin" : "staff"}/pickup-exceptions` + (tail.length ? "/" + tail.join("/") : ""),
      { method, ...(input ? { body: JSON.stringify(input) } : {}) },
    );
    if (!upstream.ok) {
      if (upstream.status === 401) clearWebsiteSessionCookies(responseHeaders, request.url);
      return failure(
        [400, 401, 403, 404, 409, 429].includes(upstream.status) ? upstream.status : 503,
        responseHeaders,
      );
    }
    let body: unknown;
    try {
      body = await bounded(upstream, 2_097_152);
    } catch {
      return failure(502);
    }
    if (!record(body)) return failure(502);
    const parsed = parsePickupExceptionProjection(
      list
        ? body.data
        : { records: [body.data], candidates: [], canReport: false, canReview: false },
    );
    if (
      !parsed ||
      (list &&
        (admin ? !parsed.canReview || parsed.canReport : !parsed.canReport || parsed.canReview))
    )
      return failure(502);
    if (!list) {
      const row = parsed.records[0];
      if (!row) return failure(502);
      if (review) {
        const decision = parsePickupExceptionDecision(input)!;
        if (
          row.id !== tail[0] ||
          row.version !== decision.version + 1 ||
          row.outcome !== decision.outcome ||
          row.status !== (decision.action === "FOLLOW" ? "FOLLOWING" : "RESOLVED")
        )
          return failure(502);
      } else {
        const report = parsePickupExceptionInput(input)!;
        if (
          row.studentId !== report.studentId ||
          row.date !== report.date ||
          row.category !== report.category ||
          row.version !== 1 ||
          row.status !== "OPEN"
        )
          return failure(502);
      }
    }
    return json({ data: list ? parsed : parsed.records[0] }, upstream.status, responseHeaders);
  } catch {
    return failure(503);
  }
}
