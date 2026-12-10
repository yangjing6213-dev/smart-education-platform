import type { Metadata } from "next";
import { AdminShell } from "../../admin-shell";
import { ResourcesPanel } from "./resources-panel";
import { StaffLibraryPanel } from "../staff-library-panel";
import { ContentPanel } from "../content/content-panel";
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "校区资源" };

export default function ResourcesPage() {
  const localPreview =
    process.env.TASK20_NEXT_ADMIN_SERVICE_PORT === "4319" &&
    !process.env.ADMIN_WEB_NEST_API_BASE_URL;

  return (
    <AdminShell currentPath="/admin/resources">
      {localPreview ? (
        <ResourcesPanel baseUrl="http://127.0.0.1:4319" />
      ) : (
        <>
          <StaffLibraryPanel kind="RESOURCE" />
          <div id="campus-files"><ContentPanel mode="files" heading="资源文件与附件" embedded /></div>
        </>
      )}
    </AdminShell>
  );
}
