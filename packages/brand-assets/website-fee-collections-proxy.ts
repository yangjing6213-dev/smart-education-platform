import {
  FEE_COLLECTION_LIMIT,
  FEE_COLLECTION_UUID,
  FEE_ISSUE_BODY_BYTES,
  parseAdminFeeCollections,
  parseFeeRegistration,
  parseFeeCode,
  parseParentFeeCollections,
} from "../contracts/src/fee-collections.ts";
import { websiteCampusHeaders } from "../contracts/src/website-campus.ts";
import { clearWebsiteSessionCookies, readWebsiteSession, websiteSameOrigin } from "../contracts/src/website-session.ts";

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function output(body: unknown, status: number, headers = new Headers()) {
  headers.set("cache-control", "private, no-store");
  headers.set("content-type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(body), { status, headers });
}

function failure(status: number, headers?: Headers) {
  return output({ error: { code: "FEE_COLLECTION_REQUEST_FAILED", message:
    status === 401 ? "请重新登录。" :
    status === 403 ? "当前账号无权办理这项费用。" :
    status === 413 ? "提交内容过大，请缩小收款码图片或分批提交。" :
    status === 409 ? "费用状态已变化，请刷新后核对。" :
    "暂时无法处理该费用，请核对范围后重试。",
  } }, status, headers);
}

async function readText(source: Request | Response): Promise<string> {
  const reader = source.body?.getReader();
  if (!reader) throw new Error();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0, result = "";
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) return result + decoder.decode();
      size += next.value.byteLength;
      if (size > FEE_ISSUE_BODY_BYTES) {
        await reader.cancel();
        throw new RangeError("Fee collection message too large");
      }
      result += decoder.decode(next.value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

export async function forwardWebsiteFeeCollections(
  request: Request, path: readonly string[], origin: string | undefined, admin = false,
): Promise<Response | undefined> {
  const route = admin ? ["admin", ...path] : path;
  if (route[0] !== (admin ? "admin" : "parent") || route[1] !== "fees" || route.length < 3) return;
  const method = request.method;
  const collections = route.length === 3 && route[2] === "collections";
  const id = route.length === 4 && FEE_COLLECTION_UUID.test(route[2] ?? "");
  const code = !admin && id && route[3] === "collection-code" && method === "GET";
  const confirm = !admin && id && route[3] === "confirm" && method === "POST";
  const list = collections && method === "GET";
  const issue = admin && collections && method === "POST";
  const settle = admin && id && route[3] === "settlement" && method === "POST";
  if (!code && !confirm && !list && !issue && !settle) return;
  let expected: ReturnType<typeof parseFeeRegistration> = null;
  const url = new URL(request.url);
  if (url.search || url.hash || [
    "x-actor-id", "x-user-id", "x-role", "x-roles", "x-tenant-id", "x-campus-id", "x-campus-selection", "x-student-id", "x-member-id",
  ].some(key => request.headers.has(key))) return failure(400);
  if (method === "POST" && !websiteSameOrigin(request)) return failure(403);
  let base: URL;
  try {
    base = new URL(origin ?? "");
    if (base.pathname !== "/" || base.search || base.hash || base.username || base.password ||
      !(base.protocol === "https:" || (base.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(base.hostname))))
      return failure(503);
  } catch {
    return failure(503);
  }

  const cookie = request.headers.get("cookie");
  const session = readWebsiteSession(cookie, admin ? "student_care_admin_session" : "student_care_local_session");
  if (!session) return failure(401);
  const headers = new Headers({
    "accept": "application/json",
    "authorization": "Bearer " + session.token,
    ...websiteCampusHeaders(cookie),
  });
  let body: string | undefined;
  if (method === "POST") {
    if (!request.headers.get("content-type")?.startsWith("application/json")) return failure(400);
    try {
      body = await readText(request);
      const input: unknown = JSON.parse(body);
      if (!record(input)) return failure(400);
      if (settle) {
        expected = parseFeeRegistration(input);
        if (!expected) return failure(400);
        body = JSON.stringify(expected);
      }
      headers.set("content-type", "application/json");
    } catch (error) {
      return failure(error instanceof RangeError ? 413 : 400);
    }
  }
  try {
    const result = await fetch(new URL("/" + route.join("/"), base), {
      method, headers, ...(body === undefined ? {} : { body }), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12000),
    });
    if (!result.ok) {
      void result.body?.cancel().catch(() => {});
      if (list && result.status === 404) return output({ data: admin ? null : [] }, 200);
      const responseHeaders = new Headers();
      if (result.status === 401) clearWebsiteSessionCookies(responseHeaders, request.url);
      return failure([400,401,403,404,409,413,503].includes(result.status) ? result.status : 502, responseHeaders);
    }
    const payload: unknown = JSON.parse(await readText(result));
    if (!record(payload)) return failure(502);
    const value = payload.data;
    let data: unknown;
    if (settle && expected && record(value) && value.id === route[2]?.toLowerCase() &&
      value.version === expected.expected_version + 1 && value.status === (expected.action === "CORRECT" ? "AVAILABLE" : "PAID"))
      data = { id: value.id, version: value.version, status: value.status };
    else if (code) data = parseFeeCode(value);
    else if (confirm && record(value) && value.confirmed === true) data = { confirmed: true };
    else if (issue && record(value) && typeof value.count === "number" &&
      Number.isInteger(value.count) && value.count > 0 && value.count <= FEE_COLLECTION_LIMIT) data = { count: value.count };
    else if (list && admin && record(value) && typeof value.campus_id === "string" && FEE_COLLECTION_UUID.test(value.campus_id)) {
      const options = parseAdminFeeCollections(value);
      if (options) data = { ...options, campus_id: value.campus_id };
    } else if (list && !admin) data = parseParentFeeCollections(value);
    if (data === null || data === undefined) return failure(502);
    return output({ data }, issue ? 201 : 200);
  } catch {
    return failure(503);
  }
}
