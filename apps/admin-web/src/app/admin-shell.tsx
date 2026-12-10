import type { ReactNode } from "react";
import type { WebsiteIdentity } from "../../../../packages/contracts/src/website-role";
import { requireAdminWebsiteIdentity } from "./website-session";
import { productionModuleStatus } from "./production-module-status";
import { AdminShellFrame } from "./admin-shell-frame";
import { redirect } from "next/navigation";
import { apiOrigin } from "./api/admin/[...path]/handler";
import { organizationAccess } from "../../../user-web/src/app/organization/workbench-access";
import {
  OrganizationBar,
  OrganizationDocument,
} from "../../../user-web/src/app/organization/context-panel";
import { safePublicAsset } from "../../../user-web/src/app/organization/licensing-client";

export async function AdminShell({
  currentPath,
  children,
}: {
  readonly currentPath: string;
  readonly children: ReactNode | ((identity: WebsiteIdentity) => ReactNode);
}) {
  const {
    org,
    context,
    status: license,
  } = await organizationAccess(apiOrigin(), true, "INSTITUTION_ADMIN");
  if (license.status !== "ACTIVE") redirect("/admin/licensing");
  const identity = await requireAdminWebsiteIdentity(org.id);
  const status =
    process.env.NODE_ENV === "production" ? productionModuleStatus(currentPath) : undefined;
  const content = typeof children === "function" ? children(identity) : children;
  const brand = {
    slug: org.slug,
    name: license.brand?.name || org.name,
    logo: safePublicAsset(license.brand?.logo),
  };
  return (
    <OrganizationDocument organizationId={org.id}>
      <AdminShellFrame
        currentPath={currentPath}
        institution={brand}
        campusDirectory={identity.campusDirectory === true}
        platformOperations={identity.platformOperations === true}
      >
        <OrganizationBar org={org} status={license} owner={context.owner} />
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
      </AdminShellFrame>
    </OrganizationDocument>
  );
}
