import type { ReactNode } from "react";
import { requireAdminWebsiteIdentity } from "./website-session";
import { productionModuleStatus } from "./production-module-status";
import { AdminShellFrame } from "./admin-shell-frame";

export async function AdminShell({ currentPath, children }: { readonly currentPath: string; readonly children: ReactNode }) {
  const identity=await requireAdminWebsiteIdentity();
  const status = process.env.NODE_ENV === "production" ? productionModuleStatus(currentPath) : undefined;
  return <AdminShellFrame currentPath={currentPath} campusDirectory={identity.campusDirectory===true} platformOperations={identity.platformOperations===true}>{status ? <section data-module-status={status.status}>
    <header data-page-hero><h1>{status.title}</h1><p>这项功能尚未开通。</p></header>
    <p>已开通的服务可从侧栏进入。如需帮助，请联系机构负责人。</p>
  </section> : children}</AdminShellFrame>;
}
