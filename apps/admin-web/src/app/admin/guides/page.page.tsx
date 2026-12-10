import type { Metadata } from "next";
import { AdminShell } from "../../admin-shell";
import { CampusFilesPanel } from "../content/campus-files-panel";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "校区管理规范" };

export default function AdminGuidesPage() {
  return (
    <AdminShell currentPath="/admin/guides">
      <CampusFilesPanel folder="guides" />
    </AdminShell>
  );
}
