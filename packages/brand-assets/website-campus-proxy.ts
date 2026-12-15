import {
  directoryObject,
  directoryUuid,
  parseCampusCatalog,
  parseDirectoryPayload,
  parseDirectoryClassList,
} from "../contracts/src/campus-directory.ts";
import {
  readWebsiteSession,
  clearWebsiteSessionCookies,
  websiteSameOrigin,
} from "../contracts/src/website-session.ts";
import { websiteCampusHeaders, websiteCampusCookie } from "../contracts/src/website-campus.ts";
import { resolveWebsiteIdentity } from "../contracts/src/website-role.ts";
import { parseCampusPointCommand, parseCampusPointState } from "../contracts/src/campus-points.ts";
const json = (value: unknown, status = 200, headers = new Headers()) => {
  headers.set("content-type", "application/json; charset=utf-8");
  headers.set("cache-control", "private, no-store");
  return new Response(JSON.stringify(value), { status, headers });
};
const fail = (status: number, headers?: Headers) =>
  json(
    {
      error: {
        code: "DIRECTORY_REQUEST_FAILED",
        message:
          status === 401
            ? "请重新登录。"
            : status === 403
              ? "当前账号无权访问此校区或班级。"
              : status === 409
                ? "资料已更新，请刷新后重试。"
                : status === 503
                  ? "暂时无法读取，请稍后重试。"
                  : "请求未完成，请核对所选范围和填写内容。",
      },
    },
    status,
    headers,
  );
export async function forwardWebsiteCampus(
  request: Request,
  path: readonly string[],
  configuredOrigin: string | undefined,
  admin = false,
): Promise<Response | undefined> {
  const catalog = path.length === 2 && path[0] === "identity" && path[1] === "campuses",
    switching = path.length === 2 && path[0] === "identity" && path[1] === "campus";
  const role =
    admin && path[0] === "directory"
      ? "admin"
      : !admin && ["staff", "parent"].includes(path[0] ?? "") && path[1] === "directory"
        ? (path[0] as "staff" | "parent")
        : undefined;
  if (!catalog && !switching && !role) return;
  const method = request.method.toUpperCase(),
    tail = path.slice(admin ? 1 : 2);
  if (
    new URL(request.url).search ||
    new URL(request.url).hash ||
    [
      "x-tenant-id",
      "x-campus-id",
      "x-actor-id",
      "x-user-id",
      "x-role",
      "x-member-id",
      "x-campus-selection",
    ].some((h) => request.headers.has(h))
  )
    return fail(400);
  if (method !== "GET" && !websiteSameOrigin(request)) return fail(403);
  const points = role === "admin" && tail.length === 1 && tail[0] === "points" && (method === "GET" || method === "POST");
  const campusCreation = role === "admin" && tail.length === 1 && tail[0] === "campuses" && (method === "GET" || method === "POST");
  const classList = role === "admin" && tail.join("/") === "classes" && method === "GET";
  const list = role && tail.length === 0 && method === "GET",
    write =
      role &&
      method === "POST" &&
      ((role === "admin" && tail.length === 1 && ["classes", "accounts"].includes(tail[0] ?? "")) ||
        (role === "admin" && ["classes/rename", "classes/archive"].includes(tail.join("/"))) ||
        (role !== "parent" &&
          tail.length === 3 &&
          tail[0] === "students" &&
          directoryUuid(tail[1]) &&
          (tail[2] === "transfer" || tail[2] === "remove")) ||
        (role !== "parent" &&
          tail.length === 2 &&
          tail[0] === "students" &&
          directoryUuid(tail[1])) ||
        (role === "admin" && tail.length === 2 && tail[0] === "staff" && directoryUuid(tail[1])) ||
        (role === "parent" && tail.length === 1 && tail[0] === "contact"));
  if (!(
    (catalog && method === "GET") ||
    (switching && method === "POST") ||
    list ||
    classList ||
    points ||
    campusCreation ||
    write
  ))
    return fail(404);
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
      return fail(503);
  } catch {
    return fail(503);
  }
  const session = readWebsiteSession(
    request.headers.get("cookie"),
    admin ? "student_care_admin_session" : "student_care_local_session",
  );
  if (!session) return fail(401);
  const responseHeaders = new Headers(),
    headers = new Headers({
      authorization: "Bearer " + session.token,
      accept: "application/json",
      ...websiteCampusHeaders(request.headers.get("cookie")),
    });
  if (switching) headers.delete("x-campus-selection");
  const invoke = (url: URL, extra: RequestInit = {}) =>
    fetch(url, {
      headers,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      ...extra,
    });
  try {
    let body: string | undefined;
    if (method === "POST") {
      const reader = request.body?.getReader();
      if (!reader) return fail(400);
      let size = 0;
      const chunks: Uint8Array[] = [];
      try {
        for (;;) {
          const next = await reader.read();
          if (next.done) break;
          size += next.value.byteLength;
          if (size > 16384) {
            await reader.cancel();
            return fail(413);
          }
          chunks.push(next.value);
        }
      } finally {
        reader.releaseLock();
      }
      const bytes = new Uint8Array(size);
      let at = 0;
      for (const part of chunks) {
        bytes.set(part, at);
        at += part.length;
      }
      body = new TextDecoder().decode(bytes);
      if (!request.headers.get("content-type")?.startsWith("application/json")) return fail(400);
      let input: unknown;
      try {
        input = JSON.parse(body);
      } catch {
        return fail(400);
      }
      if (!directoryObject(input) || (points && !parseCampusPointCommand(input))) return fail(400);
      if (tail[2] === "remove" &&
          (Object.keys(input).length !== 1 || !Number.isSafeInteger(input.version) || Number(input.version) < 0)) {
        return fail(400);
      }
      if (switching) {
        if (Object.keys(input).length !== 1 || !directoryUuid(input.campus_id)) return fail(400);
        const upstream = await invoke(new URL("/identity/campuses", base));
        if (!upstream.ok) return fail(upstream.status === 401 ? 401 : 503);
        const payload: unknown = await upstream.json(),
          choices = parseCampusCatalog(directoryObject(payload) ? payload.data : undefined);
        if (!choices || !choices.campuses.some((c) => c.id === input.campus_id)) return fail(403);
        responseHeaders.append("set-cookie", websiteCampusCookie(input.campus_id, request.url));
        return json({ data: { saved: true, selected_id: input.campus_id } }, 200, responseHeaders);
      }
    }
    if (role) {
      const upstream = await invoke(new URL("/me", base));
      if (!upstream.ok) {
        if (upstream.status === 401) clearWebsiteSessionCookies(responseHeaders, request.url);
        return fail(upstream.status === 401 ? 401 : 503, responseHeaders);
      }
      const payload: unknown = await upstream.json(),
        identity = resolveWebsiteIdentity(directoryObject(payload) ? payload.data : undefined);
      if (identity?.role !== role) return fail(403);
      if (role !== "parent" && directoryObject(payload) && directoryObject(payload.data)) {
        // Browser draft namespace only. Authorization still comes from /me and the directory service.
        const scope = JSON.stringify([role, payload.data.actor_id, headers.get("x-organization-selection"), headers.get("x-campus-selection")]);
        const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(scope));
        const draft = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
        const expected = request.headers.get("x-directory-draft");
        if (expected !== null && expected !== draft) {
          return json({error:{message:"账号或校区已切换，请刷新名单后重新核对。"}},409);
        }
        if (!write && !tail.length) responseHeaders.set("x-directory-draft", draft);
      }
    }
    const target = new URL(
      catalog
        ? "/identity/campuses"
        : "/" + role + "/directory" + (tail.length ? "/" + tail.join("/") : ""),
      base,
    );
    if (body) headers.set("content-type", "application/json");
    const upstream = await invoke(target, { method, ...(body ? { body } : {}) });
    if (!upstream.ok) {
      if (upstream.status === 401) clearWebsiteSessionCookies(responseHeaders, request.url);
      if (upstream.status === 409 && tail[2] === "remove") {
        const payload: unknown = await upstream.json().catch(() => null);
        if (directoryObject(payload) && directoryObject(payload.error) && payload.error.code === "STUDENT_IN_USE") {
          return json({ error: { message: "该学生仍有家长绑定或未完成的业务，请核实处理后再删除。" } }, 409);
        }
      }
      if (upstream.status === 409 && role === "admin" && tail.join("/") === "classes/archive") {
        const payload: unknown = await upstream.json().catch(() => null);
        if (directoryObject(payload) && directoryObject(payload.error) && payload.error.code === "CLASS_IN_USE")
          return json({ error: { message: "请先移出在园学生并取消老师分配。" } }, 409);
      }
      return fail(
        [400, 401, 403, 404, 409, 413, 429].includes(upstream.status) ? upstream.status : 503,
        responseHeaders,
      );
    }
    const payload: unknown = await upstream.json();
    if (!directoryObject(payload)) return fail(502);
    if (points) {
      const state = parseCampusPointState(payload.data);
      return state ? json({ data: state }, upstream.status) : fail(502);
    }
    if (campusCreation) {
      const data = payload.data;
      if (!directoryObject(data) || !directoryUuid(data.campus_id)) return fail(502);
      if (method === "GET") return json({ data: { campus_id: data.campus_id } }, upstream.status);
      return data.saved === true && typeof data.name === "string" && data.name.length <= 80
        ? json({ data: { saved: true, campus_id: data.campus_id, name: data.name } }, upstream.status)
        : fail(502);
    }
    if (write)
      return directoryObject(payload.data) && payload.data.saved === true
        ? json({ data: { saved: true } }, upstream.status)
        : fail(502);
    const data = catalog
      ? parseCampusCatalog(payload.data)
      : classList
        ? parseDirectoryClassList(payload.data)
        : parseDirectoryPayload(payload.data);
    return data ? json({ data }, 200, responseHeaders) : fail(502);
  } catch {
    return fail(503);
  }
}
