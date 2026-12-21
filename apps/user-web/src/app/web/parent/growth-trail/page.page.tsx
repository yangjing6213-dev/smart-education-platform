import { SiteBreadcrumb, SiteFooter, SiteHeader } from "../../visitor/site-header";
import styles from "../binding/parent-binding-panel.module.css";
import { TrailPanel } from "../../growth-trail/trail-panel";

export const metadata = { title: "今日成长轨迹", robots: { index: false, follow: false } };

export default function ParentGrowthTrail() {
  return (
    <>
      <SiteHeader active="parent-growth-trail" />
      <main className={styles.main} id="main-content">
        <div className={styles.container}>
          <SiteBreadcrumb current="今日成长轨迹" />
          <TrailPanel role="parent" />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
