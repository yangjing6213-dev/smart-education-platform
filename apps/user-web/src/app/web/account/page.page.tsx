import type { Metadata } from "next";
import {redirect} from "next/navigation";
import { SiteFooter, SiteHeader } from "../visitor/site-header";
import { StaffPage } from "../staff/staff-page";
import { AccountPanel } from "./account-panel";
import { requireWebsiteIdentity } from "../../website-session";
import { WebsiteIdentityProvider } from "../website-session-context";
import { apiOrigin } from "../../api-local/[...path]/handler";
import { OrganizationDocument } from "../../organization/context-panel";
import { organizationAccess, organizationWebsiteBrand } from "../../organization/workbench-access";

export const metadata: Metadata = {
  title: "我的账号",
  description: "查看账号资料，管理登录凭据与会话。",
};

export default async function AccountPage() {
  const {org,status}=await organizationAccess(apiOrigin(),false);
  const identity = await requireWebsiteIdentity(undefined,org.id);
  if(identity.role==="admin")redirect("/admin/account");
  return (
    <OrganizationDocument organizationId={org.id} organizationName={org.name} brand={organizationWebsiteBrand(org, status.brand)}><WebsiteIdentityProvider value={identity}><div className="workspace-standard" data-workspace-role={identity.role}>
      {identity.role === "staff" ? (
        <StaffPage active="account" title="我的账号">
          <AccountPanel />
        </StaffPage>
      ) : (
        <>
          <SiteHeader active="account" />
          <main id="main-content" className="page-shell">
            <AccountPanel />
          </main>
          <SiteFooter />
        </>
      )}
    </div></WebsiteIdentityProvider></OrganizationDocument>
  );
}
