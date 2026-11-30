import { websiteCampusHeaders } from "../contracts/src/website-campus.ts";
import {
  communityRecord,
  communityUuid,
  parseCommunityPayload,
} from "../contracts/src/website-community.ts";
import { resolveWebsiteIdentity } from "../contracts/src/website-role.ts";
import {
  readWebsiteSession,
  clearWebsiteSessionCookies,
  websiteSameOrigin,
} from "../contracts/src/website-session.ts";
interface Options {
  origin?: string | undefined;
  publicOrigin?: string | undefined;
  publicRef?: string | undefined;
}
function json(data: unknown, status = 200, headers = new Headers()) {
  headers.set("content-type", "application/json; charset=utf-8");
  headers.set("cache-control", "private, no-store");
  return new Response(JSON.stringify(data), { status, headers });
}
function failure(status: number, headers?: Headers) {
  return json(
    {
      error: {
        code: "COMMUNITY_REQUEST_FAILED",
        message:
          status === 409
            ? "内容已更新，请刷新后再操作。"
            : status === 401
              ? "登录已失效，请重新登录。"
              : status === 403
                ? "当前账号没有这项权限。"
                : status === 413
                  ? "照片需为不超过 3 MB 的 PNG 文件。"
                  : status === 400
                    ? "填写内容不正确，请核对后重试。"
                    : "暂时无法完成，请稍后重试。",
      },
    },
    status,
    headers,
  );
}
function origin(value: string | undefined) {
  try {
    const u = new URL(value ?? "");
    return u.pathname === "/" &&
      !u.search &&
      !u.hash &&
      !u.username &&
      !u.password &&
      (u.protocol === "https:" ||
        (u.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname)))
      ? u
      : undefined;
  } catch {
    return;
  }
}
async function bounded(r: Request, max: number) {
  const reader = r.body?.getReader();
  if (!reader) return new Uint8Array();
  const parts: Uint8Array[] = [];
  let n = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      n += value.length;
      if (n > max) {
        await reader.cancel();
        return;
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(n);
  let at = 0;
  for (const part of parts) {
    bytes.set(part, at);
    at += part.length;
  }
  return bytes;
}
export async function forwardWebsiteCommunity(
  request: Request,
  path: readonly string[],
  options: Options,
  admin = false,
): Promise<Response | undefined> {
  const kind =
    admin && path[0] === "community"
      ? "admin"
      : !admin && path[0] === "public" && path[1] === "community"
        ? "public"
        : !admin && path[0] === "parent" && path[1] === "community"
          ? "parent"
          : undefined;
  if (!kind) return;
  const tail = path.slice(admin ? 1 : 2),
    method = request.method.toUpperCase(),
    u = new URL(request.url);
  const id = tail[1],
    photo = tail.length === 3 && tail[0] === "teachers" && communityUuid(id) && tail[2] === "photo";
  const list = !tail.length && method === "GET";
  const write =
    method === "POST" &&
    kind !== "public" &&
    ((tail.length === 2 && ["teachers", "reviews"].includes(tail[0] ?? "") && communityUuid(id)) ||
      (photo && kind === "admin") ||
      (kind === "parent" &&
        tail.length === 3 &&
        tail[0] === "reviews" &&
        communityUuid(id) &&
        tail[2] === "withdraw"));
  if (!list && !(photo && method === "GET" && kind !== "parent") && !write) return failure(404);
  if (
    (kind === "parent" && tail[0] === "teachers") ||
    u.search ||
    u.hash ||
    [
      "x-tenant-id",
      "x-campus-id",
      "x-actor-id",
      "x-role",
      "x-member-id",
      "x-user-id",
      "x-campus-selection",
    ].some((h) => request.headers.has(h))
  )
    return failure(400);
  if (method !== "GET" && !websiteSameOrigin(request)) return failure(403);
  const base = origin(kind === "public" ? options.publicOrigin : options.origin);
  if (!base) return failure(503);
  const token =
    kind === "public"
      ? undefined
      : readWebsiteSession(
          request.headers.get("cookie"),
          admin ? "student_care_admin_session" : "student_care_local_session",
        )?.token;
  const headers = new Headers(),
    responseHeaders = new Headers();
  if (kind !== "public") {
    if (!token) return failure(401);
    headers.set("authorization", "Bearer " + token);
    for (const [name, value] of Object.entries(websiteCampusHeaders(request.headers.get("cookie"))))
      headers.set(name, value);
    try {
      const me = await fetch(new URL("/me", base), {
        headers,
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      });
      if (me.status === 401) {
        clearWebsiteSessionCookies(responseHeaders, request.url);
        return failure(401, responseHeaders);
      }
      if (!me.ok) return failure(503);
      const body: unknown = await me.json();
      const identity = resolveWebsiteIdentity(communityRecord(body) ? body.data : undefined);
      if (identity?.role !== kind) return failure(403);
    } catch {
      return failure(503);
    }
  }
  const url = new URL("/" + kind + "/community" + (tail.length ? "/" + tail.join("/") : ""), base);
  if (kind === "public") {
    if (!options.publicRef || !/^[A-Za-z0-9._~-]{1,128}$/u.test(options.publicRef))
      return failure(503);
    url.searchParams.set("public_ref", options.publicRef);
  }
  let body: Uint8Array | undefined;
  if (method === "POST") {
    const max = photo ? 3145728 : 8192;
    if (Number(request.headers.get("content-length") ?? 0) > max) return failure(413);
    body = await bounded(request, max);
    if (!body) return failure(413);
    if (photo) {
      if (
        request.headers.get("content-type") !== "image/png" ||
        !/^[1-9]\d{0,8}$/u.test(request.headers.get("x-record-version") ?? "")
      )
        return failure(400);
      headers.set("content-type", "image/png");
      headers.set("x-record-version", request.headers.get("x-record-version")!);
    } else {
      if (!request.headers.get("content-type")?.startsWith("application/json")) return failure(400);
      try {
        if (!communityRecord(JSON.parse(new TextDecoder().decode(body)))) return failure(400);
      } catch {
        return failure(400);
      }
      headers.set("content-type", "application/json");
    }
  }
  try {
    const upstream = await fetch(url, {
      method,
      headers,
      ...(body ? { body: body as BodyInit } : {}),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (!upstream.ok) {
      if (upstream.status === 401) clearWebsiteSessionCookies(responseHeaders, request.url);
      return failure(
        [400, 401, 403, 404, 409, 413, 429].includes(upstream.status) ? upstream.status : 503,
        responseHeaders,
      );
    }
    if (photo && method === "GET") {
      if (!upstream.headers.get("content-type")?.startsWith("image/png")) return failure(502);
      const bytes = await upstream.arrayBuffer();
      if (bytes.byteLength > 3145728) return failure(502);
      return new Response(bytes, {
        headers: {
          "content-type": "image/png",
          "x-content-type-options": "nosniff",
          "cache-control": "no-store",
        },
      });
    }
    const payload: unknown = await upstream.json();
    if (!communityRecord(payload)) return failure(502);
    if (write)
      return communityRecord(payload.data) && payload.data.saved === true
        ? json({ data: { saved: true } }, upstream.status)
        : failure(502);
    const data = parseCommunityPayload(payload.data, kind);
    return data ? json({ data }) : failure(502);
  } catch {
    return failure(503);
  }
}
