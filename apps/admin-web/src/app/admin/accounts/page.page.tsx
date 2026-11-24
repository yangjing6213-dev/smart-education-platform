import type { Metadata } from "next";
import { AdminShell } from "../../admin-shell";
import { ManagedAccountsPanel } from "./managed-accounts-panel";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "账号管理" };

export default function AdminAccountsPage() {
  return (
    <AdminShell currentPath="/admin/accounts">
      <ManagedAccountsPanel />
    </AdminShell>
  );
}
