import { SiteBreadcrumb, SiteFooter, SiteHeader } from "../../visitor/site-header";
import styles from "../binding/parent-binding-panel.module.css";
import { TrailPanel } from "../../growth-trail/trail-panel";

export const metadata = { title: "课后作业", robots: { index: false, follow: false } };

export default function ParentHomework() {
  return (
    <>
      <SiteHeader active="parent-homework" />
      <main className={styles.main} id="main-content">
        <div className={styles.container}>
          <SiteBreadcrumb current="课后作业" />
          <TrailPanel role="parent" kind="homework" />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
