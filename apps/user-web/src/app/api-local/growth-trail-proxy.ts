import {
  readWebsiteSession,
  websiteSameOrigin,
  clearWebsiteSessionCookies,
} from "../../../../../packages/contracts/src/website-session.ts";
import { websiteCampusHeaders } from "../../../../../packages/contracts/src/website-campus.ts";
import { CAMPUS_FILE_PART_BYTES } from "../../../../../packages/contracts/src/campus-files.ts";
import {
  trailActions,
  trailId,
  parseTrailCommand,
  TRAIL_MEDIA,
  trailRecord,
} from "../../../../../packages/contracts/src/growth-trail.ts";
import { validTrailResult } from "../../../../../packages/contracts/src/growth-trail-client.ts";

const headers = () =>
  new Headers({
    "cache-control": "private, no-store",
    "x-content-type-options": "nosniff",
    "cross-origin-resource-policy": "same-origin",
  });
const fail = (status: number, code = "GROWTH_TRAIL_UNAVAILABLE", h = headers()) =>
  Response.json({ error: { code } }, { status, headers: h });

async function bounded(source: Request | Response, limit: number) {
  const size = Number(source.headers.get("content-length"));
  if (size > limit) throw new RangeError();
  const reader = source.body?.getReader();
  if (!reader) throw new Error();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      length += part.value.byteLength;
      if (length > limit) {
        await reader.cancel();
        throw new RangeError();
      }
      chunks.push(part.value);
    }
  } finally {
    reader.releaseLock();
  }
  const result = new Uint8Array(length);
  let i = 0;
  for (const bytes of chunks) {
    result.set(bytes, i);
    i += bytes.byteLength;
  }
  return result;
}
const decode = (bytes: Uint8Array): unknown =>
  JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));

export async function forwardTrail(
  req: Request,
  path: readonly string[],
  base: URL | undefined,
  adminOnly = false,
): Promise<Response> {
  if (!base) return fail(503);
  const [, action, id, suffix, index] = path;
  const command =
    path.length === 2 && req.method === "POST" ? trailActions.find((k) => k === action) : undefined;
  const isFile = action === "media" && trailId(id);
  const download = isFile && path.length === 3 && req.method === "GET";
  const upload =
    isFile &&
    path.length === 5 &&
    suffix === "parts" &&
    /^(0|[1-9]\d{0,10})$/u.test(index ?? "") &&
    req.method === "POST";
  if (path[0] !== "growth-trail" || !(command || download || upload)) return fail(404);
  if (adminOnly && !download && command !== "feed" && command !== "detail") return fail(404);
  if (
    new URL(req.url).search ||
    [
      "x-tenant-id",
      "x-campus-id",
      "x-actor-id",
      "x-identity-id",
      "x-user-id",
      "x-role",
      "x-roles",
      "x-member-id",
      "x-campus-selection",
    ].some((k) => req.headers.has(k))
  )
    return fail(400);
  if ((!download || req.headers.has("origin")) && !websiteSameOrigin(req)) return fail(403);
  if (req.headers.get("sec-fetch-site") === "cross-site") return fail(403);
  const cookie = req.headers.get("cookie"),
    session = readWebsiteSession(
      cookie,
      adminOnly ? "student_care_admin_session" : "student_care_local_session",
    );
  if (!session) return fail(401);
  const h = new Headers({
    authorization: "Bearer " + session.token,
    ...websiteCampusHeaders(cookie),
  });
  const init: RequestInit = {
    method: req.method,
    headers: h,
    redirect: "error",
    cache: "no-store",
    signal: download ? req.signal : AbortSignal.timeout(30000),
  };
  if (download) {
    const range = req.headers.get("range");
    if (range !== null) {
      if (!/^bytes=(?:\d+-\d*|-\d+)$/u.test(range)) return fail(416);
      h.set("range", range);
    }
  } else {
    const mime = req.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
    if (mime !== (upload ? "application/octet-stream" : "application/json")) return fail(415);
    try {
      const bytes = await bounded(req, upload ? CAMPUS_FILE_PART_BYTES : 65536);
      if (!bytes.length || (command && !parseTrailCommand(command, decode(bytes))))
        return fail(400);
      h.set("content-type", mime);
      init.body = bytes;
    } catch (e) {
      return fail(e instanceof RangeError ? 413 : 400);
    }
  }
  try {
    const r = await fetch(new URL("/" + path.join("/"), base), init);
    const responseHeaders = headers();
    if (!r.ok) {
      if (r.status === 401) clearWebsiteSessionCookies(responseHeaders, req.url);
      const data = await bounded(r, 8192)
        .then(decode)
        .catch(() => null);
      const code =
        trailRecord(data) &&
        trailRecord(data.error) &&
        typeof data.error.code === "string" &&
        ["WORK_LIMIT","WORK_CHANGED","WORK_LOCKED","WORK_PAUSED","WORK_REVISIONS","WORK_VIDEO","WORK_COLLECTED","SCOPE_CHANGED", "AUDIENCE_CHANGED", "MEDIA_UNAVAILABLE", "MEDIA_NOT_CONFIGURED", "INVALID_MEDIA"].includes(
          data.error.code,
        )
          ? data.error.code
          : undefined;
      return fail(
        [400, 401, 403, 404, 409, 413, 415, 416, 429, 503].includes(r.status) ? r.status : 502,
        code,
        responseHeaders,
      );
    }
    if (download) {
      const type = r.headers.get("content-type"),
        cr = r.headers.get("content-range");
      if (
        !TRAIL_MEDIA.some((v) => v === type) ||
        ![200, 206].includes(r.status) ||
        !r.body ||
        (r.status === 206 && !/^bytes \d+-\d+\/\d+$/u.test(cr ?? ""))
      ) {
        await r.body?.cancel();
        return fail(502);
      }
      responseHeaders.set("content-security-policy", "default-src 'none'; sandbox");
      for (const name of ["content-type", "content-length", "content-range", "accept-ranges"]) {
        const value = r.headers.get(name);
        if (value) responseHeaders.set(name, value);
      }
      return new Response(r.body, { status: r.status, headers: responseHeaders });
    }
    const result = decode(await bounded(r, 2 * 1024 * 1024));
    if (!trailRecord(result) || !trailRecord(result.data)) return fail(502);
    if (
      command
        ? !validTrailResult(command, result.data)
        : !Number.isSafeInteger(result.data.received)
    )
      return fail(502);
    if (adminOnly && command === "feed" && result.data.role !== "admin") return fail(403);
    return Response.json({ data: result.data }, { headers: responseHeaders });
  } catch {
    return fail(502);
  }
}
