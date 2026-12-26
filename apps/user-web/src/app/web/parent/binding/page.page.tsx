import type { Metadata } from "next";
import { SiteBreadcrumb, SiteFooter, SiteHeader } from "../../visitor/site-header";
import { ParentBindingPanel } from "./parent-binding-panel";
import styles from "./parent-binding-panel.module.css";

export const metadata: Metadata = {
  title: "家长服务",
  description: "选择可申请关联的学生，提交关系申请并查看审核状态。",
};

export default function ParentBindingPage() {
  return (
    <>
      <SiteHeader active="parent-binding" />
      <main className={styles.main} id="main-content">
        <div className={styles.container}>
          <SiteBreadcrumb current="家长服务" />
          <header data-page-hero><p className={styles.eyebrow}>家长服务</p><h1>家长关系绑定</h1><p className={styles.intro}>
            查看已绑定的孩子和关系申请进度。
          </p></header>
          <p className={styles.notice}>
            已绑定的孩子无需重复申请。如需关联其他孩子，请先联系校区获取邀请。
          </p>
          <ParentBindingPanel />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
