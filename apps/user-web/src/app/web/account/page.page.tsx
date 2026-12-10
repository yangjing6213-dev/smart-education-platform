import type { Metadata } from "next";
import {redirect} from "next/navigation";
import { SiteFooter, SiteHeader } from "../visitor/site-header";
import { AccountPanel } from "./account-panel";
import { requireWebsiteIdentity } from "../../website-session";
import { WebsiteIdentityProvider } from "../website-session-context";
import { apiOrigin } from "../../api-local/[...path]/handler";
import { OrganizationBar, OrganizationDocument } from "../../organization/context-panel";
import { organizationAccess } from "../../organization/workbench-access";

export const metadata: Metadata = {
  title: "我的账号",
  description: "查看账号资料，管理登录凭据与会话。",
};

export default async function AccountPage() {
  const {org,status}=await organizationAccess(apiOrigin(),false);
  const identity = await requireWebsiteIdentity(undefined,org.id);
  if(identity.role==="admin")redirect("/admin/account");
  return (
    <OrganizationDocument organizationId={org.id} brand={{name:status.brand?.name||org.name,slug:org.slug,logo:status.brand?.logo}}><WebsiteIdentityProvider value={identity}><div className="workspace-standard" data-workspace-role={identity.role}>
      <OrganizationBar org={org} status={status}/>
      <SiteHeader active="account" />
      <main id="main-content" className="page-shell">
        <AccountPanel />
      </main>
      <SiteFooter />
    </div></WebsiteIdentityProvider></OrganizationDocument>
  );
}
