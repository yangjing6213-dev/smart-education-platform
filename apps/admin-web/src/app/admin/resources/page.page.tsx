import type { Metadata } from "next";
import { AdminShell } from "../../admin-shell";
import { CampusFilesPanel } from "../content/campus-files-panel";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "校区资源" };

export default function AdminResourcesPage() {
  return (
    <AdminShell currentPath="/admin/resources">
      <CampusFilesPanel folder="resources" />
    </AdminShell>
  );
}
