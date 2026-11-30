import type { Metadata } from "next";
import { AdminShell } from "../../admin-shell";
import { StaffOperationsPanel } from "./staff-operations-panel";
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
          <p className={styles.notice}>
            本页变更保存在当前页面，离开或刷新后重置。
          </p>
        </header>
        <StaffOperationsPanel />
      </main>
    </AdminShell>
  );
}
