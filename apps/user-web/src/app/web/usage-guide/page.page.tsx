import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { WebsiteUsageGuide } from "../../../../../../packages/brand-assets/website-usage-guide";
import { WEBSITE_USAGE_GUIDES } from "../../../../../../packages/contracts/src/website-usage-guide";
import { requireWebsiteIdentity } from "../../website-session";
import { SiteFooter, SiteHeader } from "../visitor/site-header";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "使用指导", robots: { index: false, follow: false } };

export default async function UsageGuidePage() {
  const identity = await requireWebsiteIdentity();
  if (identity.role === "admin") redirect("/admin/usage-guide");
  return (
    <>
      <SiteHeader active={identity.role === "parent" ? "parent-home" : "staff-workbench"} />
      <main className="workspace-standard website-usage-guide-page" id="main-content">
        <WebsiteUsageGuide
          role={identity.role}
          sections={WEBSITE_USAGE_GUIDES[identity.role]}
          workbenchHref={identity.workbenchHref}
        />
      </main>
      <SiteFooter />
    </>
  );
}
