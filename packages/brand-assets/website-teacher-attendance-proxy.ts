import { resolveWebsiteIdentity } from "../contracts/src/website-role.ts";
import { isAttendanceRadius } from "../contracts/src/teacher-attendance.ts";
import {
  readStaffAttendance,
  readTeacherLeaves,
  readAdminAttendance,
} from "../contracts/src/teacher-attendance-view.ts";
import {
  clearWebsiteSessionCookies,
  readWebsiteSession,
  websiteSameOrigin,
} from "../contracts/src/website-session.ts";
import { websiteCampusHeaders } from "../contracts/src/website-campus.ts";

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const trustedErrors = new Set([
  "INVALID_INPUT",
  "UNAUTHENTICATED",
  "FORBIDDEN_SCOPE",
  "NOT_SCHEDULED",
  "OUTSIDE_RADIUS",
  "LOCATION_ACCURACY",
  "LOCATION_STALE",
  "WINDOW_CLOSED",
  "ALREADY_PENDING",
  "CONFLICT",
  "LEAVE_CONFLICT",
  "REVIEW_REQUIRED",
  "TOO_OLD",
  "UNAVAILABLE",
]);
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

async function readJson(source: Request | Response, limit: number): Promise<unknown> {
  const reader = source.body?.getReader();
  if (!reader) throw new Error("Missing body");
  let length = 0;
  const decoder = new TextDecoder();
  let result = "";
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      length += part.value.length;
      if (length > limit) {
        await reader.cancel();
        throw new Error("Body limit");
      }
      result += decoder.decode(part.value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(result + decoder.decode());
}

export async function forwardWebsiteTeacherAttendance(
  request: Request,
  path: readonly string[],
  origin: string | undefined,
  admin = false,
): Promise<Response | undefined> {
  const prefix = admin ? ["teacher-attendance"] : ["staff", "teacher-attendance"];
  if (!prefix.every((word, i) => path[i] === word)) return;
  const headers = new Headers({ "cache-control": "private, no-store" });
  const fail = (status: number, message: string) =>
    Response.json({ error: { message } }, { status, headers });
  const tail = path.slice(prefix.length),
    method = request.method;
  const url = new URL(request.url);
  const list = method === "GET" && tail.length === 0;
  const leaves = method === "GET" && tail.length === 1 && tail[0] === "leaves";
  const review =
    admin &&
    tail.length === 3 &&
    (tail[0] === "corrections" || tail[0] === "leaves") &&
    uuid.test(tail[1] ?? "") &&
    tail[2] === "review";
  const commands = admin ? ["rules", "exceptions", "enrollments"] : ["punch", "corrections", "leaves"];
  if (
    !list && !leaves &&
    !(method === "POST" && (review || (tail.length === 1 && commands.includes(tail[0]!))))
  )
    return fail(404, "没有这项考勤操作。");
  const query = url.searchParams;
  if (
    url.hash ||
    [...query.keys()].some(
      (k) => !list || query.getAll(k).length !== 1 || (k !== "month" && !(admin && k === "scope")),
    ) ||
    (query.has("month") && !/^\d{4}-(?:0[1-9]|1[0-2])$/.test(query.get("month")!)) ||
    (query.has("scope") && query.get("scope") !== "all") ||
    [
      "x-tenant-id",
      "x-campus-id",
      "x-campus-selection",
      "x-actor-id",
      "x-user-id",
      "x-role",
      "x-roles",
      "x-member-id",
    ].some((k) => request.headers.has(k))
  )
    return fail(400, "请求参数无效。");
  if ((method !== "GET" || request.headers.has("origin")) && !websiteSameOrigin(request))
    return fail(403, "请从本站工作台操作。");
  const session = readWebsiteSession(
    request.headers.get("cookie"),
    admin ? "student_care_admin_session" : "student_care_local_session",
  );
  if (!session) return fail(401, "请先登录。");
  if (!origin) return fail(503, "考勤服务暂时无法连接。");
  const upstreamHeaders = new Headers({
    accept: "application/json",
    authorization: "Bearer " + session.token,
    ...websiteCampusHeaders(request.headers.get("cookie")),
  });
  let body: string | undefined;
  if (!list && !leaves) {
    if (request.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json")
      return fail(400, "请提交有效的考勤数据。");
    try {
      const value = await readJson(request, 16384);
      if (!record(value) || (tail[0] === "punch" && value.source !== "WEB"))
        return fail(400, "考勤数据无效。");
      body = JSON.stringify(value);
    } catch {
      return fail(400, "考勤数据无效。");
    }
  }
  const invoke = (target: string, init: RequestInit = {}) =>
    fetch(new URL(target, origin), {
      headers: upstreamHeaders,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      ...init,
    });
  try {
    const me = await invoke("/me");
    if (me.status === 401) {
      clearWebsiteSessionCookies(headers, request.url);
      return fail(401, "登录已过期，请重新登录。");
    }
    if (!me.ok) return fail(me.status === 403 ? 403 : 503, "当前账号暂时不能使用考勤。");
    const identity = await readJson(me, 262144);
    if (
      !record(identity) ||
      resolveWebsiteIdentity(identity.data)?.role !== (admin ? "admin" : "staff")
    )
      return fail(403, "当前账号没有此项权限。");
    if (body) upstreamHeaders.set("content-type", "application/json");
    const upstream = await invoke("/" + (admin ? "admin/" : "") + path.join("/") + url.search, {
      method,
      body: body ?? null,
    });
    if (upstream.status === 401) {
      clearWebsiteSessionCookies(headers, request.url);
      return fail(401, "登录已过期，请重新登录。");
    }
    if (!upstream.ok && upstream.status >= 500)
      return fail(503, "考勤服务暂时无法处理，请刷新后重试。");
    const value = await readJson(upstream, list || leaves ? 16 * 1024 * 1024 : 16384);
    if (!record(value)) return fail(502, "考勤服务返回的数据无效。");
    if (!upstream.ok) {
      const e = value.error;
      if (
        record(e) &&
        typeof e.code === "string" &&
        trustedErrors.has(e.code) &&
        typeof e.message === "string"
      )
        return Response.json(
          {
            error: {
              code: e.code,
              message: e.message.slice(0, 150),
              ...(e.code === "OUTSIDE_RADIUS" &&
              typeof e.distance_m === "number" &&
              Number.isFinite(e.distance_m)
                ? { distance_m: e.distance_m }
                : {}),
              ...(e.code === "OUTSIDE_RADIUS" && isAttendanceRadius(e.radius_m)
                ? { radius_m: e.radius_m }
                : {}),
            },
          },
          { status: upstream.status, headers },
        );
      return fail(upstream.status, "考勤请求未完成，请核对权限和提交内容。");
    }
    if (
      !record(value.data) ||
      (!leaves && (list
        ? !Array.isArray(value.data.days) ||
          !Array.isArray(value.data.corrections) ||
          !record(value.data.summary)
        : value.data.saved !== true))
    )
      return fail(502, "无法核对考勤结果，请刷新。");
    try {
      const data = leaves ? readTeacherLeaves(value.data) : list
        ? admin
          ? readAdminAttendance(value.data)
          : readStaffAttendance(value.data)
        : { saved: true };
      return Response.json({ data }, { status: upstream.status, headers });
    } catch {
      return fail(502, "考勤资料不完整，请刷新后重试。");
    }
  } catch {
    return fail(503, "考勤服务暂时无法连接，请刷新查看记录。");
  }
}
