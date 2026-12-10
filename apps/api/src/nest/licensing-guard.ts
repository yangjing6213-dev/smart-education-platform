import { createHash } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import {
  HttpException,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from "@nestjs/common";
import { Observable } from "rxjs";
import { isUuid, resolveAuthContext, type TrustedAuthResult } from "@student-care/auth";
import type { ApiHttpRequest, TrustedAuthProvider } from "./api-tokens.js";
import {
  LicensingError,
  type LicenseFeature,
  type LicensingOperations,
} from "../modules/licensing/types.js";

export interface BusinessScope {
  organizationId: string;
  feature: LicenseFeature;
  actorId?: string;
  sessionHash?: string;
  role?: string;
  campusId?: string;
  licenseEndsAt?: number;
}
export const businessScope = new AsyncLocalStorage<BusinessScope>();
type Request = ApiHttpRequest & {
  route?: { path?: string };
  method?: string;
  socket?: { remoteAddress?: string };
};
type Membership = Awaited<ReturnType<LicensingOperations["listMemberships"]>>[number];
type Session = { auth: TrustedAuthResult; actorId: string; hash: string };
const requestAuth = new WeakMap<ApiHttpRequest, TrustedAuthResult>();

export function licensingFailure(status: number, code: string, message: string): never {
  throw new HttpException({ error: { code, message } }, status);
}
export async function checked<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof HttpException) throw error;
    if (error instanceof LicensingError) licensingFailure(error.status, error.code, error.message);
    licensingFailure(503, "LICENSE_UNAVAILABLE", "授权状态暂时无法确认，请稍后重试。");
  }
}
export function scopedTrusted(source: TrustedAuthProvider): TrustedAuthProvider {
  return (request) => requestAuth.get(request) ?? source(request);
}
export async function sessionFor(source: TrustedAuthProvider, r: ApiHttpRequest): Promise<Session> {
  const raw = await source(r),
    resolved = resolveAuthContext(raw);
  const header = r.headers.authorization;
  const token = typeof header === "string" && /^Bearer ([A-Za-z0-9_-]{43})$/.exec(header)?.[1];
  if (!raw || !resolved.ok || !token) licensingFailure(401, "UNAUTHENTICATED", "请先登录。");
  return {
    auth: raw,
    actorId: resolved.context.identity.actor_id,
    hash: createHash("sha256").update(token).digest("hex"),
  };
}
export async function selection(store: LicensingOperations, s: Session) {
  const [organizations, bound] = await Promise.all([
    store.listMemberships(s.actorId),
    store.getSelection(s.actorId, s.hash),
  ]);
  const selectedId =
    bound !== null
      ? (organizations.find((o) => o.id === bound)?.id ?? null)
      : organizations.length === 1
        ? organizations[0]!.id
        : null;
  return { organizations, selectedId };
}
export async function organizationFor(
  store: LicensingOperations,
  s: Session,
  r: ApiHttpRequest,
): Promise<Membership> {
  const { organizations, selectedId } = await selection(store, s);
  if (!organizations.length)
    licensingFailure(403, "ORGANIZATION_MEMBERSHIP_REQUIRED", "请先接受机构邀请。");
  if (!selectedId) licensingFailure(409, "ORGANIZATION_SELECTION_REQUIRED", "请选择机构后继续。");
  const requested = r.headers["x-organization-selection"];
  if (
    requested !== undefined &&
    (typeof requested !== "string" || !isUuid(requested) || requested !== selectedId)
  )
    licensingFailure(409, "ORGANIZATION_CHANGED", "机构已变更，请重新打开此页面。");
  return organizations.find((o) => o.id === selectedId)!;
}
export function restrictToOrganization(auth: TrustedAuthResult, org: string): TrustedAuthResult {
  return {
    ...auth,
    memberships: auth.memberships.filter((m) => m.tenant_id === org && m.status === "ACTIVE"),
  };
}

const GLOBAL_SELF = new Set([
  "/identity/account",
  "/identity/account/profile",
  "/identity/account/username",
  "/identity/account/password",
  "/identity/account/logout-all",
  "/identity/logout",
]);
function featureFor(path: string): LicenseFeature {
  if (/^\/(?:admin|parent)\/fees(?:\/|$)/.test(path)) return "fees";
  if (/^\/(?:admin|staff)\/teacher-attendance(?:\/|$)/.test(path)) return "attendance";
  return "core";
}
export class OrganizationInterceptor implements NestInterceptor {
  constructor(
    private readonly store: LicensingOperations,
    private readonly trusted: TrustedAuthProvider,
  ) {}
  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const req = context.switchToHttp().getRequest<Request>();
    const res = context
      .switchToHttp()
      .getResponse<{ setHeader(name: string, value: string): void }>();
    const path = (req.route?.path ?? "").toLowerCase().replace(/\/+$/, "");
    if (path === "/health" || path === "/identity/login") return next.handle();
    res.setHeader("Cache-Control", "private, no-store");
    if (path.startsWith("/licensing/")) return next.handle(); // These endpoints perform their own global, owner or recovery checks.
    const scope = await checked(async (): Promise<BusinessScope | undefined> => {
      if (path.startsWith("/public/")) {
        const ref = req.query.public_ref;
        if (typeof ref !== "string")
          licensingFailure(404, "PUBLIC_ENTRY_REQUIRED", "请从机构专属入口进入。");
        const org = await this.store.publicByRef(ref);
        if (!org.available)
          licensingFailure(403, "ORGANIZATION_UNAVAILABLE", "服务暂不可用，请联系机构管理员。");
        return { organizationId: org.id, feature: "core" };
      }
      const s = await sessionFor(this.trusted, req);
      if (GLOBAL_SELF.has(path)) {
        // Personal credentials belong to the account. Do not disclose other organizations in the legacy response.
        const { selectedId } = await selection(this.store, s);
        requestAuth.set(req, {
          ...s.auth,
          memberships: selectedId ? restrictToOrganization(s.auth, selectedId).memberships : [],
        });
        return;
      }
      const org = await organizationFor(this.store, s, req);
      const scoped = restrictToOrganization(s.auth, org.id);
      if (!scoped.memberships.length)
        licensingFailure(403, "ORGANIZATION_MEMBERSHIP_REQUIRED", "当前账号无法访问此机构。");
      requestAuth.set(req, scoped);
      if (path === "/me" || path === "/memberships") return;
      const license = await this.store.effect(org.id);
      if (license.status !== "ACTIVE") {
        const admin = org.role === "INSTITUTION_ADMIN";
        licensingFailure(
          403,
          admin ? "LICENSE_" + license.status : "ORGANIZATION_UNAVAILABLE",
          admin ? "请到授权码管理查看机构状态。" : "服务暂不可用，请联系机构管理员。",
        );
      }
      const feature = featureFor(path);
      if (!license.features.includes(feature))
        licensingFailure(403, "FEATURE_UNAVAILABLE", "当前机构未开通此功能。");
      const campusId = req.headers["x-campus-selection"];
      return {
        organizationId: org.id,
        feature,
        actorId: s.actorId,
        sessionHash: s.hash,
        role: org.role,
        ...(license.endsAt ? { licenseEndsAt: Date.parse(license.endsAt) } : {}),
        ...(typeof campusId === "string" && isUuid(campusId) ? { campusId } : {}),
      };
    });
    if (!scope) return next.handle();
    return new Observable((subscriber) =>
      businessScope.run(scope, () => next.handle().subscribe(subscriber)),
    );
  }
}
