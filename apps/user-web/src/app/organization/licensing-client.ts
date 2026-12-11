export type OrgRole = "INSTITUTION_ADMIN" | "STAFF" | "GUARDIAN" | "MEMBER";
export type LicenseState = "UNACTIVATED" | "ACTIVE" | "EXPIRED" | "SUSPENDED" | "REVOKED";
export interface Organization {
  id: string;
  name: string;
  slug: string;
  publicRef: string;
  role?: OrgRole;
  contact?: string;
  status?: LicenseState;
  endsAt?: string | null;
}
export interface OrganizationContext {
  owner: boolean;
  selectedId: string | null;
  organizations: Organization[];
}
export interface Brand {
  name?: string;
  logo?: string;
  color?: string;
  phone?: string;
  address?: string;
  hero?: string;
  shareText?: string;
}
export interface LicenseStatus {
  organizationId: string;
  name: string;
  slug?: string;
  status: LicenseState | "UNAVAILABLE";
  attendanceEnabled?: boolean;
  plan?: string;
  features?: string[];
  startsAt?: string | null;
  endsAt?: string | null;
  remainingDays?: number;
  contact?: string;
  brand: Brand;
  canIssueInitialInvite?: boolean;
}
export interface PublicOrganization {
  id: string;
  slug: string;
  name: string;
  publicRef: string;
  available: boolean;
  brand: Brand;
}
export interface Issued {
  id: string;
  code?: string;
  token?: string;
  replayed?: boolean;
}
export interface CodeRow {
  id: string;
  organizationId: string;
  kind: "ACTIVATE" | "RENEW";
  status: "UNUSED" | "REDEEMED" | "VOID" | "EXPIRED";
  suffix: string;
  days: number;
  redeemBy: string;
  features: string[];
  createdAt: string;
  createdBy: string;
  redeemedAt: string | null;
}
export interface InviteRow {
  id: string;
  role: string;
  suffix: string;
  status: "UNUSED" | "ACCEPTED" | "VOID" | "EXPIRED";
  createdAt: string;
  expiresAt: string;
  createdBy: string;
  usedAt: string | null;
}
export interface HistoryRow {
  id: string;
  action: string;
  result: string;
  createdAt: string;
  actorId?: string;
  requestId?: string;
  reason?: string;
  before?: Partial<LicenseStatus>;
  after?: Partial<LicenseStatus>;
}
export interface MiniEntry {
  page: string;
  scene: string;
  path: string;
  officialCodeAvailable: boolean;
}
export const featureNames: Record<string, string> = {
  core: "基础业务",
  fees: "费用管理",
  attendance: "教师上下班考勤",
};
export const stateNames: Record<string, string> = {
  UNACTIVATED: "未激活",
  ACTIVE: "使用中",
  EXPIRED: "已到期",
  SUSPENDED: "已暂停",
  REVOKED: "已撤销",
  UNAVAILABLE: "服务暂不可用",
  UNUSED: "未使用",
  VOID: "已作废",
  REDEEMED: "已兑换",
  ACCEPTED: "已接受",
};
export const roleNames: Record<OrgRole, string> = {
  INSTITUTION_ADMIN: "机构管理员",
  STAFF: "老师",
  GUARDIAN: "家长",
  MEMBER: "机构成员",
};
export const actionNames: Record<string, string> = {
  CREATE: "创建机构",
  CREATE_ORGANIZATION: "创建机构",
  INVITE: "签发邀请",
  ISSUE_INVITE: "签发邀请",
  ACCEPT_INVITE: "接受邀请",
  VOID_INVITE: "作废邀请",
  ISSUE_CODE: "签发授权码",
  VOID_CODE: "作废授权码",
  ACTIVATE: "激活",
  RENEW: "续期",
  REDEEM: "兑换授权码",
  SUSPEND: "暂停",
  RESUME: "恢复",
  REVOKE: "撤销",
  REAUTHORIZE: "重新授权",
  CONFIGURE: "调整套餐",
  BRAND: "修改品牌",
};
const dates = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  dateStyle: "medium",
  timeStyle: "short",
  hour12: false,
});
export function beijingDate(value: string | null | undefined) {
  if (!value || !Number.isFinite(Date.parse(value))) return "—";
  return dates.format(new Date(value));
}
export function safePublicAsset(value: string | undefined) {
  if (!value || value.length > 512 || /[%?#\\]/u.test(value)) return undefined;
  if (value === "/icon.png") return value;
  return /^\/assets\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:png|jpe?g|webp|avif)$/iu.test(value)
    ? value
    : undefined;
}
export function safeBrandColor(value: string | undefined) {
  return /^#[0-9a-f]{6}$/iu.test(value ?? "") ? value : undefined;
}
export async function licensing<T>(
  admin: boolean,
  path: string,
  body?: object,
  signal?: AbortSignal,
) {
  const res = await fetch((admin ? "/api/admin/licensing/" : "/api-local/licensing/") + path, {
    method: body ? "POST" : "GET",
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    ...(body
      ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }
      : {}),
    ...(signal ? { signal } : {}),
  });
  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload || !("data" in payload))
    throw new Error(payload?.error?.message || "服务暂时无法连接，请稍后重试。");
  return payload.data as T;
}
export function requestId() {
  return crypto.randomUUID();
}
export function clearOrganizationViews() {
  try {
    localStorage.setItem("student-care-organization-change", crypto.randomUUID());
  } catch {
    /* The server still checks every request. */
  }
}
export function roleHome(role: OrgRole | undefined) {
  if (role === "INSTITUTION_ADMIN") return "/admin/institution";
  if (role === "STAFF") return "/web/staff/workbench";
  if (role === "GUARDIAN") return "/web/parent/home";
  return "/web/organizations";
}
