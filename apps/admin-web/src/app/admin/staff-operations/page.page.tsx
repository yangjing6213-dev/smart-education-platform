import type { Metadata } from "next";
import { AdminShell } from "../../admin-shell";
import { CampusStaffOperationsPanel } from "./campus-staff-operations-panel";
import styles from "./staff-operations.module.css";

export const metadata: Metadata = { title: "老师支持与招聘" };

export default function StaffOperationsPage() {
  return (
    <AdminShell currentPath="/admin/staff-operations">
      <main className={styles.page}>
        <header className={styles.header} data-page-hero>
          <p className={styles.eyebrow}>老师管理</p>
          <h1>老师支持与招聘</h1>
          <p>记录工作材料、开展人工工作回顾，并维护招聘跟进进度。</p>
        </header>
        <CampusStaffOperationsPanel />
      </main>
    </AdminShell>
  );
}
