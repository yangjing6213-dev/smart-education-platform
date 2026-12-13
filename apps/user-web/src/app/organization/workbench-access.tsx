import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { readWebsiteSession } from "../../../../../packages/contracts/src/website-session";
import { websiteOrganization } from "../../../../../packages/contracts/src/website-campus";
import type {
  Brand,
  LicenseStatus,
  Organization,
  OrganizationContext,
  OrgRole,
  PublicOrganization,
} from "./licensing-client";
import { roleHome, safePublicAsset } from "./licensing-client";

export async function readOrganization<T>(
  origin: URL | undefined,
  path: string,
  admin: boolean,
  selection?: string,
) {
  const jar = (await cookies()).toString();
  const session = readWebsiteSession(
    jar,
    admin ? "student_care_admin_session" : "student_care_local_session",
  );
  if (!session) return { status: 401 };
  if (!origin) return { status: 503 };
  try {
    const picked = selection ?? websiteOrganization(jar);
    const result = await fetch(new URL("/licensing/" + path, origin), {
      headers: {
        accept: "application/json",
        authorization: "Bearer " + session.token,
        ...(picked && path === "status" ? { "x-organization-selection": picked } : {}),
      },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (!result.ok) {
      const failure = await result.json().catch(() => null);
      const code = failure?.error?.code ?? failure?.code;
      const selectionRequired = (result.status === 403 || result.status === 409) &&
        (code === "ORGANIZATION_CHANGED" || code === "ORGANIZATION_SELECTION_REQUIRED");
      return { status: result.status, selectionRequired };
    }
    const payload = await result.json();
    return { status: result.status, data: payload.data as T };
  } catch {
    return { status: 503 };
  }
}
export async function requireOrganizationContext(
  origin: URL | undefined,
  admin: boolean,
): Promise<OrganizationContext> {
  const reply = await readOrganization<OrganizationContext>(origin, "context", admin);
  if (reply.status === 401) redirect(admin ? "/admin/login" : "/web/login");
  if (
    !reply.data ||
    !Array.isArray(reply.data.organizations) ||
    typeof reply.data.owner !== "boolean"
  )
    throw new Error("暂时无法核对机构身份，请稍后重试。");
  return reply.data;
}
export async function organizationAccess(
  origin: URL | undefined,
  admin: boolean,
  expected?: OrgRole,
) {
  const context = await requireOrganizationContext(origin, admin);
  const org = context.organizations.find((item) => item.id === context.selectedId);
  if (!org)
    redirect(
      "/web/organizations",
    );
  if (expected && org.role !== expected) redirect(roleHome(org.role));
  const reply = await readOrganization<LicenseStatus>(origin, "status", admin, org.id);
  if (reply.status === 401) redirect(admin ? "/admin/login" : "/web/login");
  if (reply.selectionRequired) redirect("/web/organizations");
  if (reply.status === 403) {
    const status: LicenseStatus = { organizationId: org.id, name: org.name, status: "UNAVAILABLE", brand: {} };
    return { org, context, status };
  }
  if (
    !reply.data || reply.data.organizationId !== org.id ||
    !["UNACTIVATED", "ACTIVE", "EXPIRED", "SUSPENDED", "REVOKED", "UNAVAILABLE"].includes(reply.data.status)
  ) throw new Error("暂时无法核对机构服务，请稍后重试。");
  return { org, context, status: reply.data };
}

export function organizationWebsiteBrand(
  org: Pick<Organization, "name" | "slug" | "publicRef">,
  brand?: Brand,
) {
  const configuredRef = process.env.PUBLIC_CAMPUS_REF;
  const isTongxin = Boolean(configuredRef) && org.publicRef === configuredRef;
  const entryHref = "/web/org/" + encodeURIComponent(org.slug);
  return {
    name: brand?.name || (isTongxin ? "同芯学园" : org.name),
    logo: safePublicAsset(brand?.logo) ?? (isTongxin ? "/assets/admin-brand-logo.png" : undefined),
    entryHref,
    homeHref: isTongxin ? "/home" : entryHref,
  };
}
export async function requireLegacyPublicSite(origin: URL | undefined) {
  const result = await publicOrganization(origin);
  if (!result.data) redirect("/web/org");
  const expected = process.env.PUBLIC_CAMPUS_REF;
  if (!result.data.available || !expected || result.data.publicRef !== expected)
    redirect("/web/org/" + encodeURIComponent(result.data.slug));
}
export async function publicOrganization(
  origin: URL | undefined,
  slug?: string,
): Promise<{ status: number; data?: PublicOrganization }> {
  if (!origin) return { status: 503 };
  try {
    const r = await fetch(
      new URL(
        slug ? "/licensing/public/" + encodeURIComponent(slug) : "/licensing/public-entry",
        origin,
      ),
      { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) },
    );
    if (!r.ok) return { status: r.status };
    const p = await r.json();
    if (!p.data || typeof p.data.id !== "string" || typeof p.data.available !== "boolean")
      return { status: 502 };
    return { status: 200, data: p.data as PublicOrganization };
  } catch {
    return { status: 503 };
  }
}
