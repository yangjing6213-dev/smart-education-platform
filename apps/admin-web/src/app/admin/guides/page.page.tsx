import type { Metadata } from "next";
import { AdminShell } from "../../admin-shell";
import { GuidesPanel } from "./guides-panel";
import { StaffLibraryPanel } from "../staff-library-panel";
import { ContentPanel } from "../content/content-panel";
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "校区管理规范" };

export default function AdminGuidesPage() {
  return (
    <AdminShell currentPath="/admin/guides">
      {process.env.TASK20_NEXT_ADMIN_SERVICE_PORT === "4319" &&
      !process.env.ADMIN_WEB_NEST_API_BASE_URL ? (
        <GuidesPanel />
      ) : (
        <>
          <StaffLibraryPanel kind="GUIDE" />
          <ContentPanel mode="files" heading="校区管理规范附件" embedded />
        </>
      )}
    </AdminShell>
  );
}
