import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "../../visitor/site-header";
import sharedStyles from "../binding/parent-binding-panel.module.css";
import { ParentHomePanel } from "./parent-home-panel";
import styles from "./parent-home.module.css";

export const metadata: Metadata = {
  title: "家长首页",
  description: "查看孩子的成长记录与学园消息，办理接送、请假等服务。",
};

export default function ParentHomePage() {
  return (
    <>
      <SiteHeader active="parent-home" />
      <main className={`${sharedStyles.main} ${styles.homeMain}`} id="main-content">
        <div className={`${sharedStyles.container} ${styles.homeContainer}`}>
          <ParentHomePanel />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
