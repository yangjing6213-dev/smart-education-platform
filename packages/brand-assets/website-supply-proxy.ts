import {
  SUPPLY_AMOUNT_FORMAT,
  parseSupplyDraft,
  parseSupplyEdit,
  parseSupplyCommand,
  parseSupplyProjection,
} from "../contracts/src/supply-workflow.ts";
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
        code: "SUPPLY_REQUEST_FAILED",
        message:
          status === 401
            ? "登录已失效，请重新登录。"
            : status === 403
              ? "当前账号没有这项权限。"
              : status === 409
                ? "申请已更新或已有相同待办，请刷新确认。"
                : "物资申请暂时无法处理，请刷新后重试。",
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
export async function forwardWebsiteSupply(
  request: Request,
  path: readonly string[],
  configuredOrigin: string | undefined,
  admin = false,
): Promise<Response | undefined> {
  const relevant = admin
    ? path[0] === "supply-requests"
    : path[0] === "staff" && path[1] === "supply-requests";
  if (!relevant) return;
  const tail = path.slice(admin ? 1 : 2),
    method = request.method.toUpperCase(),
    url = new URL(request.url);
  const list = method === "GET" && tail.length === 0,
    create = !admin && method === "POST" && tail.length === 0;
  const edit =
    !admin && method === "POST" && tail.length === 2 && uuid(tail[0]) && tail[1] === "edit";
  const command =
    method === "POST" &&
    tail.length === 2 &&
    uuid(tail[0]) &&
    tail[1] === (admin ? "review" : "command");
  if (!list && !create && !edit && !command) return failure(404);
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
    ].some((k) => request.headers.has(k))
  )
    return failure(400);
  if ((method !== "GET" || request.headers.has("origin")) && !websiteSameOrigin(request))
    return failure(403);
  let input: unknown;
  if (!list) {
    if (!request.headers.get("content-type")?.startsWith("application/json")) return failure(400);
    try {
      const raw = await bounded(request, 16384);
      input = create
        ? parseSupplyDraft(raw)
        : edit
          ? parseSupplyEdit(raw)
          : parseSupplyCommand(raw);
    } catch {
      return failure(400);
    }
    if (!input) return failure(400);
    if (command) {
      const c = parseSupplyCommand(input)!;
      if (
        admin
          ? !["CONFIRM", "RETURN", "OUT_OF_STOCK"].includes(c.action)
          : !["SUBMIT", "CANCEL", "CLAIM"].includes(c.action)
      )
        return failure(400);
    }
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
  const responseHeaders = new Headers(),
    headers = new Headers({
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
    const me = await bounded(identity, 262144);
    if (
      resolveWebsiteIdentity(record(me) ? me.data : undefined)?.role !== (admin ? "admin" : "staff")
    )
      return failure(403);
    if (input) headers.set("content-type", "application/json");
    const upstream = await invoke(
      "/" +
        (admin ? "admin" : "staff") +
        "/supply-requests" +
        (tail.length ? "/" + tail.join("/") : "") + "?format=" + SUPPLY_AMOUNT_FORMAT,
      { method, ...(input ? { body: JSON.stringify(input) } : {}) },
    );
    if (!upstream.ok) {
      if (upstream.status === 401) clearWebsiteSessionCookies(responseHeaders, request.url);
      return failure(
        [400, 401, 403, 404, 409, 429].includes(upstream.status) ? upstream.status : 503,
        responseHeaders,
      );
    }
    if (upstream.status !== (create ? 201 : 200)) return failure(502);
    const body = await bounded(upstream, 2097152);
    if (!record(body)) return failure(502);
    const parsed = parseSupplyProjection(
      list ? body.data : { records: [body.data], classes: [], canCreate: !admin, canReview: admin },
    );
    if (!parsed || parsed.canCreate === admin || parsed.canReview !== admin) return failure(502);
    if (!list) {
      const row = parsed.records[0];
      if (!row) return failure(502);
      if (create || edit) {
        const draft = create ? parseSupplyDraft(input)! : parseSupplyEdit(input)!;
        if (
          row.catalog !== draft.catalog ||
          (row.catalog === "CUSTOM" && (draft.catalog !== "CUSTOM" || row.customName !== draft.customName)) ||
          row.quantity !== draft.quantity ||
          row.purchaseAmountCents !== draft.purchaseAmountCents ||
          row.purpose !== draft.purpose ||
          row.customPurpose !== draft.customPurpose ||
          (create && row.campusShared !== parseSupplyDraft(input)!.campusShared) ||
          row.status !== "DRAFT" ||
          row.version !== (create ? 1 : parseSupplyEdit(input)!.version + 1) ||
          (create ? row.classRef !== parseSupplyDraft(input)!.classRef : row.id !== tail[0])
        )
          return failure(502);
      } else {
        const decision = parseSupplyCommand(input)!,
          statuses = {
            SUBMIT: "SUBMITTED",
            CANCEL: "CANCELLED",
            CLAIM: "CLAIMED",
            CONFIRM: "READY",
            RETURN: "RETURNED",
            OUT_OF_STOCK: "OUT_OF_STOCK",
          };
        if (
          row.id !== tail[0] ||
          row.version !== decision.version + 1 ||
          row.status !== statuses[decision.action]
        )
          return failure(502);
      }
    }
    if (list && !admin && typeof body.preferenceKey === "string" && /^[0-9a-f]{64}$/.test(body.preferenceKey))
      responseHeaders.set("x-supply-preferences", body.preferenceKey);
    return json({ data: list ? parsed : parsed.records[0] }, upstream.status, responseHeaders);
  } catch {
    return failure(503);
  }
}
