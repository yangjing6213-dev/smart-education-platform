import { STAFF_CREDENTIAL_IMAGE_BYTES } from "../contracts/src/staff-credentials.ts";
import {
  parseStaffCredentialCreate,
  parseStaffCredentialEdit,
  parseStaffCredentialProjection,
} from "../contracts/src/staff-credentials.ts";
import { parseWorkbenchDraftDiscard } from "../contracts/src/workbench-draft.ts";
import { resolveWebsiteIdentity } from "../contracts/src/website-role.ts";
import {
  readWebsiteSession,
  clearWebsiteSessionCookies,
  websiteSameOrigin,
} from "../contracts/src/website-session.ts";
import { websiteCampusHeaders } from "../contracts/src/website-campus.ts";
const MAX_PHOTO_BYTES = STAFF_CREDENTIAL_IMAGE_BYTES;
const PHOTO_TYPES = ["image/png", "image/jpeg", "image/webp"];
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
        code: "STAFF_CREDENTIAL_REQUEST_FAILED",
        message:
          status === 401
            ? "登录已失效，请重新登录。"
            : status === 403
              ? "当前账号没有这项权限。"
              : status === 413 ? "证照照片不能超过 10 MB。"
              : status === 409
                ? "证照已更新或同类材料已存在，请刷新确认。"
                : "资格材料暂时无法处理，请刷新后重试。",
      },
    },
    status,
    headers,
  );
}
async function boundedBytes(source: Request | Response, max: number): Promise<Uint8Array> {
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
  return result;
}
async function bounded(source: Request | Response, max: number): Promise<unknown> {
  return JSON.parse(new TextDecoder().decode(await boundedBytes(source, max)));
}
export async function forwardWebsiteStaffCredentials(
  request: Request,
  path: readonly string[],
  configuredOrigin: string | undefined,
): Promise<Response | undefined> {
  if (path[0] !== "staff-credentials") return;
  const tail = path.slice(1),
    method = request.method.toUpperCase(),
    url = new URL(request.url),
    list = method === "GET" && tail.length === 0,
    create = method === "POST" && tail.length === 0,
    edit = method === "POST" && tail.length === 2 && uuid(tail[0]) && tail[1] === "edit",
    photo = tail.length === 2 && uuid(tail[0]) && tail[1] === "photo" && (method === "GET" || method === "POST"),
    uploadPhoto = photo && method === "POST",
    createWithPhoto = create && PHOTO_TYPES.includes(request.headers.get("content-type") ?? "");
  const voiding = method === "POST" && tail.length === 2 && uuid(tail[0]) && tail[1] === "void";
  if (!list && !create && !edit && !photo && !voiding) return failure(404);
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
  if (create || edit || voiding) {
    if (!createWithPhoto && !request.headers.get("content-type")?.startsWith("application/json")) return failure(400);
    try {
      const metadata = request.headers.get("x-credential-draft") ?? "";
      if (createWithPhoto && metadata.length > 512) return failure(400);
      const raw: unknown = createWithPhoto ? JSON.parse(metadata) : await bounded(request, 16384);
      const discardVersion = voiding ? parseWorkbenchDraftDiscard(raw) : null;
      input = voiding ? (discardVersion === null ? null : { discard: true, version: discardVersion })
        : create ? parseStaffCredentialCreate(raw) : parseStaffCredentialEdit(raw);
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
  const session = readWebsiteSession(request.headers.get("cookie"), "student_care_admin_session");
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
    if (resolveWebsiteIdentity(record(me) ? me.data : undefined)?.role !== "admin")
      return failure(403);
    let photoBytes: Uint8Array | undefined;
    let photoVersion = 0;
    if (uploadPhoto || createWithPhoto) {
      const mime = request.headers.get("content-type") ?? "";
      const revision = request.headers.get("x-photo-version") ?? "";
      if (!PHOTO_TYPES.includes(mime) ||
        (uploadPhoto && (!/^[1-9][0-9]{0,9}$/u.test(revision) || Number(revision) >= 2147483647)))
        return failure(400);
      if (Number(request.headers.get("content-length")) > MAX_PHOTO_BYTES) return failure(413);
      try { photoBytes = await boundedBytes(request, MAX_PHOTO_BYTES); }
      catch { return failure(413); }
      if (!photoBytes.byteLength) return failure(400);
      photoVersion = Number(revision);
      headers.set("content-type", mime);
      if (createWithPhoto) headers.set("x-credential-draft", JSON.stringify(input));
      else headers.set("x-photo-version", revision);
    } else if (input) headers.set("content-type", "application/json");
    const upstream = await invoke(
      "/admin/staff-credentials" + (tail.length ? "/" + tail.join("/") : ""),
      { method, ...(photoBytes ? { body: photoBytes as BodyInit } : input ? { body: JSON.stringify(input) } : {}) },
    );
    if (!upstream.ok) {
      if (upstream.status === 401) clearWebsiteSessionCookies(responseHeaders, request.url);
      return failure(
        [400, 401, 403, 404, 408, 409, 413, 429].includes(upstream.status) ? upstream.status : 503,
        responseHeaders,
      );
    }
    if (upstream.status !== (create ? 201 : 200)) return failure(502);
    if (photo && !uploadPhoto) {
      const mime = upstream.headers.get("content-type") ?? "";
      if (!PHOTO_TYPES.includes(mime)) return failure(502);
      const file = await boundedBytes(upstream, MAX_PHOTO_BYTES);
      if (!file.byteLength) return failure(502);
      return new Response(file as BodyInit, { headers: {
        "content-type": mime, "cache-control": "private, no-store",
        "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox",
      } });
    }
    const payload = await bounded(upstream, 4194304),
      parsed = parseStaffCredentialProjection(record(payload) ? payload.data : undefined);
    if (!parsed) return failure(502);
    if (create) {
      const draft = parseStaffCredentialCreate(input)!;
      const row = parsed.records.find(
        (r) => r.staffId === draft.staffId && r.category === draft.category,
      );
      if (
        !row ||
        row.version !== (createWithPhoto ? 2 : 1) ||
        row.issueDate !== draft.issueDate ||
        row.expiryDate !== draft.expiryDate ||
        row.responsibleRole !== draft.responsibleRole
      )
        return failure(502);
    }
    if (uploadPhoto && parsed.records.find((row) => row.id === tail[0])?.version !== photoVersion + 1) return failure(502);
    if (voiding && parsed.records.some(row => row.id === tail[0])) return failure(502);
    if (edit) {
      const edit = parseStaffCredentialEdit(input)!,
        row = parsed.records.find((r) => r.id === tail[0]);
      if (
        !row ||
        row.version !== edit.version + 1 ||
        row.issueDate !== edit.issueDate ||
        row.expiryDate !== edit.expiryDate ||
        row.responsibleRole !== edit.responsibleRole
      )
        return failure(502);
    }
    return json({ data: parsed }, upstream.status, responseHeaders);
  } catch {
    return failure(503);
  }
}
