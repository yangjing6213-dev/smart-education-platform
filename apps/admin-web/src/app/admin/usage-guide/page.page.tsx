import type { Metadata } from "next";
import { WebsiteUsageGuide } from "../../../../../../packages/brand-assets/website-usage-guide";
import { WEBSITE_USAGE_GUIDES } from "../../../../../../packages/contracts/src/website-usage-guide";
import { AdminShell } from "../../admin-shell";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "使用指导", robots: { index: false, follow: false } };

export default function AdminUsageGuidePage() {
  return (
    <AdminShell currentPath="/admin/usage-guide">
      <WebsiteUsageGuide role="admin" sections={WEBSITE_USAGE_GUIDES.admin} />
    </AdminShell>
  );
}
