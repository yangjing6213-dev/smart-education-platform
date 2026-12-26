import type { Metadata } from "next";
import { AdminShell } from "../../admin-shell";
import { CampusFilesPanel } from "../content/campus-files-panel";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "教师培训指南" };

export default function AdminGuidesPage() {
  return (
    <AdminShell currentPath="/admin/guides">
      <CampusFilesPanel folder="guides" />
    </AdminShell>
  );
}
