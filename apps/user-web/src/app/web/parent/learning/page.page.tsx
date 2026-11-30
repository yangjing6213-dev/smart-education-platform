import type { Metadata } from "next";
import { SiteBreadcrumb, SiteFooter, SiteHeader } from "../../visitor/site-header";
import { ParentLearningPanel } from "./learning-panel";
import styles from "./learning-panel.module.css";

export const metadata: Metadata = {
  title: "家长学习摘要",
  description: "查看已审核关系对应的学习摘要与陪伴设置。",
};

export default function ParentLearningPage() {
  return (
    <>
      <SiteHeader active="parent-learning" />
      <main className={styles.main} id="main-content">
        <div className={styles.container}>
          <SiteBreadcrumb current="家长学习摘要" />
          <p className={styles.eyebrow}>家长服务</p>
          <header data-page-hero><h1>孩子学习摘要</h1></header>
          <p className={styles.intro}>
            仅汇总已审核关系下的练习时长、完成情况和知识点，方便家长陪伴孩子继续学习。
          </p>
          <p className={styles.notice}>
            当前学习记录在服务重启后会清空；联系意向请与老师确认。
          </p>
          <ParentLearningPanel />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
