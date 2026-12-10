import type { Metadata } from "next";
import { AdminShell } from "../../admin-shell";
import { AdminWorkbenchPanel } from "./admin-workbench-panel";

export const metadata: Metadata = { title: "管理员工作台" };
export const dynamic = "force-dynamic";

export default function AdminWorkbenchPage() {
  return (
    <AdminShell currentPath="/admin/workbench">
      <AdminWorkbenchPanel />
    </AdminShell>
  );
}
