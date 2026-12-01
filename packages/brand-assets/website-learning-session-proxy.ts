import {
  parseLearningSession,
  parseLearningSessionInput,
} from "../contracts/src/learning-session.ts";
import { resolveWebsiteIdentity } from "../contracts/src/website-role.ts";
import {
  readWebsiteSession,
  clearWebsiteSessionCookies,
  websiteSameOrigin,
} from "../contracts/src/website-session.ts";
import { websiteCampusHeaders } from "../contracts/src/website-campus.ts";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
function json(data: unknown, status = 200, headers = new Headers()) {
  headers.set("content-type", "application/json; charset=utf-8");
  headers.set("cache-control", "private, no-store");
  return new Response(JSON.stringify(data), { status, headers });
}
function failure(status: number, headers?: Headers) {
  return json(
    {
      error: {
        code: "LEARNING_SESSION_REQUEST_FAILED",
        message:
          status === 401
            ? "登录已失效，请重新登录。"
            : status === 403
              ? "请确认家长关系、学习授权及监督设置均已开启。"
              : status === 404
                ? "练习不存在或不在当前范围。"
                : status === 409
                  ? "练习状态已变化，请刷新后继续。"
                  : status === 400
                    ? "请核对练习选择。"
                    : "练习暂不可用，请稍后重试。",
      },
    },
    status,
    headers,
  );
}
async function bounded(source: Request | Response, max: number): Promise<unknown> {
  const reader = source.body?.getReader();
  if (!reader) throw Error();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      length += next.value.length;
      if (length > max) {
        await reader.cancel();
        throw Error();
      }
      chunks.push(next.value);
    }
  } finally {
    reader.releaseLock();
  }
  const all = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    all.set(chunk, offset);
    offset += chunk.length;
  }
  return JSON.parse(new TextDecoder().decode(all));
}
export async function forwardWebsiteLearningSessions(
  request: Request,
  path: readonly string[],
  configuredOrigin: string | undefined,
): Promise<Response | undefined> {
  if (
    path[0] !== "parent" ||
    !(
      path[1] === "learning-sessions" ||
      (path[1] === "students" && path[3] === "learning-sessions")
    )
  )
    return;
  const list =
    path.length === 4 &&
    path[1] === "students" &&
    UUID.test(path[2] ?? "") &&
    path[3] === "learning-sessions";
  const detail = path.length === 3 && path[1] === "learning-sessions" && UUID.test(path[2] ?? "");
  const command =
    path.length === 4 &&
    path[1] === "learning-sessions" &&
    UUID.test(path[2] ?? "") &&
    ["answer", "hint", "close"].includes(path[3] ?? "");
  if (!list && !detail && !command) return failure(404);
  const read = request.method === "GET";
  if (!(read && (list || detail)) && !(request.method === "POST" && (list || command)))
    return failure(405);
  const url = new URL(request.url);
  if (
    url.search ||
    url.hash ||
    [
      "x-tenant-id",
      "x-campus-id",
      "x-user-id",
      "x-actor-id",
      "x-role",
      "x-roles",
      "x-campus-selection",
    ].some((k) => request.headers.has(k))
  )
    return failure(400);
  if ((!read || request.headers.has("origin")) && !websiteSameOrigin(request)) return failure(403);
  let input: ReturnType<typeof parseLearningSessionInput> = null;
  if (!read) {
    try {
      input = parseLearningSessionInput(list ? "start" : path[3]!, await bounded(request, 4096));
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
  const session = readWebsiteSession(request.headers.get("cookie"), "student_care_session");
  if (!session) return failure(401);
  const responseHeaders = new Headers(),
    headers = new Headers({
      accept: "application/json",
      authorization: "Bearer " + session.token,
      ...websiteCampusHeaders(request.headers.get("cookie")),
    });
  const invoke = (route: string, method = "GET", body?: unknown) =>
    fetch(new URL(route, base), {
      headers: new Headers([
        ...headers,
        ...(body === undefined
          ? []
          : ([["content-type", "application/json"]] as [string, string][])),
      ]),
      method,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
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
    if (
      typeof me !== "object" ||
      me === null ||
      !("data" in me) ||
      resolveWebsiteIdentity(me.data)?.role !== "parent"
    )
      return failure(403);
    const response = await invoke("/" + path.join("/"), request.method, input ?? undefined);
    if (!response.ok) {
      if (response.status === 401) clearWebsiteSessionCookies(responseHeaders, request.url);
      return failure(
        [400, 401, 403, 404, 409, 429].includes(response.status) ? response.status : 503,
        responseHeaders,
      );
    }
    const expected = !read && list ? 201 : 200;
    if (response.status !== expected) return failure(502);
    const payload = await bounded(response, 262144);
    if (typeof payload !== "object" || payload === null || !("data" in payload))
      return failure(502);
    let result: unknown;
    if (list && read) {
      if (!Array.isArray(payload.data) || payload.data.length > 20) return failure(502);
      const rows = payload.data.map((v) => parseLearningSession(v, path[2]));
      if (rows.some((v) => !v) || new Set(rows.map((v) => v!.id)).size !== rows.length)
        return failure(502);
      result = rows;
    } else {
      const row = parseLearningSession(payload.data, list ? path[2] : undefined);
      if (
        !row ||
        (!list && row.id !== path[2]) ||
        (!read &&
          (list
            ? row.version !== 1
            : !input || !("expectedVersion" in input) || row.version !== input.expectedVersion + 1))
      )
        return failure(502);
      result = row;
    }
    return json({ data: result }, expected, responseHeaders);
  } catch {
    return failure(503, responseHeaders);
  }
}
