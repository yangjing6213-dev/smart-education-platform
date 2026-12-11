import { CAMPUS_FILE_PART_BYTES, isCampusFileFolder, isCampusFileId } from "../contracts/src/campus-files.ts";
import { websiteCampusHeaders } from "../contracts/src/website-campus.ts";
import { readWebsiteSession, websiteSameOrigin } from "../contracts/src/website-session.ts";

function failure(status: number, error: string) {
  return Response.json({ error: { message: error } }, {
    status, headers: { "cache-control": "private, no-store" },
  });
}

async function boundedBody(request: Request, limit: number) {
  const claimed = request.headers.get("content-length");
  if (claimed !== null && (!/^\d+$/u.test(claimed) || Number(claimed) > limit)) throw new Error();
  const reader = request.body?.getReader();
  if (!reader) return;
  const bytes = new Uint8Array(limit);
  let offset = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) return offset ? bytes.subarray(0, offset) : undefined;
      if (offset + next.value.length > limit) {
        await reader.cancel();
        throw new Error();
      }
      bytes.set(next.value, offset);
      offset += next.value.length;
    }
  } finally {
    reader.releaseLock();
  }
}

export async function forwardWebsiteCampusFiles(request: Request, path: readonly string[], origin: string | undefined) {
  if (path[0] !== "content" || path[1] !== "files") return;
  const [folder, id, action, part] = path.slice(2);
  const method = request.method;
  const listing = path.length === 3 && ["GET", "POST"].includes(method);
  const download = path.length === 5 && (action === "file" || action === "text") && method === "GET";
  const edit = path.length === 4 && method === "PATCH";
  const finish = path.length === 5 && action === "finish" && method === "POST";
  const remove = path.length === 5 && action === "remove" && method === "POST";
  const uploadPart = path.length === 6 && action === "parts" && method === "POST" && /^(0|[1-9][0-9]{0,11})$/u.test(part ?? "");
  if (!isCampusFileFolder(folder) || (!listing && (!isCampusFileId(id) || !(download || edit || finish || remove || uploadPart))))
    return failure(404, "文件不存在。");
  if (new URL(request.url).search || (method !== "GET" && !websiteSameOrigin(request)))
    return failure(403, "请从当前网站打开文件管理。");
  const cookie = request.headers.get("cookie");
  const session = readWebsiteSession(cookie, "student_care_admin_session");
  if (!session) return failure(401, "请先登录机构账号。");
  if (!origin) return failure(503, "文件服务暂不可用。");

  const campus = request.headers.get("x-file-campus");
  if (method !== "GET" && !isCampusFileId(campus)) return failure(409, "请刷新后核对当前校区。");
  const expectsBody = method !== "GET" && !finish;
  const type = uploadPart ? "application/octet-stream" : "application/json";
  let body: Uint8Array | undefined;
  if (expectsBody) {
    if (request.headers.get("content-type") !== type) return failure(400, "请核对文件或填写内容。");
    try { body = await boundedBody(request, uploadPart ? CAMPUS_FILE_PART_BYTES : 8192); }
    catch { return failure(413, "本次传输的数据无法读取，请重试。"); }
    if (!body) return failure(400, "本次传输没有内容。");
  }
  try {
    const upstream = await fetch(new URL("/admin/" + path.join("/"), origin), {
      method,
      headers: {
        authorization: "Bearer " + session.token,
        ...websiteCampusHeaders(cookie),
        ...(campus ? { "x-file-campus": campus } : {}),
        ...(expectsBody ? { "content-type": type } : {}),
      },
      cache: "no-store",
      redirect: "error",
      signal: download ? request.signal : AbortSignal.any([request.signal, AbortSignal.timeout(12000)]),
      ...(body ? { body: body as BodyInit } : {}),
    });
    if (!upstream.ok) {
      if (upstream.status === 409) {
        const error = await upstream.json().catch(() => null);
        return failure(409, error?.error?.code === "CAMPUS_CHANGED"
          ? "校区已切换，请刷新后再操作。" : "文件状态已改变，请刷新后重试。");
      }
      void upstream.body?.cancel();
      switch (upstream.status) {
        case 400: return failure(400, "请核对文件或填写内容。");
        case 401: return failure(401, "登录已过期，请重新登录。");
        case 403: return failure(403, "当前账号不能操作此校区文件。");
        case 404: return failure(404, "文件不存在或已删除。");
        default: return failure(503, "文件暂时无法处理，请重试。");
      }
    }
    const responseHeaders = new Headers({
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    });
    if (download) {
      const mime = upstream.headers.get("content-type") ?? "";
      responseHeaders.set("content-type",
        ["image/png", "image/jpeg", "image/webp", "application/pdf", "text/plain", "text/plain; charset=utf-8"].includes(mime) ? mime : "application/octet-stream",
      );
      responseHeaders.set("content-security-policy", "default-src 'none'; sandbox; frame-ancestors 'self'");
      for (const key of ["content-length", "content-disposition"]) {
        const value = upstream.headers.get(key);
        if (value) responseHeaders.set(key, value);
      }
    } else responseHeaders.set("content-type", "application/json; charset=utf-8");
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch {
    return failure(503, "文件暂时无法处理，请重试。");
  }
}
