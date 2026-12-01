import { PersistentStaffCredentialsPanel } from "./persistent-staff-credentials-panel";
import type { Metadata } from "next";
import { AdminShell } from "../../admin-shell";
import { StaffCredentialsPanel } from "./staff-credentials-panel";
import styles from "./staff-credentials.module.css";

export const metadata: Metadata = { title: "老师资格证照" };

type PageProps = Readonly<{
  searchParams: Promise<{ localServicePort?: string }>;
}>;

const LOCAL_SERVICE_PORTS = new Set(["4317", "4319"]);

export default async function StaffCredentialsPage({ searchParams }: PageProps) {
  if (process.env.NODE_ENV === "production" || !process.env.TASK20_NEXT_ADMIN_SERVICE_PORT) return <AdminShell currentPath="/admin/staff-credentials"><PersistentStaffCredentialsPanel/></AdminShell>;
  const query = await searchParams;
  const port = process.env.TASK20_NEXT_ADMIN_SERVICE_PORT ?? query.localServicePort ?? "4317";
  const servicePort = LOCAL_SERVICE_PORTS.has(port) ? Number(port) : null;

  return (
    <AdminShell currentPath="/admin/staff-credentials">
      <main className={styles.page}>

        <header className={styles.header} data-page-hero>

          <h1>老师资格证照</h1>
          <p>查看校区内固定示例资格材料，并维护签发与到期日期。</p>

        </header>
        {servicePort !== null ? (
          <StaffCredentialsPanel servicePort={servicePort} />
        ) : (
          <section className={styles.stateCard} role="alert">
            <h2>无法连接资格材料服务</h2>
            <p>当前服务地址不在允许范围内，请从管理工作台重新打开页面。</p>
          </section>
        )}
      </main>
    </AdminShell>
  );
}
