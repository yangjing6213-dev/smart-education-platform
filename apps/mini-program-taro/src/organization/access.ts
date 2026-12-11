export type MemberRole = "INSTITUTION_ADMIN" | "STAFF" | "GUARDIAN" | "MEMBER";
export type Organization = {
  id: string;
  slug: string;
  name: string;
  publicRef: string | null;
  role: MemberRole;
};
export type Brand = {
  name?: string;
  logo?: string;
  color?: string;
  phone?: string;
  address?: string;
  hero?: string;
  shareText?: string;
};
export type LicenseStatus =
  "ACTIVE" | "UNACTIVATED" | "EXPIRED" | "SUSPENDED" | "REVOKED" | "UNAVAILABLE";
export type License = {
  organizationId: string;
  name: string;
  status: LicenseStatus;
  brand: Brand;
  attendanceEnabled?: boolean;
  plan?: string;
  features?: string[];
  endsAt?: string | null;
  remainingDays?: number;
  contact?: string;
};
export type AccessState = {
  organizations: Organization[];
  selected: Organization | null;
  license: License | null;
  problem: "" | "UNVERIFIED" | "FEATURE";
};
export type OrganizationTransport = (
  path: string,
  method: "GET" | "POST",
  data?: unknown,
  organizationId?: string,
) => Promise<unknown>;
export const organizationId = (v: unknown): v is string =>
  typeof v === "string" &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/iu.test(v);
export const organizationSlug = (v: unknown): v is string =>
  typeof v === "string" && /^[a-z0-9][a-z0-9-]{0,30}[a-z0-9]$/u.test(v);
export const record = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);
const memberRoles = ["INSTITUTION_ADMIN", "STAFF", "GUARDIAN", "MEMBER"];
const statuses = ["ACTIVE", "UNACTIVATED", "EXPIRED", "SUSPENDED", "REVOKED", "UNAVAILABLE"];
const knownFeatures = ["core", "fees", "attendance"];
export const brandAssetPath = (v: unknown): v is string =>
  typeof v === "string" &&
  (v === "/icon.png" ||
    /^\/assets\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:png|jpe?g|webp|avif)$/iu.test(v));
export function parseBrand(value: unknown): Brand {
  if (!record(value)) return {};
  const brand: Brand = {};
  for (const key of ["name", "phone", "address", "shareText"] as const) {
    if (typeof value[key] === "string") brand[key] = value[key].trim().slice(0, 500);
  }
  if (typeof value.color === "string" && /^#[a-fA-F0-9]{6}$/u.test(value.color))
    brand.color = value.color;
  for (const key of ["logo", "hero"] as const) {
    if (brandAssetPath(value[key])) brand[key] = value[key];
  }
  return brand;
}
function membership(value: unknown): value is Organization {
  return (
    record(value) &&
    organizationId(value.id) &&
    organizationSlug(value.slug) &&
    typeof value.name === "string" &&
    !!value.name.trim() &&
    (value.publicRef == null || typeof value.publicRef === "string") &&
    memberRoles.includes(String(value.role))
  );
}
function parseLicense(value: unknown, org: Organization): License {
  if (
    !record(value) ||
    value.organizationId !== org.id ||
    typeof value.name !== "string" ||
    !statuses.includes(String(value.status))
  )
    throw Error("授权状态暂时无法确认。");
  const common: License = {
    organizationId: org.id,
    name: value.name,
    status: value.status as LicenseStatus,
    brand: parseBrand(value.brand),
  };
  if (org.role !== "INSTITUTION_ADMIN") {
    const active = common.status === "ACTIVE";
    return {
      ...common,
      status: active ? "ACTIVE" : "UNAVAILABLE",
      ...(org.role === "STAFF" ? { attendanceEnabled: active && value.attendanceEnabled === true } : {}),
    };
  }
  if (
    !Array.isArray(value.features) ||
    !value.features.every((f) => typeof f === "string") ||
    (value.endsAt != null &&
      (typeof value.endsAt !== "string" || !Number.isFinite(Date.parse(value.endsAt))))
  )
    throw Error("授权状态暂时无法确认。");
  return {
    ...common,
    features: value.features.filter((f) => knownFeatures.includes(f)),
    plan: typeof value.plan === "string" ? value.plan : undefined,
    endsAt: typeof value.endsAt === "string" ? value.endsAt : null,
    remainingDays: typeof value.remainingDays === "number" ? value.remainingDays : undefined,
    contact: typeof value.contact === "string" ? value.contact : "",
  };
}
export function routeFeature(path: string): string {
  if (/\/(?:fees?|fee-collections?|fee-collection-settings)(?:[/?-]|$)/u.test(path)) return "fees";
  if (/(?:\/teacher-attendance|\/staff\/attendance\/index)(?:[/?-]|$)/u.test(path))
    return "attendance";
  return "core";
}
const errorCode = (reason: unknown) =>
  record(reason) && typeof reason.code === "string" ? reason.code : "";
export function licenseErrorMessage(code: string): string {
  if (
    [
      "CODE_USED",
      "INVALID_CREDENTIAL",
      "CODE_UNAVAILABLE",
      "CODE_EXPIRED",
      "CODE_MISMATCH",
      "INVALID_INPUT",
    ].includes(code)
  )
    return "授权码无法使用。请核对当前机构、授权码和兑换截止日期。";
  if (code === "RATE_LIMITED") return "尝试次数过多，请稍后再试。";
  if (
    code === "ORGANIZATION_SUSPENDED" ||
    code === "ORGANIZATION_REVOKED" ||
    code === "INVALID_STATE"
  )
    return "当前授权状态不允许兑换，请联系产品服务方。";
  if (code === "REQUEST_CONFLICT") return "操作状态已变化，请刷新授权记录再试。";
  return "操作暂时未能确认，请重新读取授权状态。";
}
export function reminder(days: number | undefined): string {
  if (days === undefined || !Number.isFinite(days) || days > 30) return "";
  if (days <= 1) return "授权将在 1 天内到期，请及时续期。";
  return "授权还剩 " + days + " 天，请及时安排续期。";
}
const initial = (): AccessState => ({
  organizations: [],
  selected: null,
  license: null,
  problem: "",
});
export class OrganizationAccess {
  state: AccessState = initial();
  generation = 0;
  private refreshSequence = 0;
  private switching = false;
  private denied = new Set<string>();
  private readonly clearPrivate: () => void;
  private readonly onBlock: () => void;
  constructor(clearPrivate: () => void, onBlock = () => {}) {
    this.clearPrivate = clearPrivate;
    this.onBlock = onBlock;
  }
  reset() {
    this.generation++;
    this.refreshSequence++;
    this.switching = false;
    this.state = initial();
    this.denied.clear();
    this.clearPrivate();
  }
  private requireSame(epoch: number) {
    if (epoch !== this.generation) throw Error("机构已变化，请重新进入。");
  }
  private changed() {
    this.generation++;
    this.denied.clear();
    this.clearPrivate();
  }
  async refresh(request: OrganizationTransport): Promise<void> {
    if (this.switching) throw Error("机构切换中。");
    const sequence = ++this.refreshSequence;
    try {
      const context = await request("/licensing/context", "GET");
      if (sequence !== this.refreshSequence) throw Error("机构已变化。");
      if (
        !record(context) ||
        !Array.isArray(context.organizations) ||
        !context.organizations.every(membership) ||
        (context.selectedId != null && !organizationId(context.selectedId))
      )
        throw Error("机构资料暂时无法确认。");
      const organizations = context.organizations;
      const selected =
        organizations.find((org) => org.id === context.selectedId) ??
        (organizations.length === 1 ? organizations[0]! : null);
      if (!context.selectedId && selected) {
        const ack = await request("/licensing/select", "POST", { organizationId: selected.id });
        if (sequence !== this.refreshSequence) throw Error("机构已变化。");
        if (!record(ack) || ack.selectedId !== selected.id) throw Error("机构选择未确认。");
      }
      const previous = this.state.selected;
      if (previous && (previous.id !== selected?.id || previous.role !== selected.role))
        this.changed();
      if (!selected) {
        this.state = { organizations, selected: null, license: null, problem: "" };
        return;
      }
      const license = parseLicense(
        await request("/licensing/status", "GET", undefined, selected.id),
        selected,
      );
      if (sequence !== this.refreshSequence) throw Error("机构已变化。");
      const prior = this.state.license;
      if (
        prior?.status === "ACTIVE" &&
        (license.status !== "ACTIVE" ||
          prior.attendanceEnabled !== license.attendanceEnabled ||
          (prior.features ?? []).join() !== (license.features ?? []).join())
      )
        this.changed();
      this.denied.clear();
      this.state = { organizations, selected, license, problem: "" };
      if (license.status !== "ACTIVE") this.onBlock();
    } catch (e) {
      if (sequence !== this.refreshSequence) throw e;
      if (this.state.license) this.changed();
      this.state = { ...this.state, license: null, problem: "UNVERIFIED" };
      if (record(e) && e.statusCode === 401) throw e;
      this.onBlock();
    }
  }
  async select(id: string, request: OrganizationTransport): Promise<void> {
    if (this.switching || !this.state.organizations.some((o) => o.id === id))
      throw Error("请选择当前账号的机构。");
    this.changed();
    this.refreshSequence++;
    this.switching = true;
    const epoch = this.generation;
    this.state = { ...this.state, selected: null, license: null, problem: "" };
    try {
      const ack = await request("/licensing/select", "POST", { organizationId: id });
      this.requireSame(epoch);
      if (!record(ack) || ack.selectedId !== id) throw Error("机构选择未完成。");
    } finally {
      if (this.generation === epoch) this.switching = false;
    }
    await this.refresh(request);
    if (this.state.selected?.id !== id) throw Error("机构选择未确认。");
  }
  guard(path: string) {
    const { selected, license } = this.state;
    if (this.switching || !selected || license?.status !== "ACTIVE") {
      this.onBlock();
      throw Error("服务暂不可用，请核对当前机构。");
    }
    // Every business operation is checked on the server clock before the result is returned.
    const feature = routeFeature(path);
    if (this.denied.has(feature) || (license.features && !license.features.includes(feature))) {
      this.state = { ...this.state, problem: "FEATURE" };
      this.onBlock();
      throw Error("当前机构未开通此功能。");
    }
  }
  reject(reason: unknown, path: string) {
    const code = errorCode(reason);
    if (
      [
        "FEATURE_UNAVAILABLE",
        "FEATURE_DISABLED",
        "FEATURE_NOT_LICENSED",
        "LICENSE_FEATURE_DISABLED",
        "FEATURE_NOT_GRANTED",
        "LICENSE_FEATURE_DENIED",
      ].includes(code)
    ) {
      this.denied.add(routeFeature(path));
      this.state = { ...this.state, problem: "FEATURE" };
      this.onBlock();
      return;
    }
    const status = ["UNACTIVATED", "EXPIRED", "SUSPENDED", "REVOKED"].find(
      (s) => code === "ORGANIZATION_" + s || code === "LICENSE_" + s,
    );
    if (
      !status &&
      ![
        "ORGANIZATION_UNAVAILABLE",
        "ORGANIZATION_CHANGED",
        "ORGANIZATION_REQUIRED",
        "ORGANIZATION_SELECTION_REQUIRED",
        "ORGANIZATION_MEMBERSHIP_REQUIRED",
        "LICENSE_UNAVAILABLE",
        "LICENSE_STATUS_UNAVAILABLE",
        "LICENSE_UNVERIFIED",
        "LICENSE_CHECK_UNAVAILABLE",
        "ORGANIZATION_ACCESS_DENIED",
        "MEMBERSHIP_REQUIRED",
        "ORGANIZATION_FORBIDDEN",
      ].includes(code)
    )
      return;
    const license = this.state.license;
    this.changed();
    this.state = {
      ...this.state,
      license:
        code === "ORGANIZATION_UNAVAILABLE" && license
          ? { ...license, status: "UNAVAILABLE" }
          : status && license
            ? {
                ...license,
                status:
                  this.state.selected?.role === "INSTITUTION_ADMIN"
                    ? (status as LicenseStatus)
                    : "UNAVAILABLE",
              }
            : null,
      problem: status || code === "ORGANIZATION_UNAVAILABLE" ? "" : "UNVERIFIED",
    };
    this.onBlock();
  }
  async redeem(code: string, requestId: string, request: OrganizationTransport) {
    const { selected, license } = this.state,
      epoch = this.generation;
    if (
      !selected ||
      selected.role !== "INSTITUTION_ADMIN" ||
      !license ||
      !["UNACTIVATED", "EXPIRED", "ACTIVE"].includes(license.status) ||
      !code.trim() ||
      !organizationId(requestId)
    )
      throw Error("当前无法兑换授权码。");
    const result = await request(
      "/licensing/redeem",
      "POST",
      { code: code.trim(), requestId },
      selected.id,
    );
    this.requireSame(epoch);
    const updated = parseLicense(result, selected);
    this.denied.clear();
    this.state = { ...this.state, license: updated, problem: "" };
  }
  async history(request: OrganizationTransport) {
    const selected = this.state.selected,
      epoch = this.generation;
    if (!selected || selected.role !== "INSTITUTION_ADMIN")
      throw Error("仅本机构管理员可以查看授权记录。");
    const value = await request("/licensing/history", "GET", undefined, selected.id);
    this.requireSame(epoch);
    if (!Array.isArray(value)) throw Error("授权记录暂时无法确认。");
    return value
      .filter(
        (v): v is { id: string; action: string; createdAt: string } =>
          record(v) &&
          typeof v.id === "string" &&
          typeof v.action === "string" &&
          typeof v.createdAt === "string",
      )
      .map(({ id, action, createdAt }) => ({ id, action, createdAt }));
  }
}
