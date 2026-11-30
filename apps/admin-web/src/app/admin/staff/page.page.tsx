import type { Metadata } from "next";
import { AdminShell } from "../../admin-shell";
import { ManagedAccountsPanel } from "../accounts/managed-accounts-panel";

export const metadata: Metadata = { title: "老师账号" };

export default function StaffMembersPage() {
  return <AdminShell currentPath="/admin/staff"><ManagedAccountsPanel roleFilter="STAFF" /></AdminShell>;
}
