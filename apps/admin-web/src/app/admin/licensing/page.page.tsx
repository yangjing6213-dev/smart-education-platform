import { apiOrigin } from "../../api/admin/[...path]/handler";
import { AdminOrganizationLayout } from "../../admin-shell";
import { requireAdminWebsiteIdentity } from "../../website-session";
import { organizationAccess, organizationWebsiteBrand } from "../../../../../user-web/src/app/organization/workbench-access";
import { OrganizationDocument } from "../../../../../user-web/src/app/organization/context-panel";
import { LicensePanel } from "./license-panel";
import styles from "../../../../../user-web/src/app/organization/organization.module.css";
export const dynamic = "force-dynamic";
export const metadata = { title: "授权码管理" };
export default async function LicensePage() {
  const { org, status, context } = await organizationAccess(apiOrigin(), true, "INSTITUTION_ADMIN");
  const institution = organizationWebsiteBrand(org);
  const content = (
    <>
      {context.organizations.length > 1 && (
        <p><a href="/web/organizations">选择机构</a></p>
      )}
      <LicensePanel initial={status} institution={institution} />
    </>
  );
  if (status.status === "ACTIVE") {
    const identity = await requireAdminWebsiteIdentity(org.id);
    return (
      <AdminOrganizationLayout currentPath="/admin/licensing" org={org} license={status} identity={identity}>
        {content}
      </AdminOrganizationLayout>
    );
  }
  return (
    <OrganizationDocument organizationId={org.id}>
      <main id="main-content" className={styles.page}>
        <p><a href={institution.homeHref}>网站首页</a></p>
        {content}
      </main>
    </OrganizationDocument>
  );
}
