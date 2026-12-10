import { WEBSITE_SERVICES, WEBSITE_KEEP_LOGIN_HEADER, resolveWebsiteIdentity, type WebsiteService, type WebsiteRole, type WebsiteIdentity } from "@student-care/contracts";

export type InviteService = WebsiteService;
export type InviteSessionSnapshot = {
  readonly status: "IDLE" | "CHECKING" | "BUSY" | "READY" | "DENIED" | "ERROR" | "LOGOUT_FAILED";
  readonly displayName: string;
  readonly roleLabel?: "老师" | "家长" | "管理员";
  readonly role?: WebsiteRole;
  readonly workbenchHref?: WebsiteIdentity["workbenchHref"];
  readonly organizationHref?: "/admin/owner" | "/web/organizations" | "/web/workspace";
  readonly services: readonly InviteService[];
  readonly message: string;
};
const destinations = WEBSITE_SERVICES;
const empty: InviteSessionSnapshot = {
  status: "IDLE",
  displayName: "",
  services: [],
  message: "使用机构邀请的账号登录。",
};
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const failure = (status: number) => Object.assign(new Error("账号服务未能完成操作。"), { status });

export function inviteNextPath(value: string | null): InviteService["href"] | null {
  return destinations.find((destination) => destination.href === value)?.href ?? null;
}

function webOrigin(value: string): string {
  const url = new URL(value);
  if (
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    !(
      url.protocol === "https:" ||
      (url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname) && !!url.port)
    )
  )
    throw new Error("账号页面需要安全的同源网页地址。");
  return url.origin;
}

export function projectIdentity(
  value: unknown,
): Pick<InviteSessionSnapshot, "displayName" | "services" | "roleLabel" | "role" | "workbenchHref"> {
  if (
    !object(value) ||
    typeof value.actor_id !== "string" ||
    !uuid.test(value.actor_id) ||
    typeof value.display_name !== "string" ||
    !value.display_name.trim() ||
    value.display_name.length > 120 ||
    uuid.test(value.display_name) ||
    !Array.isArray(value.memberships)
  )
    throw failure(502);
  const result = resolveWebsiteIdentity(value);
  if (!result || !result.services.length) throw failure(403);
  return result;
}

export class InviteSessionClient {
  private value: InviteSessionSnapshot = empty;
  private readonly base: string;
  private readonly fetcher: typeof fetch;
  private generation = 0;
  private busy = false;

  constructor(options: { readonly baseUrl: string; readonly fetcher?: typeof fetch }) {
    this.base = webOrigin(options.baseUrl);
    this.fetcher = options.fetcher ?? globalThis.fetch.bind(globalThis);
  }

  get snapshot(): InviteSessionSnapshot {
    return this.value;
  }

  disconnect(): void {
    this.generation += 1;
    this.busy = false;
    this.value = empty;
  }

  async restore(): Promise<void> {
    if (this.busy) return;
    const generation = ++this.generation;
    this.busy = true;
    this.value = { ...empty, status: "CHECKING", message: "正在核对登录状态…" };
    try {
      let identity: unknown;
      try {
        identity = await this.request("/api-local/me");
      } catch (cause) {
        if (!object(cause) || cause.status !== 401) throw cause;
        try {
          identity = await this.request("/api/admin/me");
        } catch (legacyCause) {
          // A separately served user site may not expose the optional old admin route.
          if (object(legacyCause) && (legacyCause.status === 401 || legacyCause.status === 404)) throw cause;
          throw legacyCause;
        }
      }
      if (generation !== this.generation) return;
      this.value = {
        ...projectIdentity(identity),
        status: "READY",
        message: "已登录，请选择已授权的服务。",
      };
    } catch (cause) {
      if (generation !== this.generation) return;
      if (object(cause) && [403,409,502].includes(Number(cause.status)) && await this.restoreOrganization(generation)) return;
      this.fail(cause, true);
      if (this.value.status === "DENIED") await this.clearCookie();
    } finally {
      if (generation === this.generation) this.busy = false;
    }
  }

  async login(username: string, password: string, keepLogin?: boolean): Promise<void> {
    if (this.busy) return;
    if (!username.trim() || !password) {
      this.value = { ...empty, status: "ERROR", message: "请填写受邀账号和密码。" };
      return;
    }
    const generation = ++this.generation;
    this.busy = true;
    this.value = { ...empty, status: "BUSY", message: "正在验证账号…" };
    let authenticated=false;
    try {
      const result = await this.request(
        "/api-local/identity/login",
        { username: username.trim(), password },
        keepLogin,
      );
      if (generation !== this.generation) return;
      if (
        !object(result) ||
        result.token_type !== "Bearer" ||
        "access_token" in result ||
        typeof result.expires_at !== "string" ||
        !Number.isFinite(Date.parse(result.expires_at)) ||
        Date.parse(result.expires_at) <= Date.now()
      )
        throw failure(502);
      authenticated=true;
      const identity = await this.request("/api-local/me");
      if (generation !== this.generation) return;
      this.value = {
        ...projectIdentity(identity),
        status: "READY",
        message: "登录成功，请选择已授权的服务。",
      };
    } catch (cause) {
      if (generation !== this.generation) return;
      if (authenticated && await this.restoreOrganization(generation)) return;
      this.fail(cause, false);
      if (!authenticated) await this.clearCookie();
    } finally {
      if (generation === this.generation) this.busy = false;
    }
  }

  async logout(): Promise<void> {
    if (this.busy) return;
    const generation = ++this.generation;
    this.busy = true;
    this.value = { ...empty, status: "BUSY", message: "正在退出登录…" };
    try {
      await this.request("/api-local/identity/logout", {});
      if (generation === this.generation) this.value = { ...empty, message: "已退出登录。" };
    } catch {
      if (generation === this.generation)
        this.value = {
          ...empty,
          status: "LOGOUT_FAILED",
          message: "暂时无法确认退出，请重试退出登录。",
        };
    } finally {
      if (generation === this.generation) this.busy = false;
    }
  }

  private async restoreOrganization(generation:number):Promise<boolean> {
    try {
      const value=await this.request("/api-local/licensing/context");
      if (generation!==this.generation || !object(value) || typeof value.owner!=="boolean" || !Array.isArray(value.organizations)) return false;
      this.value={...empty,status:"READY",message:"已登录，可以进入已获授权的服务。",
        organizationHref:value.owner?"/admin/owner":value.selectedId?"/web/workspace":"/web/organizations"};
      return true;
    } catch {return false;}
  }

  private async clearCookie(): Promise<void> {
    try {
      await this.request("/api-local/identity/logout", {});
    } catch {
      /* The UI remains closed; no business request is made. */
    }
  }

  private async request(
    path: "/api-local/me" | "/api/admin/me" | "/api-local/licensing/context" | "/api-local/identity/login" | "/api-local/identity/logout",
    body?: object,
    keepLogin?: boolean,
  ): Promise<unknown> {
    const response = await this.fetcher(new URL(path, this.base).href, {
      method: body === undefined ? "GET" : "POST",
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
      ...(body === undefined
        ? {}
        : {
            headers: {
              "content-type": "application/json",
              ...(keepLogin === undefined ? {} : { [WEBSITE_KEEP_LOGIN_HEADER]: keepLogin ? "1" : "0" }),
            },
            body: JSON.stringify(body),
          }),
    });
    if (!response.ok) {
      await response.arrayBuffer().catch(() => undefined);
      throw failure(response.status);
    }
    const payload: unknown = await response.json();
    if (!object(payload) || !("data" in payload)) throw failure(502);
    return payload.data;
  }

  private fail(cause: unknown, restoring: boolean): void {
    const status = object(cause) && typeof cause.status === "number" ? cause.status : 0;
    this.value = {
      ...empty,
      status:
        status === 401 && restoring
          ? "IDLE"
          : status === 401 || status === 403
            ? "DENIED"
            : "ERROR",
      message:
        status === 401
          ? restoring
            ? "请使用受邀账号登录。"
            : "账号或密码不正确，请重新填写。"
          : status === 403
            ? "此账号尚未获准使用当前已接入的服务，请联系机构。"
            : "账号服务暂不可用，请稍后重试。",
    };
  }
}
