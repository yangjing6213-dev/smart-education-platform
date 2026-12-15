import {
  learningReviewDate,
  parseLearningReview,
  parseLearningReviewInput,
} from "../contracts/src/learning-review.ts";
import { resolveWebsiteIdentity } from "../contracts/src/website-role.ts";
import {
  readWebsiteSession,
  clearWebsiteSessionCookies,
  websiteSameOrigin,
} from "../contracts/src/website-session.ts";
import { websiteCampusHeaders } from "../contracts/src/website-campus.ts";
function reply(status: number, data?: unknown, headers = new Headers()) {
  headers.set("content-type", "application/json; charset=utf-8");
  headers.set("cache-control", "private, no-store");
  return new Response(
    JSON.stringify(
      data === undefined
        ? {
            error: {
              code: "LEARNING_REVIEW_FAILED",
              message:
                status === 401
                  ? "请重新登录。"
                  : status === 403
                    ? "仅负责班级的老师可以复核。"
                    : status === 409
                      ? "来源或状态已变化，请刷新后重新核对。"
                      : "学习跟进暂不可用，请核对日期或稍后重试。",
            },
          }
        : { data },
    ),
    { status, headers },
  );
}
async function read(source: Request | Response, limit: number) {
  const reader = source.body?.getReader();
  if (!reader) throw Error();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const item = await reader.read();
      if (item.done) break;
      size += item.value.length;
      if (size > limit) {
        await reader.cancel();
        throw Error();
      }
      chunks.push(item.value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.length;
  }
  return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
}
export async function forwardWebsiteLearningReview(
  request: Request,
  path: readonly string[],
  origin: string | undefined,
): Promise<Response | undefined> {
  if (path[0] !== "staff" || path[1] !== "learning-review") return;
  if (path.length !== 2) return reply(404);
  const get = request.method === "GET";
  if (!get && request.method !== "POST") return reply(405);
  const url = new URL(request.url),
    dates = url.searchParams.getAll("date");
  if (
    url.hash ||
    (get
      ? Array.from(url.searchParams.keys()).length !== 1 ||
        dates.length !== 1 ||
        !learningReviewDate(dates[0])
      : !!url.search) ||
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
    return reply(400);
  if ((!get || request.headers.has("origin")) && !websiteSameOrigin(request)) return reply(403);
  let input: ReturnType<typeof parseLearningReviewInput> = null;
  if (!get) {
    try {
      input = parseLearningReviewInput(await read(request, 4096));
    } catch {
      return reply(400);
    }
    if (!input) return reply(400);
  }
  let base: URL;
  try {
    base = new URL(origin ?? "");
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
      return reply(503);
  } catch {
    return reply(503);
  }
  const session = readWebsiteSession(request.headers.get("cookie"), "student_care_session");
  if (!session) return reply(401);
  const outputHeaders = new Headers(),
    headers = new Headers({
      accept: "application/json",
      authorization: "Bearer " + session.token,
      ...websiteCampusHeaders(request.headers.get("cookie")),
    });
  const invoke = (route: string, method = "GET", body?: unknown) =>
    fetch(new URL(route, base), {
      method,
      headers: new Headers([
        ...headers,
        ...(route.startsWith("/staff/learning-review") ? [["x-learning-queue","1"] as [string,string]] : []),
        ...(body === undefined
          ? []
          : ([["content-type", "application/json"]] as [string, string][])),
      ]),
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
  try {
    const identity = await invoke("/me");
    if (identity.status === 401) {
      clearWebsiteSessionCookies(outputHeaders, request.url);
      return reply(401, undefined, outputHeaders);
    }
    if (!identity.ok) return reply(503);
    const me = await read(identity, 262144);
    if (
      typeof me !== "object" ||
      me === null ||
      !("data" in me) ||
      resolveWebsiteIdentity(me.data)?.role !== "staff"
    )
      return reply(403);
    const response = await invoke(
      "/staff/learning-review" + (get ? "?date=" + dates[0] : ""),
      request.method,
      input ?? undefined,
    );
    if (!response.ok) {
      if (response.status === 401) clearWebsiteSessionCookies(outputHeaders, request.url);
      return reply(
        [400, 401, 403, 404, 409, 429].includes(response.status) ? response.status : 503,
        undefined,
        outputHeaders,
      );
    }
    if (response.status !== (get ? 200 : 201)) return reply(502);
    const raw = await read(response, 2097152);
    const view = parseLearningReview(
      typeof raw === "object" && raw !== null && "data" in raw ? raw.data : null,
    );
    if (
      !view ||
      view.date !== (get ? dates[0] : input?.date) ||
      (!get &&
        !view.students.some(
          (s) => s.studentId === input!.studentId && (input!.action === "resolve-contact" ? s.sourceFingerprint !== input!.sourceFingerprint : s.publishedAt !== null && !s.canPublish),
        ))
    )
      return reply(502);
    if (get && request.headers.get("x-workbench-summary") === "counts") {
      const pending = view.students.reduce((total, student) =>
        total + (student.contactQueue?.pending ?? (student.contactRequestedAt ? 1 : 0)), 0);
      return reply(200, { pending }, outputHeaders);
    }
    return reply(get ? 200 : 201, view, outputHeaders);
  } catch {
    return reply(503, undefined, outputHeaders);
  }
}
