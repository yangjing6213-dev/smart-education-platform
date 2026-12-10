import type { Metadata } from "next";
import { AdminShell } from "../../admin-shell";
import { CampusStaffOperationsPanel } from "./campus-staff-operations-panel";
import styles from "./staff-operations.module.css";

export const metadata: Metadata = { title: "老师工作管理" };

export default function StaffOperationsPage() {
  return (
    <AdminShell currentPath="/admin/staff-operations">
      <main className={styles.page}>
        <header className={styles.header} data-page-hero>
          <p className={styles.eyebrow}>老师管理</p>
          <h1>老师工作管理</h1>
          <p>记录老师的工作表现、表扬奖励与人工处理事项，提交给负责人核对。</p>
        </header>
        <CampusStaffOperationsPanel />
      </main>
    </AdminShell>
  );
}
