import {
  ORGANIZATION_LOGO_MAX_BYTES,
  isOrganizationLogoMime,
  organizationLogoFileMime,
} from "../contracts/src/organization-logo.ts";
import {
  platformOwnerSessionCookie,
  readPlatformOwnerSession,
  readWebsiteSession,
  websiteSameOrigin,
} from "../contracts/src/website-session.ts";
import {
  websiteOrganization,
  WEBSITE_ORGANIZATION_COOKIE,
  websiteCampusCookie,
} from "../contracts/src/website-campus.ts";

export const organizationId =
  /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/iu;
const slug = /^[a-z0-9][a-z0-9-]{0,62}$/u;
const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const msg: Record<string, string> = {
  UNAUTHENTICATED: "请先登录账号。",
  FORBIDDEN: "当前账号无权执行这项操作。",
  NOT_FOUND: "没有找到对应的机构或记录。",
  INVALID_INPUT: "请检查填写的内容。",
  INVALID_LOGO: "图片无法读取，请选择有效的 PNG、JPG 或 WebP 文件。",
  LOGO_TOO_LARGE: "Logo 文件不能超过 512 KB。",
  INVALID_CREDENTIAL: "凭证无效或已失效，请核对后重试。",
  CODE_USED: "授权码已兑换，请刷新授权记录。",
  INVITE_USED: "该邀请已使用，请登录已绑定的账号。",
  ORGANIZATION_SUSPENDED: "该机构服务已暂停，请联系产品方。",
  ORGANIZATION_REVOKED: "该机构授权已撤销，请联系产品方重新授权。",
  ORGANIZATION_REQUIRED: "请先选择所在机构。",
  ORGANIZATION_CONTEXT_CHANGED: "机构已切换。请返回工作台，在当前机构重新打开页面。",
  ORGANIZATION_CHANGED: "机构已切换，请重新打开当前页面。",
  ORGANIZATION_SELECTION_REQUIRED: "请先选择机构。",
  ORGANIZATION_RELOGIN_REQUIRED: "此机构的账号权限已变更，切换前请重新登录。当前机构仍可使用。",
  ORGANIZATION_MEMBERSHIP_REQUIRED: "请先接受机构邀请。",
  ORGANIZATION_EXPIRED: "机构授权已到期，请联系机构管理员。",
  ORGANIZATION_UNACTIVATED: "该机构尚未开通服务。",
  FEATURE_DISABLED: "机构当前未开通此功能。",
  INVALID_STATE: "机构当前状态不支持此操作。",
  REQUEST_CONFLICT: "资料已变化，请刷新后重试。",
  SLUG_TAKEN: "机构网址标识已被使用。",
  ACCOUNT_UNAVAILABLE: "该账号暂不可用，请使用已有账号登录或更换注册信息。",
  RATE_LIMITED: "操作过于频繁，请稍后再试。",
  SERVICE_UNAVAILABLE: "暂时无法读取服务，请稍后重试。",
  PUBLIC_ENTRY_UNCONFIGURED: "请通过所在机构提供的专属入口访问。",
  WECHAT_CODE_UNAVAILABLE: "当前未配置正式微信小程序码。",
};
function response(data: unknown, status = 200, headers = new Headers()) {
  headers.set("cache-control", "no-store");
  headers.set("referrer-policy", "no-referrer");
  headers.set("x-content-type-options", "nosniff");
  return Response.json(data, { status, headers });
}
function failure(status: number, code: string) {
  return response({ error: { code, message: msg[code] ?? msg.SERVICE_UNAVAILABLE } }, status);
}

export function organizationCookie(id: string | null, url: string) {
  return (
    WEBSITE_ORGANIZATION_COOKIE +
    "=" +
    (id ?? "") +
    "; Path=/; HttpOnly; SameSite=Lax" +
    (id ? "" : "; Max-Age=0") +
    (new URL(url).protocol === "https:" ? "; Secure" : "")
  );
}

// Every existing business proxy already builds its upstream scope from this server-side request.
// Pin the browser document's organization, including while its first selection cookie is being set.
export function scopeWebsiteRequest(request: Request): Request | Response {
  const pinned = request.headers.get("x-organization-selection");
  if (pinned === null) return request;
  const cookie = request.headers.get("cookie") ?? "";
  if (!organizationId.test(pinned)) return failure(400, "INVALID_INPUT");
  const current = websiteOrganization(cookie);
  if (current && current !== pinned) {
    const result = failure(409, "ORGANIZATION_CONTEXT_CHANGED");
    result.headers.set("x-organization-changed", "1");
    return result;
  }
  if (current === pinned) return request;
  const headers = new Headers(request.headers);
  const rest = cookie
    .split(";")
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith(WEBSITE_ORGANIZATION_COOKIE + "="));
  headers.set("cookie", [...rest, WEBSITE_ORGANIZATION_COOKIE + "=" + pinned].join("; "));
  // Next wraps incoming requests. Node's Request constructor can only copy its own native instance.
  const init: RequestInit & { duplex?: "half" } = {
    method: request.method,
    headers,
    signal: request.signal,
  };
  if (request.method !== "GET" && request.method !== "HEAD" && request.body !== null) {
    init.body = request.body;
    init.duplex = "half";
  }
  return new Request(request.url, init);
}

const fields = {
  org: ["id", "name", "slug", "role", "publicRef", "status", "endsAt", "contact"],
  brand: ["name", "logo", "color", "phone", "address", "hero", "shareText"],
  status: [
    "id",
    "organizationId",
    "slug",
    "name",
    "publicRef",
    "status",
    "plan",
    "features",
    "startsAt",
    "endsAt",
    "remainingDays",
    "contact",
    "version",
    "generation",
    "canIssueInitialInvite",
  ],
  code: [
    "id",
    "organizationId",
    "kind",
    "status",
    "days",
    "redeemBy",
    "features",
    "createdAt",
    "createdBy",
    "redeemedAt",
  ],
  invite: [
    "id",
    "organizationId",
    "role",
    "status",
    "createdAt",
    "expiresAt",
    "createdBy",
    "usedAt",
  ],
  history: [
    "id",
    "action",
    "result",
    "createdAt",
    "actorId",
    "requestId",
    "reason",
    "before",
    "after",
  ],
};
function pick(row: unknown, keys: readonly string[]) {
  const out: Record<string, unknown> = {};
  if (object(row)) for (const key of keys) if (key in row) out[key] = row[key];
  return out;
}
function project(path: readonly string[], method: string, data: unknown) {
  const op = path.at(-1);
  if (method === "GET" && (op === "invites" || op === "codes")) {
    if (!Array.isArray(data)) throw new Error("Invalid list");
    return data.map((row) => ({
      ...pick(row, op === "codes" ? fields.code : fields.invite),
      suffix: object(row) && typeof row.suffix === "string" ? row.suffix.slice(-4) : "",
    }));
  }
  if (method === "GET" && op === "history") {
    if (!Array.isArray(data)) throw new Error("Invalid history");
    return data.map((row) => {
      const event = pick(row, fields.history);
      for (const key of ["before", "after"])
        event[key] = object(event[key])
          ? pick(event[key], [
              "status",
              "plan",
              "features",
              "startsAt",
              "endsAt",
              "generation",
              "version",
              "kind",
              "days",
              "redeemBy",
              "expiresAt",
              "role",
            ])
          : null;
      return event;
    });
  }
  if (method === "POST" && (op === "codes" || op === "invites"))
    return pick(data, ["id", op === "codes" ? "code" : "token", "replayed"]);
  if (op === "organizations") {
    if (method === "POST") return pick(data, fields.org);
    if (!Array.isArray(data)) throw new Error("Invalid organizations");
    return data.map((row) => pick(row, fields.org));
  }
  if (!object(data)) throw new Error("Invalid response");
  if (op === "context") {
    if (!Array.isArray(data.organizations) || typeof data.owner !== "boolean")
      throw new Error("Invalid context");
    return {
      owner: data.owner,
      organizations: data.organizations.map((row) => pick(row, fields.org)),
      selectedId: data.selectedId ?? null,
    };
  }
  if (op === "accept") return pick(data, ["organizationId", "userId"]);
  if (op === "select") return pick(data, ["selectedId"]);
  if (op === "void") return pick(data, ["id", "status"]);
  if (path[1] === "brand") return pick(data, fields.brand);
  if (op === "entry-code") {
    if (method === "GET") return pick(data, ["page", "scene", "path", "officialCodeAvailable"]);
    const image = data.imageBase64;
    if (
      typeof image !== "string" ||
      image.length > 4 * 1024 * 1024 ||
      !/^[a-zA-Z0-9+/]+=*$/u.test(image) ||
      !(
        (data.mimeType === "image/png" && image.startsWith("iVBORw0KGgo")) ||
        (data.mimeType === "image/jpeg" && image.startsWith("/9j/"))
      )
    )
      throw new Error("Invalid Mini code image");
    return { mimeType: data.mimeType, imageBase64: image };
  }
  if (path[1] === "public" || path[1] === "public-ref" || op === "public-entry")
    return {
      ...pick(data, ["id", "slug", "name", "publicRef", "available", "requiresSelection"]),
      brand: pick(data.brand, fields.brand),
    };
  return { ...pick(data, fields.status), brand: pick(data.brand, fields.brand) };
}

function allowed(path: readonly string[], method: string, admin: boolean) {
  if (path[0] !== "licensing" || !["GET", "POST"].includes(method)) return false;
  const part = path.slice(1);
  if (part.length === 1)
    return method === "GET"
      ? ["context", "status", "history", "public-entry", "entry-code"].includes(part[0]!)
      : ["select", "redeem", "brand", "entry-code"].includes(part[0]!);
  if (part.length === 2 && part[0] === "public-ref")
    return method === "GET" && /^[A-Za-z0-9._~-]{1,128}$/u.test(part[1]!);
  if (part.length === 2 && part[0] === "public") return method === "GET" && slug.test(part[1]!);
  if (part.length === 3 && part[0] === "public-logo")
    return method === "GET" && slug.test(part[1]!) && !!organizationLogoFileMime(part[2]!);
  if (part.length === 2 && part[0] === "brand" && part[1] === "logo")
    return admin && method === "POST";
  if (part.length === 2 && part[0] === "invites" && part[1] === "accept") return method === "POST";
  if (!admin || part[0] !== "owner") return false;
  if (part.length === 2 && part[1] === "context") return method === "GET";
  if (part.length === 2 && ["login", "logout"].includes(part[1]!)) return method === "POST";
  if (part[1] !== "organizations") return false;
  if (part.length === 2) return true;
  if (!organizationId.test(part[2] ?? "")) return false;
  if (part.length === 3) return method === "GET";
  if (part.length === 4)
    return (
      ["codes", "invites"].includes(part[3]!) ||
      part[3] === "entry-code" ||
      (part[3] === "history" && method === "GET") ||
      (part[3] === "state" && method === "POST")
    );
  return (
    method === "POST" &&
    part.length === 6 &&
    ["codes", "invites"].includes(part[3]!) &&
    organizationId.test(part[4]!) &&
    part[5] === "void"
  );
}
// Both uploads and image reads have an independent limit, including streamed bodies.
async function readBoundedBody(message: Request | Response, limit: number) {
  const reader = message.body?.getReader();
  if (!reader) return undefined;
  if (Number(message.headers.get("content-length")) > limit) {
    await reader.cancel();
    return undefined;
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return undefined;
    }
    chunks.push(chunk.value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes.buffer;
}

export async function forwardLicensing(
  request: Request,
  path: readonly string[],
  origin: URL | undefined,
  admin: boolean,
  transport: typeof fetch = fetch,
): Promise<Response | undefined> {
  if (!Array.isArray(path) || path[0] !== "licensing") return;
  if (request.headers.has("x-campus-selection")) return failure(400, "INVALID_INPUT");
  const method = request.method;
  if (!allowed(path, method, admin)) return failure(404, "NOT_FOUND");
  if (
    method !== "GET" &&
    (!websiteSameOrigin(request) || request.headers.get("sec-fetch-site") === "cross-site")
  )
    return failure(403, "FORBIDDEN");
  const incoming = new URL(request.url);
  if (
    incoming.search &&
    !(
      method === "GET" &&
      path.length === 3 &&
      path[1] === "owner" &&
      [...incoming.searchParams.keys()].join(",") === "q" &&
      (incoming.searchParams.get("q") ?? "").length <= 120
    )
  )
    return failure(400, "INVALID_INPUT");
  const logoUpload = path[1] === "brand" && path[2] === "logo";
  const logoType = path[1] === "public-logo" ? organizationLogoFileMime(path[3]!) : undefined;
  const publicRoute = !!logoType || ["public", "public-ref", "public-entry"].includes(path[1] ?? "");
  const platformRoute = path[1] === "owner";
  const platformLogin = platformRoute && path[2] === "login";
  const platformLogout = platformRoute && path[2] === "logout";
  const cookie = request.headers.get("cookie");
  const token = platformRoute
    ? readPlatformOwnerSession(cookie)
    : readWebsiteSession(cookie, admin ? "student_care_admin_session" : "student_care_local_session")?.token;
  const accepting = path.join("/") === "licensing/invites/accept";
  if (platformLogout && !token) {
    const headers = new Headers({ "set-cookie": platformOwnerSessionCookie("", request.url) });
    return response({ data: { logged_out: true } }, 200, headers);
  }
  if (!publicRoute && !accepting && !platformLogin && !token) return failure(401, "UNAUTHENTICATED");
  if (!origin) return failure(503, "SERVICE_UNAVAILABLE");
  const headers = new Headers({ accept: logoType ?? "application/json" });
  if (!publicRoute && !platformLogin && token) headers.set("authorization", "Bearer " + token);
  const selection = websiteOrganization(request.headers.get("cookie"));
  if (selection && ["status", "history", "redeem", "brand"].includes(path[1] ?? ""))
    headers.set("x-organization-selection", selection);
  let input: Record<string, unknown> | undefined;
  let binary: ArrayBuffer | undefined;
  if (method === "POST") {
    const contentType = request.headers.get("content-type")?.split(";")[0];
    if (logoUpload) {
      const id = request.headers.get("x-brand-request-id");
      if (!isOrganizationLogoMime(contentType) || !id || !organizationId.test(id))
        return failure(400, "INVALID_LOGO");
      try {
        binary = await readBoundedBody(request, ORGANIZATION_LOGO_MAX_BYTES);
      } catch {
        return failure(400, "INVALID_LOGO");
      }
      if (!binary) return failure(413, "LOGO_TOO_LARGE");
      if (!binary.byteLength) return failure(400, "INVALID_LOGO");
      headers.set("content-type", contentType);
      headers.set("x-brand-request-id", id);
    } else {
      if (contentType !== "application/json") return failure(400, "INVALID_INPUT");
      try {
        const bytes = await readBoundedBody(request, 16384);
        if (!bytes) return failure(400, "INVALID_INPUT");
        const value: unknown = JSON.parse(new TextDecoder().decode(bytes));
        if (!object(value)) return failure(400, "INVALID_INPUT");
        input = value;
      } catch {
        return failure(400, "INVALID_INPUT");
      }
      headers.set("content-type", "application/json");
    }
  }
  try {
    const target = new URL("/" + path.join("/"), origin);
    target.search = incoming.search;
    const upstream = await transport(target, {
      method,
      headers,
      ...(binary ? { body: binary } : input ? { body: JSON.stringify(input) } : {}),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (logoType && upstream.ok) {
      if (upstream.headers.get("content-type") !== logoType) return failure(502, "SERVICE_UNAVAILABLE");
      const bytes = await readBoundedBody(upstream, ORGANIZATION_LOGO_MAX_BYTES);
      if (!bytes?.byteLength) return failure(502, "SERVICE_UNAVAILABLE");
      return new Response(bytes, {
        headers: {
          "cache-control": "no-store",
          "content-type": logoType,
          "x-content-type-options": "nosniff",
        },
      });
    }
    const payload: unknown = await upstream.json();
    if (!upstream.ok) {
      const raw = object(payload) && object(payload.error) ? payload.error.code : undefined;
      const fallback =
        upstream.status === 401
          ? "UNAUTHENTICATED"
          : upstream.status === 403
            ? "FORBIDDEN"
            : upstream.status === 404
              ? "NOT_FOUND"
              : upstream.status === 429
                ? "RATE_LIMITED"
                : "SERVICE_UNAVAILABLE";
      return failure(
        upstream.status,
        typeof raw === "string" && Object.hasOwn(msg, raw) ? raw : fallback,
      );
    }
    if (!object(payload) || !("data" in payload)) return failure(502, "SERVICE_UNAVAILABLE");
    const outgoing = new Headers();
    if (platformLogin) {
      if (!object(payload.data) || typeof payload.data.access_token !== "string" ||
          !/^[A-Za-z0-9_-]{43}$/u.test(payload.data.access_token))
        return failure(502, "SERVICE_UNAVAILABLE");
      outgoing.set("set-cookie", platformOwnerSessionCookie(payload.data.access_token, request.url));
      return response({ data: { logged_in: true } }, upstream.status, outgoing);
    }
    if (platformLogout) {
      if (!object(payload.data) || payload.data.logged_out !== true)
        return failure(502, "SERVICE_UNAVAILABLE");
      outgoing.set("set-cookie", platformOwnerSessionCookie("", request.url));
      return response({ data: { logged_out: true } }, upstream.status, outgoing);
    }
    if (platformRoute && path[2] === "context") {
      if (!object(payload.data) || payload.data.owner !== true)
        return failure(502, "SERVICE_UNAVAILABLE");
      return response({ data: { owner: true } }, upstream.status, outgoing);
    }
    const data = project(path, method, payload.data);
    if (path[1] === "select") {
      if (
        !object(data) ||
        typeof data.selectedId !== "string" ||
        !organizationId.test(data.selectedId) ||
        data.selectedId !== input?.organizationId
      )
        return failure(502, "SERVICE_UNAVAILABLE");
      outgoing.append("set-cookie", organizationCookie(data.selectedId, request.url));
      outgoing.append("set-cookie", websiteCampusCookie("", request.url));
    }
    return response({ data }, upstream.status, outgoing);
  } catch {
    return failure(503, "SERVICE_UNAVAILABLE");
  }
}
