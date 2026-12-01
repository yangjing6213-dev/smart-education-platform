import type { Metadata } from "next";
import { SiteBreadcrumb, SiteFooter, SiteHeader } from "../../visitor/site-header";
import styles from "../binding/parent-binding-panel.module.css";
import { ParentFeesPanel } from "./parent-fees-panel";

export const metadata: Metadata = {
  title: "费用资料",
  description: "查看已审核关系内的费用资料与费用流水。",
};

export default function ParentFeesPage() {
  return (
    <>
      <SiteHeader active="parent-fees" />
      <main className={styles.main} id="main-content">
        <div className={styles.container}>
          <SiteBreadcrumb current="费用资料" />
          <header data-page-hero><p className={styles.eyebrow}>家长服务</p><h1>费用资料</h1><p className={styles.intro}>查看已审核关系内的费用资料与流水，了解各项记录和核对摘要。</p></header>

          <ParentFeesPanel />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
