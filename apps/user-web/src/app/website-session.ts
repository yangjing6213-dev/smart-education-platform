import { websiteCampusHeaders } from "@student-care/contracts";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  readWebsiteSession,
  resolveWebsiteIdentity,
  type WebsiteIdentity,
  type WebsiteRole,
} from "@student-care/contracts";
import { apiOrigin } from "./api-local/[...path]/handler";

export async function readWebsiteIdentity(organizationId?:string): Promise<WebsiteIdentity | null> {
  const cookieStore = await cookies();
  const session = readWebsiteSession(cookieStore.toString(), "student_care_local_session");
  if (!session) return null;
  const origin = apiOrigin();
  if (!origin) throw new Error("账号服务暂不可用，请稍后重试。");
  const response = await fetch(new URL("/me", origin), {
    headers: {
      authorization: "Bearer " + session.token,
      accept: "application/json",
      ...websiteCampusHeaders(cookieStore.toString()),
      ...(organizationId?{"x-organization-selection":organizationId}:{}),
    },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 401 || response.status === 403) return null;
  if (response.status === 409 && organizationId === undefined) {
    const failure: { error?: { code?: unknown } } | null = await response.json().catch(() => null);
    const code = failure?.error?.code;
    if (code === "ORGANIZATION_SELECTION_REQUIRED" || code === "ORGANIZATION_CHANGED") {
      redirect("/web/organizations");
    }
  }
  if (!response.ok) throw new Error("暂时无法核对账号身份，请稍后重试。");
  const payload: unknown = await response.json();
  const value =
    typeof payload === "object" && payload !== null && "data" in payload ? payload.data : null;
  return resolveWebsiteIdentity(value);
}

export async function requireWebsiteIdentity(role?: WebsiteRole,organizationId?:string): Promise<WebsiteIdentity> {
  const identity = await readWebsiteIdentity(organizationId);
  if (!identity) redirect("/web/login");
  if (role !== undefined && identity.role !== role) redirect(identity.workbenchHref);
  return identity;
}
