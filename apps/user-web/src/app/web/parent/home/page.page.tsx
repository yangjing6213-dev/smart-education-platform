import { WebsitePeopleSearch } from "../../people-search";
import { ChildProfilesPanel } from "./child-profiles-panel";
import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "../../visitor/site-header";
import sharedStyles from "../binding/parent-binding-panel.module.css";
import { ParentHomePanel } from "./parent-home-panel";
import styles from "./parent-home.module.css";

export const metadata: Metadata = {
  title: "家长首页",
  description: "查看成长记录、通知与健康跟进摘要，进入关系授权和孩子学习摘要。",
};

export default function ParentHomePage() {
  return (
    <>
      <SiteHeader active="parent-home" />
      <main className={`${sharedStyles.main} ${styles.homeMain}`} id="main-content">
        <div className={`${sharedStyles.container} ${styles.homeContainer}`}>
          <ParentHomePanel />
          <WebsitePeopleSearch role="parent" />
          <ChildProfilesPanel />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
