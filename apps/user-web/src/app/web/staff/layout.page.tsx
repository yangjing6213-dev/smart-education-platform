import "./roles.css";
import type { ReactNode } from "react";
import { requireWebsiteIdentity } from "../../website-session";
import { WebsiteIdentityProvider } from "../website-session-context";
import { apiOrigin } from "../../api-local/[...path]/handler";
import { organizationAccess, organizationWebsiteBrand } from "../../organization/workbench-access";
import { OrganizationDocument, OrganizationUnavailable } from "../../organization/context-panel";

export default async function StaffLayout({ children }: { readonly children: ReactNode }) {
  const {org,status}=await organizationAccess(apiOrigin(),false,"STAFF");
  if (status.status!=="ACTIVE") return <OrganizationUnavailable org={org} status={status}/>;
  const identity = await requireWebsiteIdentity("staff",org.id);
  const session = { ...identity, attendanceEnabled: status.attendanceEnabled === true };
  return <OrganizationDocument organizationId={org.id} brand={organizationWebsiteBrand(org, status.brand)}><WebsiteIdentityProvider value={session}><div className="workspace-standard" data-workspace-role="staff">{children}</div></WebsiteIdentityProvider></OrganizationDocument>;
}
