import type { Metadata } from "next";
import { SiteBreadcrumb, SiteFooter, SiteHeader } from "../../visitor/site-header";
import { PracticePanel } from "./practice-panel";
import styles from "../learning/learning-panel.module.css";
export const metadata: Metadata = {
  title: "陪伴练习",
  description: "在家长监督下先尝试，再按需要逐层获取提示并完成巩固。",
};
export default function PracticePage() {
  return (
    <>
      <SiteHeader active="parent-learning" />
      <main className={styles.main} id="main-content">
        <div className={styles.container}>
          <SiteBreadcrumb current="陪伴练习" />
          <header data-page-hero>
            <h1>陪伴练习</h1>
            <p>先自己试一试，需要时逐层获得提示，再完成巩固练习。</p>
          </header>
          <PracticePanel />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
