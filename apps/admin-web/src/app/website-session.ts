import { websiteCampusHeaders } from "../../../../packages/contracts/src/website-campus";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  resolveWebsiteIdentity,
  type WebsiteIdentity,
} from "../../../../packages/contracts/src/website-role";
import { readWebsiteSession } from "../../../../packages/contracts/src/website-session";
import { apiOrigin } from "./api/admin/[...path]/handler";

export type AdminIdentity = WebsiteIdentity & {
  readonly healthReview: boolean;
  readonly healthPublish: boolean;
  readonly noticeReview: boolean;
  readonly noticePublish: boolean;
};

export async function requireAdminWebsiteIdentity(organizationId?:string): Promise<AdminIdentity> {
  const cookieStore = await cookies();
  const session = readWebsiteSession(cookieStore.toString(), "student_care_admin_session");
  if (!session) redirect("/admin/login");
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
  if (response.status === 401 || response.status === 403) redirect("/admin/login");
  if (!response.ok) throw new Error("暂时无法核对账号身份，请稍后重试。");
  const payload: unknown = await response.json();
  const value =
    typeof payload === "object" && payload !== null && "data" in payload ? payload.data : null;
  const identity = resolveWebsiteIdentity(value);
  if (!identity) redirect("/admin/login");
  if (identity.role !== "admin") redirect(identity.workbenchHref);
  let platformOperations=false;
  try {
    const access=await fetch(new URL("/admin/platform-operations/access",origin),{headers:{authorization:"Bearer "+session.token,accept:"application/json",...websiteCampusHeaders(cookieStore.toString()),...(organizationId?{"x-organization-selection":organizationId}:{})},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(5000)});
    if(access.ok){const value:unknown=await access.json();platformOperations=typeof value==="object"&&value!==null&&"data" in value&&typeof value.data==="object"&&value.data!==null&&"enabled" in value.data&&value.data.enabled===true;}
  }catch{/* Hide platform-only navigation when its independent role check is unavailable. */}
  const active = typeof value === "object" && value !== null && "memberships" in value && Array.isArray(value.memberships)
    ? value.memberships.filter(m => m?.status === "ACTIVE") : [];
  const permissions = new Set<string>(active.length === 1 && Array.isArray(active[0].capabilities) ? active[0].capabilities : []);
  return {
    ...identity, platformOperations,
    healthReview: permissions.has("health:review"),
    healthPublish: permissions.has("health:publish"),
    noticeReview: permissions.has("notice:review"),
    noticePublish: permissions.has("notice:publish"),
  };
}
