import type { Metadata } from "next";
import { SiteBreadcrumb, SiteFooter, SiteHeader } from "../../visitor/site-header";
import styles from "../binding/parent-binding-panel.module.css";
import { ParentPickupPanel } from "./parent-pickup-panel";

export const metadata: Metadata = {
  title: "接送安排",
  description: "管理已审核关系内的接送授权，查看现场凭证与接送历史。",
};

export default function ParentPickupPage() {
  return (
    <>
      <SiteHeader active="parent-pickup" />
      <main className={styles.main} id="main-content">
        <div className={styles.container}>
          <SiteBreadcrumb current="接送安排" />
          <p className={styles.eyebrow}>家长服务 · 邀请账号</p>
          <header data-page-hero><h1>接送安排</h1></header>
          <p className={styles.intro}>提前安排接送人，管理临时或常用授权，查看已完成的接送记录。</p>

          <ParentPickupPanel />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
