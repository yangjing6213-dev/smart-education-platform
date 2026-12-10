import type { ReactNode } from "react";
import { requireWebsiteIdentity } from "../../website-session";
import { WebsiteIdentityProvider } from "../website-session-context";
import { apiOrigin } from "../../api-local/[...path]/handler";
import { organizationAccess } from "../../organization/workbench-access";
import { OrganizationBar, OrganizationDocument, OrganizationUnavailable } from "../../organization/context-panel";

export default async function ParentLayout({ children }: { readonly children: ReactNode }) {
  const {org,status}=await organizationAccess(apiOrigin(),false,"GUARDIAN");
  if (status.status!=="ACTIVE") return <OrganizationUnavailable org={org} status={status}/>;
  const identity = await requireWebsiteIdentity("parent",org.id);
  return <OrganizationDocument organizationId={org.id} brand={{name:status.brand?.name||org.name,slug:org.slug,logo:status.brand?.logo}}><WebsiteIdentityProvider value={identity}><div className="workspace-standard" data-workspace-role="parent"><OrganizationBar org={org} status={status}/>{children}</div></WebsiteIdentityProvider></OrganizationDocument>;
}
