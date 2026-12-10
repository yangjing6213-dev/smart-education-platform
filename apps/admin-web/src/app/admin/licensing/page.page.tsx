import { apiOrigin } from "../../api/admin/[...path]/handler";
import { organizationAccess } from "../../../../../user-web/src/app/organization/workbench-access";
import {
  OrganizationDocument,
  OrganizationBar,
} from "../../../../../user-web/src/app/organization/context-panel";
import { LicensePanel } from "./license-panel";
import styles from "../../../../../user-web/src/app/organization/organization.module.css";
export const dynamic = "force-dynamic";
export const metadata = { title: "授权码管理" };
export default async function LicensePage() {
  const { org, status, context } = await organizationAccess(apiOrigin(), true, "INSTITUTION_ADMIN");
  return (
    <OrganizationDocument organizationId={org.id}>
      <main id="main-content" className={styles.page}>
        <OrganizationBar org={org} status={status} owner={context.owner} />
        <LicensePanel initial={status} org={org} />
      </main>
    </OrganizationDocument>
  );
}
