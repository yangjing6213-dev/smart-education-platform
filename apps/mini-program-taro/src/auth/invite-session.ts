import type { OrganizationAccess, OrganizationTransport } from "../organization/access.ts";
import { CAMPUS_FILE_PART_BYTES, isCampusFileFolder, isCampusFileId, type CampusFileFolder } from "../../../../packages/contracts/src/campus-files.ts";
import { directoryUuid } from "../../../../packages/contracts/src/campus-directory.ts";
import { parseStaffCredentialCreate, STAFF_CREDENTIAL_IMAGE_BYTES } from "../../../../packages/contracts/src/staff-credentials.ts";
import {parseLearningSafetyFilter} from "../../../../packages/contracts/src/campus-operations.ts";
import {parseOperationAuditFilter} from "../../../../packages/contracts/src/operation-audit.ts";
import { resolveWebsiteIdentity } from "../../../../packages/contracts/src/website-role.ts";
import { parseStatisticsFilter } from "../../../../packages/contracts/src/campus-statistics.ts";
import { isAttendanceRadius } from "../../../../packages/contracts/src/teacher-attendance.ts";
export type InviteRole = "PARENT" | "STAFF" | "ADMIN";
export type InviteSessionStatus = "SIGNED_OUT" | "CHECKING" | "BUSY" | "READY" | "ERROR";

export type InviteSessionSnapshot = {
  readonly status: InviteSessionStatus;
  readonly displayName: string;
  readonly roles: readonly InviteRole[];
  readonly canWriteCareRecords: boolean;
  readonly canReadMonthlyFeedback: boolean;
  readonly message: string;
};

export type StoredInviteSession = {
  readonly accessToken: string;
  readonly expiresAt: string;
};

export type InviteRequestOptions = {
  readonly method: "GET" | "POST" | "PATCH";
  readonly headers: Readonly<Record<string, string>>;
  readonly data?: unknown;
  readonly download?: boolean;
};

type BinaryUpload = { contentType: string; headers?: Record<string, string> };
const bufferSize = Object.getOwnPropertyDescriptor(ArrayBuffer.prototype, "byteLength")?.get;
function binarySize(bytes: ArrayBuffer): number {
  try { return bufferSize?.call(bytes) ?? 0; }
  catch { return 0; }
}

export type InviteRequestResult = {
  readonly statusCode: number;
  readonly data: unknown;
};

export type InviteRequest = (
  url: string,
  options: InviteRequestOptions,
) => Promise<InviteRequestResult>;

export type InviteSessionStore = {
  readonly load: () => unknown;
  readonly save: (session: StoredInviteSession) => void;
  readonly clear: () => void;
};

type InviteSessionOptions = {
  readonly baseUrl: string;
  readonly allowLocalHttp: boolean;
  readonly request: InviteRequest;
  readonly sessionStore: InviteSessionStore;
  readonly organizations?: OrganizationAccess;
};

type Identity = {
  readonly actor?: string;
  readonly displayName: string;
  readonly roles: readonly InviteRole[];
  readonly canWriteCareRecords: boolean;
  readonly canReadMonthlyFeedback: boolean;
};

export function isNewUsernameValid(value: string): boolean {
  return Array.from(value.trim()).length >= 6;
}

export function isNewPasswordValid(value: string): boolean {
  return /[a-zA-Z]/.test(value) && /[0-9]/.test(value);
}

const TOKEN = /^[A-Za-z0-9_-]{40,160}$/u;
// Shared only for this process. Never use an uncleared logout credential for authorization again.
const unclearedLogouts = new Set<string>();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
function isAuditRead(path:string,method:InviteRequestOptions["method"]):boolean {
 if(method!=="GET")return false;
 const m=/^\/admin\/operation-audit\?from=(\d{4}-\d{2}-\d{2})&to=(\d{4}-\d{2}-\d{2})(?:&source=([A-Z_]+))?(?:&cursor=([A-Za-z0-9_-]{30,512}))?$/u.exec(path);
 return !!m&&!!parseOperationAuditFilter({from:m[1],to:m[2],...(m[3]?{source:m[3]}:{}),...(m[4]?{cursor:m[4]}:{})});
}
function isStatisticsRead(path: string, method: InviteRequestOptions["method"]): boolean {
  if (method !== "GET") return false;
  const match = /^\/admin\/campus-statistics\?from=(\d{4}-\d{2}-\d{2})&to=(\d{4}-\d{2}-\d{2})(?:&classRef=([^&#?]+))?$/u.exec(path);
  if (!match) return false;
  try {
    const classRef = match[3] === undefined ? undefined : decodeURIComponent(match[3]);
    return Boolean(parseStatisticsFilter({ from: match[1], to: match[2], ...(classRef === undefined ? {} : { classRef }) })) &&
      (classRef === undefined || encodeURIComponent(classRef) === match[3]);
  } catch { return false; }
}
function isLearningSafetyRead(path:string,method:InviteRequestOptions["method"]):boolean{
 const m=method==="GET"?/^\/admin\/operations\/learning-safety\?from=(\d{4}-\d{2}-\d{2})&to=(\d{4}-\d{2}-\d{2})$/u.exec(path):null;
 return !!m&&!!parseLearningSafetyFilter({from:m[1],to:m[2]});
}
function isLearningReviewRead(path:string,method:InviteRequestOptions["method"]):boolean{
 const m=method==="GET"?/^\/staff\/learning-review\?date=(\d{4}-\d{2}-\d{2})$/u.exec(path):null;
 if(!m)return false;const d=new Date(m[1]+"T00:00:00.000Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===m[1];
}
const signedOut = (message = "请输入账号和密码。"): InviteSessionSnapshot => ({
  status: "SIGNED_OUT",
  displayName: "",
  roles: [],
  canWriteCareRecords: false,
  canReadMonthlyFeedback: false,
  message,
});

function storageLogoutWarning(): InviteSessionSnapshot {
  return {
    ...signedOut(
      "本次运行已停止访问，无法确认本机登录凭据已清除。重启后可能恢复登录，请先清理小程序缓存。",
    ),
    status: "ERROR",
  };
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function origin(value: string, allowLocalHttp: boolean): string | null {
  if (!value.trim()) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("账号服务地址无效。");
  }
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("账号服务地址必须是单独的 HTTPS 网站地址。");
  }
  if (url.protocol === "https:") return url.origin;
  if (allowLocalHttp && url.protocol === "http:" && url.hostname === "127.0.0.1" && !!url.port)
    return url.origin;
  throw new Error("账号服务必须使用 HTTPS；开发版仅可明确启用本机 127.0.0.1。");
}

function storedSession(value: unknown): value is StoredInviteSession {
  return (
    object(value) &&
    typeof value.accessToken === "string" &&
    TOKEN.test(value.accessToken) &&
    typeof value.expiresAt === "string" &&
    Number.isFinite(Date.parse(value.expiresAt))
  );
}

function payload(value: unknown): unknown {
  return object(value) && "data" in value ? value.data : undefined;
}

function identity(value: unknown, organizationId?: string): Identity {
  if (
    !object(value) ||
    typeof value.actor_id !== "string" ||
    !UUID.test(value.actor_id) ||
    typeof value.display_name !== "string" ||
    !value.display_name.trim() ||
    value.display_name.length > 120 ||
    UUID.test(value.display_name) ||
    !Array.isArray(value.memberships)
  )
    throw new Error("账号信息格式不正确。");

  const memberships = value.memberships.filter(
    (membership): membership is Record<string, unknown> =>
      object(membership) &&
      membership.status === "ACTIVE" &&
      (!organizationId || membership.tenant_id === organizationId) &&
      Array.isArray(membership.capabilities),
  );
  const projected = resolveWebsiteIdentity({ ...value, memberships });
  if (!projected) throw Object.assign(new Error("当前账号尚未开通可用服务。"), { statusCode: 403 });
  const roles: InviteRole[] = [projected.role === "admin" ? "ADMIN" : projected.role === "staff" ? "STAFF" : "PARENT"];
  return {
    actor: value.actor_id,
    displayName: value.display_name,
    roles,
    canWriteCareRecords: memberships.some((membership) =>
      (membership.capabilities as unknown[]).includes("care:write"),
    ),
    canReadMonthlyFeedback: memberships.some((membership) =>
      (membership.capabilities as unknown[]).includes("feedback:read"),
    ),
  };
}

function serviceMessage(statusCode: number | undefined): string {
  if (statusCode === 401) return "登录已过期，请重新登录。";
  if (statusCode === 403) return "当前账号尚未开通可用服务，请联系机构负责人。";
  if (statusCode === 503) return "账号服务尚未配置，当前可以先浏览访客首页。";
  return "账号服务暂时无法连接，请稍后重试。";
}

export class InviteSession {
  private readonly baseUrl: string | null;
  private readonly request: InviteRequest;
  private readonly sessionStore: InviteSessionStore;
  public readonly organizations?: OrganizationAccess;
  private credential: StoredInviteSession | null = null;
  private temporarySession: StoredInviteSession | null = null;
  // Opaque in-memory UI scope, never an account identifier or a stored credential.
  private preferenceOwner = {};
  private activeActor = "";
  private current: InviteSessionSnapshot = signedOut();
  private busy = false;
  private restoring: Promise<InviteSessionSnapshot> | null = null;

  public constructor(options: InviteSessionOptions) {
    this.baseUrl = origin(options.baseUrl, options.allowLocalHttp);
    this.request = options.request;
    this.organizations = options.organizations;
    this.sessionStore = options.sessionStore;
  }

  public get snapshot(): InviteSessionSnapshot {
    if (this.current.status === "READY") this.matchesStorage(this.credential);
    return this.current;
  }

  private logoutKey(token: string): string {
    return `${this.baseUrl}\n${token}`;
  }

  private loadSession(): unknown {
    const stored = this.sessionStore.load();
    if (stored === null || stored === undefined || stored === "") {
      return this.temporarySession ?? stored;
    }
    this.temporarySession = null;
    return stored;
  }

  // A different page or session instance may have replaced or removed the saved account.
  // Discard this instance's authority without clearing or verifying the replacement implicitly.
  private matchesStorage(expected: StoredInviteSession | null): boolean {
    let saved: unknown;
    try {
      saved = this.loadSession();
    } catch {
      this.temporarySession = null;
      this.credential = null;
      this.current = { ...signedOut("登录状态暂时无法读取，请重试。"), status: "ERROR" };
      return false;
    }
    if (expected === null && (saved === null || saved === undefined || saved === "")) return true;
    const valid = storedSession(saved) && Date.parse(saved.expiresAt) > Date.now() ? saved : null;
    if (valid && unclearedLogouts.has(this.logoutKey(valid.accessToken))) {
      // A deliberate fresh login may replace the unremovable storage entry.
      if (expected === null) return true;
      this.credential = null;
      this.current = storageLogoutWarning();
      return false;
    }
    if (
      valid &&
      expected &&
      valid.accessToken === expected.accessToken &&
      valid.expiresAt === expected.expiresAt
    )
      return true;
    this.credential = null;
    this.temporarySession = null;
    this.current = valid
      ? { ...signedOut("账号已变化，请重新核对登录状态。"), status: "ERROR" }
      : signedOut("登录已过期或已退出，请重新登录。");
    return false;
  }

  private clearStoredSession(): void {
    this.organizations?.reset();
    this.credential = null;
    this.temporarySession = null;
    try {
      this.sessionStore.clear();
    } catch {
      // Do not expose storage errors or retain the in-memory bearer token.
    }
  }

  private async send(
    path: string,
    options: {
      readonly method: "GET" | "POST" | "PATCH";
      readonly data?: unknown;
      readonly accessToken?: string;
      readonly upload?: BinaryUpload;
      readonly download?: boolean;
      readonly organizationId?: string;
    },
  ): Promise<unknown> {
    if (!this.baseUrl)
      throw Object.assign(new Error("账号服务地址尚未配置。"), { statusCode: 503 });
    const headers: Record<string, string> = { Accept: "application/json" };
    if (options.data !== undefined) headers["Content-Type"] = options.upload?.contentType ?? "application/json";
    if (options.upload?.headers) Object.assign(headers, options.upload.headers);
    if (options.method === "POST" && path.startsWith("/parent/pickup/") && path.endsWith("credential"))
      headers["x-pickup-contract"] = "4";
    if (options.method === "GET" && path === "/parent/notices") headers["x-notice-details"] = "1";
    const daily = options.method === "GET" ? /^\/staff\/daily-reports(?:\?before=([0-9a-f-]{36}))?$/iu.exec(path) : null;
    if (daily) {
      headers["x-daily-view"] = daily[1] ? "1." + daily[1] : "1";
      path = "/staff/daily-reports";
    }
    if (options.method === "GET" && path === "/parent/pickup") headers["x-pickup-contract"] = "3";
    if (options.method === "POST" && path === "/staff/pickup/credentials/preview") {
      headers["x-pickup-contract"] = "2";
    }
    const feeView = options.method === "GET" ? /^\/parent\/fees(?:\?view=([1-9]\d{0,5}\.[1-9]\d{0,5}))?$/u.exec(path) : null;
    if (feeView) {
      headers["x-fees-view"] = feeView[1] ?? "1.1";
      path = "/parent/fees";
    }
    if (options.method === "GET" && path === "/parent/learning") headers["x-contact-receipts"] = "1";
    if (options.method === "GET" && path === "/staff/leave-requests?history=approved") {
      headers["x-leave-history"] = "approved";
      path = "/staff/leave-requests";
    }
    if (/^\/(parent|staff)\/leave-requests(?:\/|$)/.test(path)) {
      headers["x-leave-intervals"] = "1";
      headers["x-leave-note"] = "1";
    }
    if (path.split("?")[0] === "/staff/learning-review") headers["x-learning-queue"] = "1";
    if (options.organizationId) headers["x-organization-selection"] = options.organizationId;
    if (options.accessToken) headers.Authorization = `Bearer ${options.accessToken}`;
    const response = await this.request(new URL(path, this.baseUrl).toString(), {
      method: options.method,
      headers,
      ...(options.data === undefined ? {} : { data: options.data }),
      ...(options.download ? { download: true } : {}),
    });
    if (
      !Number.isInteger(response.statusCode) ||
      response.statusCode < 200 ||
      response.statusCode >= 300
    ) {
      const failure = Object.assign(new Error("账号服务未完成请求。"), { statusCode: response.statusCode });
      if (object(response.data) && object(response.data.error) && typeof response.data.error.code === "string" && /^[A-Z_]{3,64}$/u.test(response.data.error.code)) Object.assign(failure, {code:response.data.error.code});
      if (/^\/staff\/teacher-attendance(?:[/?]|$)/u.test(path) && object(response.data) && object(response.data.error)) {
        const { code, distance_m, radius_m } = response.data.error;
        if (typeof code === "string" && /^[A-Z_]{3,40}$/u.test(code)) {
          Object.assign(failure, { code });
          if (code === "OUTSIDE_RADIUS") {
            if (typeof distance_m === "number" && Number.isFinite(distance_m) && distance_m >= 0)
              Object.assign(failure, { distance_m });
            if (isAttendanceRadius(radius_m)) Object.assign(failure, { radius_m });
          }
        }
      }
      throw failure;
    }
    const data = payload(response.data);
    if (data === undefined) throw new Error("账号服务响应格式不正确。");
    return data;
  }

  private async authenticated(
    path: string,
    method: InviteRequestOptions["method"],
    data?: unknown,
    upload?: BinaryUpload,
    download = false,
  ): Promise<unknown> {
    const day = method === "GET" ? /^\/staff\/attendance-records\?service_date=(\d{4}-\d{2}-\d{2})$/u.exec(path)?.[1] : undefined;
    const date = day ? new Date(day + "T00:00:00.000Z") : undefined;
    const dayQuery = date !== undefined && Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day;
    const attendanceMonth = method === "GET" && /^\/staff\/teacher-attendance\?month=20\d\d-(?:0[1-9]|1[0-2])$/u.test(path);
    const accounts = /^\/identity\/managed-accounts(?:\/([a-z0-9-]+)\/status)?\?tenant_id=([a-z0-9-]+)$/iu.exec(path);
    const managedAccounts = Boolean(accounts && directoryUuid(accounts[2]) &&
      (accounts[1] ? method === "PATCH" && directoryUuid(accounts[1]) : method === "GET"));
    const careDetails = method === "GET" && /^\/(staff|parent)\/care-records\?format=care-v2$/u.test(path);
    const supplyDetails =
      ((method === "GET" && /^\/(staff|admin)\/supply-requests\?format=supply-v[23]$/u.test(path)) ||
       (method === "POST" && (/^\/staff\/supply-requests\?format=supply-v[23]$/u.test(path) ||
        (/^\/(?:staff\/supply-requests\/[0-9a-f-]+\/(?:command|edit)|admin\/supply-requests\/[0-9a-f-]+\/review)\?format=supply-v[23]$/iu.test(path)
          && directoryUuid(path.split("/")[3])))));
    const feePage = method === "GET" && /^\/parent\/fees\?view=[1-9]\d{0,5}\.[1-9]\d{0,5}$/u.test(path);
    const guardianDisplay = method === "GET" && path === "/guardian-relationships?include=display";
    if (!/^\/(?!\/)[A-Za-z0-9/_-]+$/u.test(path) && !careDetails && !supplyDetails && !(method === "GET" && path === "/staff/leave-requests?history=approved") && !guardianDisplay && !feePage && !managedAccounts && !dayQuery && !attendanceMonth && !isStatisticsRead(path, method) && !isAuditRead(path,method) && !isLearningSafetyRead(path,method) && !isLearningReviewRead(path,method)) throw new Error("接口路径无效。");
    const before = this.snapshot;
    const epoch = this.organizations?.generation;
    this.organizations?.guard(path);
    const required = managedAccounts || path.startsWith("/admin/") ? "ADMIN" : path.startsWith("/staff/") ? "STAFF" :
      path.startsWith("/parent/") || path.startsWith("/guardian-binding/") || path.startsWith("/guardian-relationships") ? "PARENT" : undefined;
    const credential = this.credential;
    if (before.status !== "READY" || !credential) throw new Error("请先登录后再使用此服务。");
    if (required && !before.roles.includes(required)) throw Object.assign(new Error("当前账号不能进入此角色的服务。"), { statusCode: 403 });

    try {
      const result = await this.send(path, { method, data, accessToken: credential.accessToken, organizationId: this.organizations?.state.selected?.id, ...(upload ? { upload } : {}), download });
      if (this.snapshot !== before || this.organizations?.generation !== epoch) throw new Error("账号或机构已变化，请重新读取。");
      return result;
    } catch (cause) {
      if (this.organizations?.generation !== epoch) throw new Error("机构已切换。");
      this.organizations?.reject(cause, path);
      if (
        object(cause) &&
        cause.statusCode === 401 &&
        this.credential?.accessToken === credential.accessToken &&
        this.credential.expiresAt === credential.expiresAt &&
        this.matchesStorage(credential)
      ) {
        this.clearStoredSession();
        this.current = signedOut("登录已过期，请重新登录。");
      }
      throw cause;
    }
  }

  public getAuthenticated(path: string): Promise<unknown> {
    return this.authenticated(path, "GET");
  }

  public postAuthenticated(path: string, data: unknown): Promise<unknown> {
    return this.authenticated(path, "POST", data);
  }

  public patchAuthenticated(path: string, data: unknown): Promise<unknown> {
    return this.authenticated(path, "PATCH", data);
  }

  public postPhotoAuthenticated(path: string, bytes: ArrayBuffer, version: number): Promise<unknown> {
    // wx file reads can return buffers from a different JavaScript context.
    const byteLength = binarySize(bytes);
    if (!/^\/admin\/community\/teachers\/[0-9a-f-]{36}\/photo$/iu.test(path) ||
        !Number.isSafeInteger(version) || version < 1 ||
        byteLength < 33 || byteLength > 3145728)
      return Promise.reject(new Error("请选择不超过 3 MB 的 PNG 照片。"));
    return this.authenticated(path, "POST", bytes, { contentType: "image/png", headers: { "X-Record-Version": String(version) } });
  }

  public saveCredentialPhoto(bytes: ArrayBuffer, mime: string, draft: unknown, existing?: { id: string; version: number }): Promise<unknown> {
    const size = binarySize(bytes);
    if (size < 1 || size > STAFF_CREDENTIAL_IMAGE_BYTES || !["image/png", "image/jpeg", "image/webp"].includes(mime))
      return Promise.reject(new Error("请选择不超过 10 MB 的 PNG、JPEG 或 WebP 照片。"));
    if (existing) {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(existing.id) ||
        !Number.isSafeInteger(existing.version) || existing.version < 1 || existing.version >= 2147483647)
        return Promise.reject(new Error("资格材料已变化，请刷新后重试。"));
      return this.authenticated("/admin/staff-credentials/" + existing.id + "/photo", "POST", bytes, {
        contentType: mime,
        headers: { "X-Photo-Version": String(existing.version) },
      });
    }
    const metadata = parseStaffCredentialCreate(draft);
    if (!metadata) return Promise.reject(new Error("请选择有效人员和日期，到期日期不能早于签发日期。"));
    return this.authenticated("/admin/staff-credentials", "POST", bytes, {
      contentType: mime,
      headers: { "X-Credential-Draft": JSON.stringify(metadata) },
    });
  }

  public campusFileCommand(folder: CampusFileFolder, campusId: string, suffix: string, method: "POST" | "PATCH", data?: unknown) {
    if (!isCampusFileFolder(folder) || !isCampusFileId(campusId) ||
      (suffix && !/^\/[a-f0-9-]{36}(?:\/(?:finish|remove))?$/u.test(suffix)))
      return Promise.reject(new Error("请刷新后核对当前校区。"));
    return this.authenticated("/admin/content/files/" + folder + suffix, method, data, {
      contentType: "application/json", headers: { "x-file-campus": campusId },
    });
  }

  public postTrailPart(id: string, part: number, bytes: ArrayBuffer) {
    const size = binarySize(bytes);
    if (!isCampusFileId(id) || !Number.isSafeInteger(part) || part < 0 ||
      part > Math.floor(Number.MAX_SAFE_INTEGER / CAMPUS_FILE_PART_BYTES) || size < 1 || size > CAMPUS_FILE_PART_BYTES)
      return Promise.reject(new Error("笔记附件片段无效。"));
    return this.authenticated("/growth-trail/media/" + id + "/parts/" + part, "POST", bytes,
      { contentType: "application/octet-stream" });
  }

  public async downloadTrailMedia(id: string) {
    if (!isCampusFileId(id)) throw new Error("笔记附件无效。");
    const result = await this.authenticated("/growth-trail/media/" + id,"GET",undefined,undefined,true);
    if (!object(result) || typeof result.path !== "string" || !result.path)
      throw new Error("笔记附件暂时无法打开。");
    return result.path;
  }

  public async downloadLibraryFile(collection: "resources" | "guides", item: string, file: string, legacy = false) {
    if (!isCampusFileFolder(collection) || !isCampusFileId(item) || !isCampusFileId(file)) throw new Error("资料附件无效。");
    const path = legacy ? "/staff/content/library/" + item + "/media/" + file : "/staff/library/" + collection + "/" + item + "/files/" + file;
    const result = await this.authenticated(path, "GET", undefined, undefined, true);
    if (!object(result) || typeof result.path !== "string" || !result.path) throw new Error("附件下载失败，请重试。");
    return result.path;
  }

  public postCampusFilePart(folder: CampusFileFolder, campusId: string, id: string, part: number, bytes: ArrayBuffer) {
    const size = binarySize(bytes);
    if (!isCampusFileFolder(folder) || !isCampusFileId(campusId) || !isCampusFileId(id) || !Number.isSafeInteger(part) || part < 0 ||
      part > Math.floor(Number.MAX_SAFE_INTEGER / CAMPUS_FILE_PART_BYTES) || size < 1 || size > CAMPUS_FILE_PART_BYTES)
      return Promise.reject(new Error("此文件片段无法读取。"));
    return this.authenticated("/admin/content/files/" + folder + "/" + id + "/parts/" + part,
      "POST", bytes, { contentType: "application/octet-stream", headers: { "x-file-campus": campusId } });
  }

  public async downloadCampusFile(folder: CampusFileFolder, id: string, kind: "file" | "text" = "file") {
    if (!isCampusFileFolder(folder) || !isCampusFileId(id)) throw new Error("文件链接无效。");
    const downloaded = await this.authenticated("/admin/content/files/" + folder + "/" + id + "/" + kind,
      "GET", undefined, undefined, true);
    if (!object(downloaded) || typeof downloaded.path !== "string" || !downloaded.path)
      throw new Error("文件暂时无法打开。");
    return downloaded.path;
  }

  private organizationRequest(accessToken: string): OrganizationTransport {
    return (path, method, data, organizationId) => this.send(path, {method,data,accessToken,organizationId});
  }

  private controlRequest(): OrganizationTransport {
    const saved=this.credential;
    if (!saved || !this.matchesStorage(saved)) throw new Error("请先登录。");
    return this.organizationRequest(saved.accessToken);
  }

  public async getPublicOrganization(path: string): Promise<unknown> {
    if (!/^\/licensing\/(?:public-entry|(?:public|public-ref)\/[A-Za-z0-9._~-]{1,128})$/u.test(path)) throw new Error("公开入口无效。");
    return this.send(path,{method:"GET"});
  }

  private async readIdentity(accessToken: string): Promise<Identity> {
    const access=this.organizations;
    if (access) {
      await access.refresh(this.organizationRequest(accessToken));
      if (!access.state.selected || access.state.license?.status!=="ACTIVE") return {displayName:"已登录账号",roles:[],canWriteCareRecords:false,canReadMonthlyFeedback:false};
    }
    const epoch=access?.generation, organizationId=access?.state.selected?.id;
    const raw=await this.send("/me",{method:"GET",accessToken,organizationId});
    if (access?.generation!==epoch) throw new Error("机构已变化。");
    return identity(raw,organizationId);
  }

  public async selectOrganization(id: string) {
    if (!this.organizations) throw new Error("机构服务未配置。");
    const request=this.controlRequest();
    this.current={...signedOut("正在切换机构…"),status:"CHECKING"};
    try {await this.organizations.select(id,request);}
    finally {await this.restore();}
    return this.snapshot;
  }

  public async redeemOrganizationCode(code: string, requestId: string) {
    if (!this.organizations) throw new Error("机构服务未配置。");
    await this.organizations.redeem(code,requestId,this.controlRequest());
    return this.restore();
  }

  public async organizationEntryCode() {
    const org=this.organizations?.state.selected,epoch=this.organizations?.generation;
    if(!org || org.role!=="INSTITUTION_ADMIN")throw Error("需要机构管理员身份。");
    const item=await this.controlRequest()("/licensing/entry-code","GET",undefined,org.id);
    if(this.organizations?.generation!==epoch || !object(item) || item.page!=="pages/visitor/home/index" ||
      item.scene!==org.slug || item.path!=="/pages/visitor/home/index?slug="+org.slug || typeof item.officialCodeAvailable!=="boolean")throw Error("机构入口暂时无法核实。");
    return {path:item.path,officialCodeAvailable:item.officialCodeAvailable};
  }

  public async organizationEntryImage() {
    const org=this.organizations?.state.selected,epoch=this.organizations?.generation;
    const info=await this.organizationEntryCode();
    if(!org || this.organizations?.generation!==epoch || !info.officialCodeAvailable)throw Error("微信小程序码服务尚未配置。");
    const result=await this.controlRequest()("/licensing/entry-code","POST",undefined,org.id);
    if(this.organizations?.generation!==epoch || !object(result) || result.mimeType!=="image/png" || typeof result.imageBase64!=="string" ||
      result.imageBase64.length>2_800_000 || !/^iVBORw0KGgo[A-Za-z0-9+/=]+$/u.test(result.imageBase64))throw Error("微信小程序码暂时无法读取。");
    return "data:image/png;base64,"+result.imageBase64;
  }

  public async licenseHistory() {
    if (!this.organizations) throw new Error("机构服务未配置。");
    return this.organizations.history(this.controlRequest());
  }

  public async checkOrganization() {
    if (this.organizations && this.credential && this.current.status==="READY") await this.organizations.refresh(this.controlRequest());
  }

  public bindOrganizationPage() {
    const readSession = () => this.snapshot;
    const readOrganization = () => this.organizations?.state;
    const epoch=this.organizations?.generation;
    const valid=()=>this.organizations?.generation===epoch;
    const guarded=<T>(run:()=>Promise<T>):Promise<T>=>{
      if (!valid()) return Promise.reject(new Error("机构已切换，请重新进入页面。"));
      return run().then(value=>{if(!valid())throw new Error("机构已切换。");return value;});
    };
    return {
      get snapshot(){return valid()?readSession():signedOut("机构已变化。");},
      preferenceActor: () => valid() && readSession().status === "READY" ? this.activeActor : "",
      preferenceScope: () => valid() && readSession().status === "READY" ? this.preferenceOwner : null,
      get organization(){return valid()?readOrganization():undefined;},
      restore:()=>valid()?this.restore().then(value=>valid()?value:signedOut()):Promise.resolve(signedOut()),
      logout: async () => {
        if (!valid()) throw new Error("机构已切换，请重新进入页面。");
        // Logout clears the selected organization before awaiting the server.
        // Only a further change while that request is pending belongs to another session.
        const pending = this.logout();
        const clearedEpoch = this.organizations?.generation;
        const value = await pending;
        if (this.organizations?.generation !== clearedEpoch) throw new Error("机构已切换。");
        return value;
      },
      getAuthenticated:(path:string)=>guarded(()=>this.getAuthenticated(path)),
      postAuthenticated:(path:string,data:unknown)=>guarded(()=>this.postAuthenticated(path,data)),
      patchAuthenticated:(path:string,data:unknown)=>guarded(()=>this.patchAuthenticated(path,data)),
      postPhotoAuthenticated:(path:string,bytes:ArrayBuffer,version:number)=>guarded(()=>this.postPhotoAuthenticated(path,bytes,version)),
      saveCredentialPhoto:(...args:Parameters<InviteSession["saveCredentialPhoto"]>)=>guarded(()=>this.saveCredentialPhoto(...args)),
      campusFileCommand:(...args:Parameters<InviteSession["campusFileCommand"]>)=>guarded(()=>this.campusFileCommand(...args)),
      postTrailPart:(...args:Parameters<InviteSession["postTrailPart"]>)=>guarded(()=>this.postTrailPart(...args)),
      downloadLibraryFile:(...args:Parameters<InviteSession["downloadLibraryFile"]>)=>guarded(()=>this.downloadLibraryFile(...args)),
      downloadTrailMedia:(id:string)=>guarded(()=>this.downloadTrailMedia(id)),
      postCampusFilePart:(...args:Parameters<InviteSession["postCampusFilePart"]>)=>guarded(()=>this.postCampusFilePart(...args)),
      downloadCampusFile:(...args:Parameters<InviteSession["downloadCampusFile"]>)=>guarded(()=>this.downloadCampusFile(...args)),
    };
  }

  public async login(username: string, password: string, keepLogin = true): Promise<InviteSessionSnapshot> {
    if (this.busy) return this.current;
    this.clearStoredSession();
    if (!username.trim() || !password) {
      this.current = { ...signedOut("请填写账号和密码。"), status: "ERROR" };
      return this.current;
    }
    this.busy = true;
    this.current = { ...signedOut("正在登录…"), status: "BUSY" };
    let verifyingIdentity = false;
    try {
      const result = await this.send("/identity/login", {
        method: "POST",
        data: { username: username.trim(), password },
      });
      if (
        !object(result) ||
        typeof result.access_token !== "string" ||
        !TOKEN.test(result.access_token) ||
        result.token_type !== "Bearer" ||
        typeof result.expires_at !== "string" ||
        !Number.isFinite(Date.parse(result.expires_at)) ||
        Date.parse(result.expires_at) <= Date.now()
      )
        throw new Error("账号服务响应格式不正确。");
      const accessToken = result.access_token;
      const expiresAt = result.expires_at;
      if (unclearedLogouts.has(this.logoutKey(accessToken))) {
        this.current = storageLogoutWarning();
        return this.current;
      }
      verifyingIdentity = true;
      const verified = await this.readIdentity(accessToken);
      if (!this.matchesStorage(null)) return this.current;
      if (Date.parse(expiresAt) <= Date.now())
        throw Object.assign(new Error("登录已过期。"), { statusCode: 401 });
      const credential = { accessToken, expiresAt };
      try {
        if (keepLogin) this.sessionStore.save(credential);
        else this.temporarySession = credential;
      } catch (cause) {
        if (this.matchesStorage(credential)) this.clearStoredSession();
        throw cause;
      }
      this.preferenceOwner = {};
      this.credential = credential;
      this.activeActor = verified.actor ?? "";
      this.current = {
        status: "READY",
        displayName: verified.displayName,
        roles: verified.roles,
        canWriteCareRecords: verified.canWriteCareRecords,
        canReadMonthlyFeedback: verified.canReadMonthlyFeedback,
        message: "账号已确认，可用服务按机构授权范围显示。",
      };
    } catch (cause) {
      if (!this.matchesStorage(null)) return this.current;
      const statusCode =
        object(cause) && typeof cause.statusCode === "number" ? cause.statusCode : undefined;
      const message = statusCode !== 401 ? serviceMessage(statusCode)
        : verifyingIdentity ? "登录后身份核验失败，请重新登录。"
        : "账号或密码不正确，请核对账号、密码大小写和空格。";
      this.current = { ...signedOut(message), status: "ERROR" };
    } finally {
      this.busy = false;
    }
    return this.current;
  }

  public restore(): Promise<InviteSessionSnapshot> {
    if (this.restoring) return this.restoring;
    const pending = (async () => {
      try { return await this.restoreIdentity(); }
      finally { this.restoring = null; }
    })();
    this.restoring = pending;
    return pending;
  }

  private async restoreIdentity(): Promise<InviteSessionSnapshot> {
    if (this.busy) return this.current;
    let stored: unknown;
    try {
      stored = this.loadSession();
    } catch {
      this.temporarySession = null;
      this.credential = null;
      this.current = { ...signedOut("登录状态暂时无法读取，请重新登录。"), status: "ERROR" };
      return this.current;
    }
    if (stored === null || stored === undefined || stored === "") {
      this.credential = null;
      this.current = signedOut();
      return this.current;
    }
    if (!storedSession(stored) || Date.parse(stored.expiresAt) <= Date.now()) {
      this.clearStoredSession();
      this.current = signedOut("登录已过期，请重新登录。");
      return this.current;
    }
    if (unclearedLogouts.has(this.logoutKey(stored.accessToken))) {
      this.credential = null;
      this.current = storageLogoutWarning();
      return this.current;
    }
    this.busy = true;
    const expected = { accessToken: stored.accessToken, expiresAt: stored.expiresAt };
    if (this.credential?.accessToken !== expected.accessToken || this.credential.expiresAt !== expected.expiresAt)
      this.preferenceOwner = {};
    this.credential = expected;
    this.current = { ...signedOut("正在核对登录状态…"), status: "CHECKING" };
    try {
      const verified = await this.readIdentity(expected.accessToken);
      if (!this.matchesStorage(expected)) return this.current;
      this.activeActor = verified.actor ?? "";
      this.current = {
        status: "READY",
        displayName: verified.displayName,
        roles: verified.roles,
        canWriteCareRecords: verified.canWriteCareRecords,
        canReadMonthlyFeedback: verified.canReadMonthlyFeedback,
        message: "登录成功。",
      };
    } catch (cause) {
      if (!this.matchesStorage(expected)) return this.current;
      const statusCode =
        object(cause) && typeof cause.statusCode === "number" ? cause.statusCode : undefined;
      if (statusCode === 401 || statusCode === 403) {
        this.clearStoredSession();
        this.current = signedOut("登录已过期或服务权限已变化，请重新登录。");
      } else {
        this.current = { ...signedOut(serviceMessage(statusCode)), status: "ERROR" };
      }
    } finally {
      this.busy = false;
    }
    return this.current;
  }

  public async logout(): Promise<InviteSessionSnapshot> {
    const credential = this.credential;
    if (this.busy && this.current.status !== "CHECKING") return this.current;
    if (!this.matchesStorage(credential)) return this.current;
    this.clearStoredSession();
    let removed = false;
    try {
      const saved = this.loadSession();
      removed =
        !storedSession(saved) ||
        (credential
          ? saved.accessToken !== credential.accessToken
          : !unclearedLogouts.has(this.logoutKey(saved.accessToken)));
    } catch {
      // An unreadable store cannot confirm local deletion.
    }
    if (!removed && credential) unclearedLogouts.add(this.logoutKey(credential.accessToken));
    const ended = removed
      ? signedOut(credential ? "本机登录已清除；服务器会话可能保留至到期。" : "已退出登录。")
      : storageLogoutWarning();
    this.current = ended;
    try {
      if (credential) {
        await this.send("/identity/logout", {
          method: "POST",
          accessToken: credential.accessToken,
        });
        if (this.current === ended && removed) this.current = signedOut("已退出登录。");
      }
    } catch {
      // Local access has already ended even if the server cannot confirm logout.
    }
    return this.current;
  }
}
