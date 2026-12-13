import type { ReactNode } from "react";
import type { WebsiteIdentity } from "../../../../packages/contracts/src/website-role";
import { requireAdminWebsiteIdentity, type AdminIdentity } from "./website-session";
import { productionModuleStatus } from "./production-module-status";
import { AdminShellFrame } from "./admin-shell-frame";
import { redirect } from "next/navigation";
import { apiOrigin } from "./api/admin/[...path]/handler";
import { organizationAccess, organizationWebsiteBrand } from "../../../user-web/src/app/organization/workbench-access";
import { OrganizationDocument } from "../../../user-web/src/app/organization/context-panel";
import type { LicenseStatus, Organization } from "../../../user-web/src/app/organization/licensing-client";

export function AdminOrganizationLayout({
  currentPath,
  children,
  org,
  license,
  identity,
}: {
  readonly currentPath: string;
  readonly children: ReactNode;
  readonly org: Organization;
  readonly license: LicenseStatus;
  readonly identity: WebsiteIdentity;
}) {
  return (
    <OrganizationDocument organizationId={org.id} organizationName={org.name} brand={organizationWebsiteBrand(org, license.brand)}>
      <AdminShellFrame
        currentPath={currentPath}
        institution={organizationWebsiteBrand(org, license.brand)}
        campusDirectory={identity.campusDirectory === true}
        platformOperations={identity.platformOperations === true}
      >
        {children}
      </AdminShellFrame>
    </OrganizationDocument>
  );
}

export async function AdminShell({
  currentPath,
  children,
}: {
  readonly currentPath: string;
  readonly children: ReactNode | ((identity: AdminIdentity) => ReactNode);
}) {
  const {
    org,
    status: license,
  } = await organizationAccess(apiOrigin(), true, "INSTITUTION_ADMIN");
  if (license.status !== "ACTIVE") redirect("/admin/licensing");
  const identity = await requireAdminWebsiteIdentity(org.id);
  const status =
    process.env.NODE_ENV === "production" ? productionModuleStatus(currentPath) : undefined;
  const content = typeof children === "function" ? children(identity) : children;
  return (
    <AdminOrganizationLayout currentPath={currentPath} org={org} license={license} identity={identity}>
      {status ? (
        <section data-module-status={status.status}>
          <header data-page-hero>
            <h1>{status.title}</h1>
            <p>这项功能尚未开通。</p>
          </header>
          <p>已开通的服务可从侧栏进入。如需帮助，请联系机构负责人。</p>
        </section>
      ) : (
        content
      )}
    </AdminOrganizationLayout>
  );
}
