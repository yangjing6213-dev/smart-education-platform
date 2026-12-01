import {parseCampusStaffCatalog,parseStaffOperationCreate,parseStaffOperationRecord} from "../contracts/src/campus-staff-operations.ts";
import {governanceExact,governanceUuid,governanceVersion} from "../contracts/src/campus-governance.ts";
import { resolveWebsiteIdentity } from "../contracts/src/website-role.ts";
import {
  readWebsiteSession,
  clearWebsiteSessionCookies,
  websiteSameOrigin,
} from "../contracts/src/website-session.ts";
import { websiteCampusHeaders } from "../contracts/src/website-campus.ts";
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
function json(value: unknown, status = 200, headers = new Headers()) {
  headers.set("content-type", "application/json; charset=utf-8");
  headers.set("cache-control", "private, no-store");
  return new Response(JSON.stringify(value), { status, headers });
}
function failure(status: number, headers?: Headers) {
  return json(
    {
      error: {
        code: "STAFF_OPERATIONS_REQUEST_FAILED",
        message:
          status === 401
            ? "登录已失效，请重新登录。"
            : status === 403
              ? "当前账号没有这项权限。"
              : status === 409
                ? "资料状态已变化，请刷新确认。"
                : "资料暂不可用，请核对所选校区或稍后刷新重试。",
      },
    },
    status,
    headers,
  );
}
async function bounded(source: Request | Response, max: number): Promise<unknown> {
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
  return JSON.parse(new TextDecoder().decode(result));
}
export async function forwardWebsiteStaffOperations(
  request: Request,
  path: readonly string[],
  configuredOrigin: string | undefined,
): Promise<Response | undefined> {
  if (path[0] !== "staff-operations") return;
  const command=path.length===3&&governanceUuid(path[1])&&path[2]==="state",read=request.method==="GET";
  if(!(path.length===1||command))return failure(404);
  if(!(read&&path.length===1)&&request.method!=="POST")return failure(405);
  if(read&&command)return failure(405);
  const url=new URL(request.url);
  if(url.search||url.hash||["x-tenant-id","x-campus-id","x-user-id","x-actor-id","x-member-id","x-role","x-roles","x-campus-selection"].some(k=>request.headers.has(k)))return failure(400);
  if((!read||request.headers.has("origin"))&&!websiteSameOrigin(request))return failure(403);
  let input:unknown;
  if(!read){try{input=await bounded(request,16384);}catch{return failure(400);}
    if(command?!(governanceExact(input,["version","status","nextFollowUpDate","confirmed"])&&governanceVersion(input.version)&&typeof input.status==="string"&&input.status.length<=24&&(input.nextFollowUpDate===null||typeof input.nextFollowUpDate==="string"&&/^\d{4}-\d\d-\d\d$/u.test(input.nextFollowUpDate))&&input.confirmed===true):!parseStaffOperationCreate(input))return failure(400);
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
  const invoke = (path: string) =>
    fetch(new URL(path, base), {
      headers,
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
    if (resolveWebsiteIdentity(record(me) ? me.data : undefined)?.role !== "admin")
      return failure(403);
    const response=await fetch(new URL("/admin/"+path.join("/"),base),{headers:new Headers([...headers,...(read?[]:[["content-type","application/json"]] as [string,string][])]),method:request.method,...(read?{}:{body:JSON.stringify(input)}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
    if (!response.ok) {
      if (response.status === 401) clearWebsiteSessionCookies(responseHeaders, request.url);
      return failure(
        [400, 401, 403, 404, 409, 429].includes(response.status) ? response.status : 503,
        responseHeaders,
      );
    }
    const expected=read||command?200:201;if(response.status!==expected)return failure(502);
    const payload=await bounded(response,2097152),data=record(payload)?payload.data:undefined;
    const parsed=read?parseCampusStaffCatalog(data):parseStaffOperationRecord(data);
    if(!parsed)return failure(502);
    if(!read){const row=parseStaffOperationRecord(data);if(!row)return failure(502);if(command&&(!governanceExact(input,["version","status","nextFollowUpDate","confirmed"])||row.id!==path[1]||row.version!==Number(input.version)+1||row.status!==input.status))return failure(502);if(!command&&(!parseStaffOperationCreate(input)||row.id!==parseStaffOperationCreate(input)!.id||row.version!==1))return failure(502);}
    return json({data:parsed},expected,responseHeaders);
  } catch {
    return failure(503);
  }
}
