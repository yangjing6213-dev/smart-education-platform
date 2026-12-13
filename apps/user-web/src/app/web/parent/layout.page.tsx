import "../staff/roles.css";
import type { ReactNode } from "react";
import { requireWebsiteIdentity } from "../../website-session";
import { WebsiteIdentityProvider } from "../website-session-context";
import { apiOrigin } from "../../api-local/[...path]/handler";
import { organizationAccess, organizationWebsiteBrand } from "../../organization/workbench-access";
import { OrganizationDocument, OrganizationUnavailable } from "../../organization/context-panel";

export default async function ParentLayout({ children }: { readonly children: ReactNode }) {
  const {org,status}=await organizationAccess(apiOrigin(),false,"GUARDIAN");
  if (status.status!=="ACTIVE") return <OrganizationUnavailable org={org} status={status}/>;
  const identity = await requireWebsiteIdentity("parent",org.id);
  return <OrganizationDocument organizationId={org.id} brand={organizationWebsiteBrand(org, status.brand)}><WebsiteIdentityProvider value={identity}><div className="workspace-standard" data-workspace-role="parent">{children}</div></WebsiteIdentityProvider></OrganizationDocument>;
}
