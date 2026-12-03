import {parsePlatformCatalog,parsePlatformTenant,parsePlatformCase,PLATFORM_PLANS,PLATFORM_CASE_CATEGORIES} from "../contracts/src/platform-operations.ts";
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
        code: "PLATFORM_OPERATIONS_REQUEST_FAILED",
        message:
          status === 401
            ? "登录已失效，请重新登录。"
            : status === 403
              ? "此功能仅供获授权的平台管理员使用。"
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
async function discardBody(source: Response) {
  try {
    await source.body?.cancel();
  } catch {
    // Local error responses intentionally do not expose upstream bodies.
  }
}
export async function forwardWebsitePlatformOperations(
  request: Request,
  path: readonly string[],
  configuredOrigin: string | undefined,
): Promise<Response | undefined> {
  if (path[0] !== "platform-operations") return;
  const access=path.length===2&&path[1]==="access",configure=path.length===3&&path[1]==="tenants"&&governanceUuid(path[2]),create=path.length===2&&path[1]==="support-cases",update=path.length===4&&path[1]==="support-cases"&&governanceUuid(path[2])&&path[3]==="state",read=request.method==="GET";
  if(!(path.length===1||access||configure||create||update))return failure(404);
  if(read?!(path.length===1||access):request.method!=="POST"||!(configure||create||update))return failure(405);
  const url=new URL(request.url);if(url.search||url.hash||["x-tenant-id","x-campus-id","x-user-id","x-actor-id","x-member-id","x-role","x-roles","x-campus-selection"].some(k=>request.headers.has(k)))return failure(400);
  if((!read||request.headers.has("origin"))&&!websiteSameOrigin(request))return failure(403);
  let input:unknown;if(!read){try{input=await bounded(request,16384);}catch{return failure(400);}
    const valid=configure?governanceExact(input,["version","plan","status","confirmed"])&&Number.isSafeInteger(input.version)&&(input.version as number)>=0&&Object.hasOwn(PLATFORM_PLANS,String(input.plan))&&["ACTIVE","SUSPENDED"].includes(String(input.status))&&input.confirmed===true:create?governanceExact(input,["id","tenantId","category","priority","confirmed"])&&governanceUuid(input.id)&&governanceUuid(input.tenantId)&&Object.hasOwn(PLATFORM_CASE_CATEGORIES,String(input.category))&&["NORMAL","HIGH"].includes(String(input.priority))&&input.confirmed===true:governanceExact(input,["version","status","confirmed"])&&governanceVersion(input.version)&&["IN_PROGRESS","CLOSED"].includes(String(input.status))&&input.confirmed===true;
    if(!valid)return failure(400);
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
      await discardBody(identity);
      clearWebsiteSessionCookies(responseHeaders, request.url);
      return failure(401, responseHeaders);
    }
    if (!identity.ok) {
      await discardBody(identity);
      return failure(503);
    }
    const me = await bounded(identity, 262144);
    if (resolveWebsiteIdentity(record(me) ? me.data : undefined)?.role !== "admin")
      return failure(403);
    const response=await fetch(new URL("/admin/"+path.join("/"),base),{headers:new Headers([...headers,...(read?[]:[["content-type","application/json"]] as [string,string][])]),method:request.method,...(read?{}:{body:JSON.stringify(input)}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
    if (!response.ok) {
      await discardBody(response);
      if (response.status === 401) clearWebsiteSessionCookies(responseHeaders, request.url);
      return failure(
        [400, 401, 403, 404, 409, 429].includes(response.status) ? response.status : 503,
        responseHeaders,
      );
    }
    const expected=create?201:200;if(response.status!==expected){await discardBody(response);return failure(502);}
    const payload=await bounded(response,2097152),data=record(payload)?payload.data:undefined;
    if(access){if(!governanceExact(data,["enabled"])||typeof data.enabled!=="boolean")return failure(502);return json({data},200,responseHeaders);}
    const parsed=read?parsePlatformCatalog(data):configure?parsePlatformTenant(data):parsePlatformCase(data);if(!parsed)return failure(502);
    if(!read){if(!record(input)||!("version" in parsed)||parsed.version!==(create?1:Number(input.version)+1)||!("id" in parsed)||parsed.id!==(create?input.id:path[2]))return failure(502);}
    return json({data:parsed},expected,responseHeaders);
  } catch {
    return failure(503);
  }
}
