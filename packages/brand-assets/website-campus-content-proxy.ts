import {
  CAMPUS_MEDIA_MIMES,
  campusContentUuid,
  parseCampusMediaUpload,
  parseCampusMediaMetadata,
  parseCampusMediaCommand,
  parseCampusActivityDraft,
  parseCampusActivityCommand,
  parseCampusContentProjection,
  parseCampusMediaRow,
  parseCampusActivityRow,
  parsePublicCampusActivities,
  type PublicCampusActivity,
} from "../contracts/src/campus-content.ts";
import { resolveWebsiteIdentity } from "../contracts/src/website-role.ts";
import {
  readWebsiteSession,
  clearWebsiteSessionCookies,
  websiteSameOrigin,
} from "../contracts/src/website-session.ts";
import { websiteCampusHeaders } from "../contracts/src/website-campus.ts";
const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const MAX_FILE = 5242880;
function json(value: unknown, status = 200, headers = new Headers()) {
  headers.set("content-type", "application/json; charset=utf-8");
  headers.set("cache-control", "private, no-store");
  return new Response(JSON.stringify(value), { status, headers });
}
function failure(status: number, headers?: Headers) {
  return json(
    {
      error: {
        code: "CAMPUS_CONTENT_REQUEST_FAILED",
        message:
          status === 401
            ? "登录已失效，请重新登录。"
            : status === 403
              ? "当前账号无权管理所选校区的内容。"
              : status === 400
                ? "请核对填写内容和文件格式。"
                : status === 409
                  ? "内容、版本或引用已变化，请刷新后核对。"
                  : status === 413
                    ? "文件不能超过5MB。"
                    : status === 404
                      ? "内容不存在或服务尚未开通。"
                      : "内容服务暂时无法连接，请检查网络后重试。",
      },
    },
    status,
    headers,
  );
}
function origin(value: string | undefined) {
  try {
    const url = new URL(value ?? "");
    return url.pathname === "/" &&
      !url.search &&
      !url.hash &&
      !url.username &&
      !url.password &&
      (url.protocol === "https:" ||
        (url.protocol === "http:" &&
          ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)))
      ? url
      : undefined;
  } catch {
    return;
  }
}
async function bounded(
  source: Request | Response,
  max: number,
): Promise<Uint8Array> {
  const length = source.headers.get("content-length");
  if (length !== null && (!/^\d+$/u.test(length) || Number(length) > max))
    throw new Error("BODY_LIMIT");
  const reader = source.body?.getReader();
  if (!reader) return new Uint8Array();
  const parts: Uint8Array[] = [];
  let size = 0;
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    void reader.cancel().catch(() => {});
  }, 10000);
  let ended = false;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) {
        ended = true;
        break;
      }
      size += part.value.length;
      if (size > max) {
        await reader.cancel();
        throw new Error("BODY_LIMIT");
      }
      parts.push(part.value);
    }
  } finally {
    clearTimeout(timer);
    reader.releaseLock();
  }
  if (!ended || timedOut) throw new Error("BODY_READ_FAILED");
  const result = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    result.set(part, at);
    at += part.length;
  }
  return result;
}
const decoded = async (source: Request | Response, max: number) =>
  JSON.parse(
    new TextDecoder("utf-8", { fatal: true }).decode(
      await bounded(source, max),
    ),
  ) as unknown;
export async function forwardWebsiteCampusContent(
  request: Request,
  path: readonly string[],
  configuredOrigin: string | undefined,
): Promise<Response | undefined> {
  if (path[0] !== "content") return;
  const method = request.method,
    tail = path.slice(1),
    id = tail[1];
  const list = tail.length === 0 && method === "GET",
    upload = tail.length === 1 && tail[0] === "media" && method === "POST",
    metadata =
      tail.length === 2 &&
      tail[0] === "media" &&
      campusContentUuid(id) &&
      method === "PATCH",
    mediaCommand =
      tail.length === 3 &&
      tail[0] === "media" &&
      campusContentUuid(id) &&
      tail[2] === "command" &&
      method === "POST",
    download =
      tail.length === 3 &&
      tail[0] === "media" &&
      campusContentUuid(id) &&
      tail[2] === "file" &&
      method === "GET",
    activitySave =
      tail.length === 1 && tail[0] === "activities" && method === "POST",
    activityCommand =
      tail.length === 3 &&
      tail[0] === "activities" &&
      campusContentUuid(id) &&
      tail[2] === "command" &&
      method === "POST";
  if (
    !list &&
    !upload &&
    !metadata &&
    !mediaCommand &&
    !download &&
    !activitySave &&
    !activityCommand
  )
    return failure(404);
  const url = new URL(request.url);
  if (
    url.search ||
    url.hash ||
    [
      "x-tenant-id",
      "x-campus-id",
      "x-user-id",
      "x-actor-id",
      "x-member-id",
      "x-role",
      "x-roles",
      "x-campus-selection",
    ].some((h) => request.headers.has(h))
  )
    return failure(400);
  if (
    (method !== "GET" || request.headers.has("origin")) &&
    !websiteSameOrigin(request)
  )
    return failure(403);
  const base = origin(configuredOrigin);
  if (!base) return failure(503);
  const session = readWebsiteSession(
    request.headers.get("cookie"),
    "student_care_admin_session",
  );
  if (!session) return failure(401);
  const responseHeaders = new Headers(),
    headers = new Headers({
      accept: "application/json",
      authorization: "Bearer " + session.token,
      ...websiteCampusHeaders(request.headers.get("cookie")),
    });
  let body: Uint8Array | undefined,
    expectedId: string | undefined = id,
    expectedVersion = 0;
  if (method !== "GET") {
    const max = upload ? MAX_FILE : 32768,
      length = request.headers.get("content-length");
    if (length !== null && !/^\d+$/u.test(length)) return failure(400);
    if (length !== null && Number(length) > max) return failure(413);
    try {
      body = await bounded(request, max);
    } catch {
      return failure(413);
    }
    if (upload) {
      const mime = request.headers.get("content-type"),
        raw = request.headers.get("x-content-metadata");
      let meta: unknown;
      try {
        meta = JSON.parse(decodeURIComponent(raw ?? ""));
      } catch {
        return failure(400);
      }
      if (
        !raw ||
        raw.length > 2048 ||
        !record(meta) ||
        Object.keys(meta).length !== 3 ||
        !["id", "title", "expiresOn"].every((k) => Object.hasOwn(meta, k)) ||
        !body.length ||
        !parseCampusMediaUpload({ ...meta, mime, base64: "AAAA" })
      )
        return failure(400);
      expectedId = String(meta.id);
      headers.set("content-type", String(mime));
      headers.set("x-content-metadata", raw);
    } else {
      if (
        !/^application\/json(?:;|$)/iu.test(
          request.headers.get("content-type") ?? "",
        )
      )
        return failure(400);
      let value: unknown;
      try {
        value = JSON.parse(
          new TextDecoder("utf-8", { fatal: true }).decode(body),
        );
      } catch {
        return failure(400);
      }
      const parsed = metadata
        ? parseCampusMediaMetadata(value)
        : mediaCommand
          ? parseCampusMediaCommand(value)
          : activitySave
            ? parseCampusActivityDraft(value)
            : parseCampusActivityCommand(value);
      if (!parsed) return failure(400);
      expectedVersion = parsed.version;
      if ("id" in parsed) expectedId = parsed.id;
      headers.set("content-type", "application/json");
      body = new TextEncoder().encode(JSON.stringify(parsed));
    }
  }
  try {
    const identityHeaders = new Headers({
      accept: "application/json",
      authorization: "Bearer " + session.token,
      ...websiteCampusHeaders(request.headers.get("cookie")),
    });
    const check = await fetch(new URL("/me", base), {
      headers: identityHeaders,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (check.status === 401) {
      clearWebsiteSessionCookies(responseHeaders, request.url);
      return failure(401, responseHeaders);
    }
    if (!check.ok) return failure(503);
    const identity = await decoded(check, 262144);
    if (
      resolveWebsiteIdentity(record(identity) ? identity.data : undefined)
        ?.role !== "admin"
    )
      return failure(403);
    const upstream = await fetch(new URL("/admin/" + path.join("/"), base), {
      method,
      headers,
      ...(body ? { body: body as BodyInit } : {}),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (!upstream.ok) {
      if (upstream.status === 401)
        clearWebsiteSessionCookies(responseHeaders, request.url);
      return failure(
        [400, 401, 403, 404, 409, 413, 429].includes(upstream.status)
          ? upstream.status
          : 503,
        responseHeaders,
      );
    }
    if (download) {
      const mime = upstream.headers.get("content-type");
      if (!mime || !(CAMPUS_MEDIA_MIMES as readonly string[]).includes(mime))
        return failure(502);
      const bytes = await bounded(upstream, MAX_FILE);
      if (!bytes.length) return failure(502);
      const ext =
        mime === "image/jpeg"
          ? "jpg"
          : mime === "image/webp"
            ? "webp"
            : mime === "application/pdf"
              ? "pdf"
              : "png";
      return new Response(bytes as BodyInit, {
        headers: {
          "content-type": mime,
          "cache-control": "private, no-store",
          "x-content-type-options": "nosniff",
          "content-disposition":
            'attachment; filename="' + id!.toLowerCase() + "." + ext + '"',
          "content-security-policy": "default-src 'none'; sandbox",
        },
      });
    }
    const payload = await decoded(upstream, 8388608);
    if (
      !record(payload) ||
      Object.keys(payload).length !== 1 ||
      !Object.hasOwn(payload, "data")
    )
      return failure(502);
    const parsed = list
      ? parseCampusContentProjection(payload.data)
      : activitySave || activityCommand
        ? parseCampusActivityRow(payload.data)
        : parseCampusMediaRow(payload.data);
    if (
      !parsed ||
      (!list &&
        (!("id" in parsed) ||
          parsed.id.toLowerCase() !== expectedId?.toLowerCase() ||
          !("version" in parsed) ||
          parsed.version < expectedVersion))
    )
      return failure(502);
    return json({ data: parsed }, upstream.status, responseHeaders);
  } catch {
    return failure(503);
  }
}

type PublicOptions = {
  publicOrigin?: string | undefined;
  publicRef?: string | undefined;
};
class PublicContentFailure extends Error {
  readonly status: number;
  constructor(status: number) {
    super("Public content unavailable");
    this.status = status;
  }
}
async function publicRequest(path: string, options: PublicOptions) {
  const base = origin(options.publicOrigin);
  if (
    !base ||
    !options.publicRef ||
    !/^[A-Za-z0-9._~-]{1,128}$/u.test(options.publicRef)
  )
    throw new PublicContentFailure(503);
  const url = new URL(path, base);
  url.searchParams.set("public_ref", options.publicRef);
  const response = await fetch(url, {
    headers: {
      accept: path.includes("/media/")
        ? "image/png, image/jpeg, image/webp"
        : "application/json",
    },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok)
    throw new PublicContentFailure(response.status === 404 ? 404 : 503);
  return response;
}
async function publicActivities(
  options: PublicOptions,
): Promise<PublicCampusActivity[]> {
  const response = await publicRequest("/public/content/activities", options),
    payload = await decoded(response, 8388608);
  const data =
    record(payload) && Object.keys(payload).length === 1
      ? parsePublicCampusActivities(payload.data)
      : null;
  if (!data) throw new PublicContentFailure(502);
  return data;
}
export async function readPublishedCampusActivities(
  options: PublicOptions,
): Promise<{
  state: "READY" | "ERROR" | "NOT_CONFIGURED";
  activities: PublicCampusActivity[];
}> {
  if (!options.publicOrigin || !options.publicRef)
    return { state: "NOT_CONFIGURED", activities: [] };
  try {
    return { state: "READY", activities: await publicActivities(options) };
  } catch {
    return { state: "ERROR", activities: [] };
  }
}
export async function forwardWebsitePublicCampusContent(
  request: Request,
  path: readonly string[],
  options: PublicOptions,
): Promise<Response | undefined> {
  if (path[0] !== "public" || path[1] !== "content") return;
  const list = path.length === 3 && path[2] === "activities",
    image =
      path.length === 4 && path[2] === "media" && campusContentUuid(path[3]);
  if (request.method !== "GET" || (!list && !image)) return failure(404);
  const url = new URL(request.url);
  if (
    url.search ||
    url.hash ||
    [
      "x-tenant-id",
      "x-campus-id",
      "x-user-id",
      "x-actor-id",
      "x-member-id",
      "x-role",
      "x-roles",
      "x-campus-selection",
    ].some((h) => request.headers.has(h))
  )
    return failure(400);
  try {
    if (list)
      return json({ data: { activities: await publicActivities(options) } });
    const response = await publicRequest(
        "/public/content/media/" + path[3],
        options,
      ),
      mime = response.headers.get("content-type");
    if (!mime || !["image/png", "image/jpeg", "image/webp"].includes(mime))
      throw new PublicContentFailure(502);
    const bytes = await bounded(response, MAX_FILE);
    if (!bytes.length) throw new PublicContentFailure(502);
    return new Response(bytes as BodyInit, {
      headers: {
        "content-type": mime,
        "x-content-type-options": "nosniff",
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    return failure(error instanceof PublicContentFailure ? error.status : 503);
  }
}
