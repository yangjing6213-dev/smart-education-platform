import type { ReactNode } from "react";
import { requireWebsiteIdentity } from "../../website-session";
import { WebsiteIdentityProvider } from "../website-session-context";
import { apiOrigin } from "../../api-local/[...path]/handler";
import { organizationAccess } from "../../organization/workbench-access";
import { OrganizationBar, OrganizationDocument, OrganizationUnavailable } from "../../organization/context-panel";

export default async function StaffLayout({ children }: { readonly children: ReactNode }) {
  const {org,status}=await organizationAccess(apiOrigin(),false,"STAFF");
  if (status.status!=="ACTIVE") return <OrganizationUnavailable org={org} status={status}/>;
  const identity = await requireWebsiteIdentity("staff",org.id);
  const session = { ...identity, attendanceEnabled: status.features?.includes("attendance") === true };
  return <OrganizationDocument organizationId={org.id} brand={{name:status.brand?.name||org.name,slug:org.slug,logo:status.brand?.logo}}><WebsiteIdentityProvider value={session}><div className="workspace-standard" data-workspace-role="staff"><OrganizationBar org={org} status={status}/>{children}</div></WebsiteIdentityProvider></OrganizationDocument>;
}
