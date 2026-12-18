import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { StaffPage } from "../staff/staff-page";
import { WebsiteUsageGuide } from "../../../../../../packages/brand-assets/website-usage-guide";
import { WEBSITE_USAGE_GUIDES } from "../../../../../../packages/contracts/src/website-usage-guide";
import { apiOrigin } from "../../api-local/[...path]/handler";
import { OrganizationDocument, OrganizationUnavailable } from "../../organization/context-panel";
import { organizationAccess, organizationWebsiteBrand } from "../../organization/workbench-access";
import { WebsiteIdentityProvider } from "../website-session-context";
import { requireWebsiteIdentity } from "../../website-session";
import { SiteFooter, SiteHeader } from "../visitor/site-header";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "使用指导", robots: { index: false, follow: false } };

export default async function UsageGuidePage() {
  const identity = await requireWebsiteIdentity();
  if (identity.role === "admin") redirect("/admin/usage-guide");
  const { org, status } = await organizationAccess(
    apiOrigin(), false, identity.role === "parent" ? "GUARDIAN" : "STAFF",
  );
  if (status.status !== "ACTIVE") return <OrganizationUnavailable org={org} status={status} />;
  const guide = (
    <WebsiteUsageGuide
      role={identity.role}
      sections={WEBSITE_USAGE_GUIDES[identity.role]}
      workbenchHref={identity.workbenchHref}
    />
  );
  return (
    <OrganizationDocument organizationId={org.id} brand={organizationWebsiteBrand(org, status.brand)}>
      <WebsiteIdentityProvider value={identity}>
        <div className="workspace-standard" data-workspace-role={identity.role}>
          {identity.role === "staff" ? (
            <StaffPage active="help" title="使用指导">{guide}</StaffPage>
          ) : (
            <>
              <SiteHeader active="parent-home" />
              <main className="website-usage-guide-page" id="main-content">{guide}</main>
              <SiteFooter />
            </>
          )}
        </div>
      </WebsiteIdentityProvider>
    </OrganizationDocument>
  );
}
