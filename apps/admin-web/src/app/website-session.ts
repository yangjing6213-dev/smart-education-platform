import { websiteCampusHeaders } from "../../../../packages/contracts/src/website-campus";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  resolveWebsiteIdentity,
  type WebsiteIdentity,
} from "../../../../packages/contracts/src/website-role";
import { readWebsiteSession } from "../../../../packages/contracts/src/website-session";
import { apiOrigin } from "./api/admin/[...path]/handler";

export async function requireAdminWebsiteIdentity(): Promise<WebsiteIdentity> {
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
  return identity;
}
