import type { Metadata } from "next";
import { AdminShell } from "../../admin-shell";
import { ContentPanel } from "../content/content-panel";

export const metadata: Metadata = { title: "展示文件管理" };

export default function FilesPage() {
  return (
    <AdminShell currentPath="/admin/home-content">
      <ContentPanel mode="files" heading="展示文件管理" />
    </AdminShell>
  );
}
