import type { Metadata } from "next";
import { SiteBreadcrumb, SiteFooter, SiteHeader } from "../../visitor/site-header";
import styles from "../binding/parent-binding-panel.module.css";
import { ParentMonthlyPanel } from "./parent-monthly-panel";

export const metadata: Metadata = {
  title: "孩子个人月报",
  description: "按已批准绑定孩子查看机构审核发布的个人月报，并确认知悉。",
};

export default function ParentMonthlyPage() {
  return (
    <>
      <SiteHeader active="parent-monthly" />
      <main className={styles.main} id="main-content">
        <div className={styles.container}>
          <SiteBreadcrumb current="孩子个人月报" />
          <p className={styles.eyebrow}>家长服务</p>
          <header data-page-hero><h1>孩子个人月报</h1></header>
          <p className={styles.intro}>
            选择已批准绑定的孩子，回顾机构审核发布的个人月度摘要，并确认知悉。
          </p>

          <ParentMonthlyPanel />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
