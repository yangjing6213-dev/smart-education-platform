import { WebsitePeopleSearch } from "../../people-search";
import { ChildProfilesPanel } from "./child-profiles-panel";
import { BookOpen, CalendarDays, ClipboardList, Link2, ReceiptText, ScanLine, Triangle } from "lucide-react";
import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "../../visitor/site-header";
import sharedStyles from "../binding/parent-binding-panel.module.css";
import { ParentHealthPanel } from "./parent-health-panel";
import { ParentHomePanel } from "./parent-home-panel";
import { ParentNoticesPanel } from "./parent-notices-panel";
import styles from "./parent-home.module.css";

export const metadata: Metadata = {
  title: "家长首页",
  description: "查看成长记录、通知与健康跟进摘要，进入关系授权和孩子学习摘要。",
};

const quickLinks = [
  { href: "#parent-care", label: "成长记录" },
  { href: "#parent-notices", label: "通知与确认" },
  { href: "#parent-health", label: "健康跟进摘要" },
] as const;

const services = [
  { href: "/web/parent/reviews", title: "我的评价", description: "分享体验并查看审核和公开状态", icon: ClipboardList },
  { href: "/web/parent/pickup", title: "接送安排", description: "管理接送授权与现场凭证", icon: ScanLine },
  { href: "/web/parent/leave", title: "请假申请", description: "提交请假并查看审核结果", icon: CalendarDays },
  { href: "/web/parent/learning", title: "孩子学习摘要", description: "查看练习完成情况与知识点", icon: BookOpen },
  { href: "/web/parent/monthly", title: "月度反馈", description: "查看机构发布的月度摘要", icon: ClipboardList },
  { href: "/web/parent/fees", title: "费用资料", description: "查看费用明细与核对记录", icon: ReceiptText },
  { href: "/web/parent/binding", title: "关系绑定与授权", description: "查看关系审核并管理授权", icon: Link2 },
  { href: "/web/usage-guide", title: "使用指导", description: "查看家长常用操作的步骤", icon: BookOpen },
] as const;

export default function ParentHomePage() {
  return (
    <>
      <SiteHeader active="parent-home" />
      <main className={`${sharedStyles.main} ${styles.homeMain}`} id="main-content">
        <div className={`${sharedStyles.container} ${styles.homeContainer}`}>
          <header className={styles.homeHeading} data-page-hero>
            <div>
              <h1>家长首页</h1>
              <p className={styles.homeIntro}>查看成长记录与机构通知，办理接送和请假。</p>
            </div>

            <nav aria-label="本页内容" className={styles.quickLinks}>
              {quickLinks.map(({ href, label }) => (
                <a href={href} key={href}>
                  {label}
                  <Triangle aria-hidden="true" className={styles.quickTriangle}
                    fill="currentColor" focusable="false" size={12} />
                </a>
              ))}
            </nav>
          </header>

          <WebsitePeopleSearch role="parent" />
          <nav aria-labelledby="parent-services-title" className={styles.serviceNavigation}>
            <h2 id="parent-services-title">常用服务</h2>
            <ul className={styles.entryGrid}>
              {services.map(({ href, title, description, icon: Icon }) => (
                <li key={href}>
                  <a aria-label={title} className={styles.entryCard} href={href}>
                    <span className={styles.entryIcon}>
                      <Icon aria-hidden="true" focusable="false" size={21} />
                    </span>
                    <span className={styles.entryText}>
                      <strong>{title}</strong>
                      <span>{description}</span>
                    </span>
                    <Triangle aria-hidden="true" className={styles.entryTriangle}
                      fill="currentColor" focusable="false" size={12} />
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <ChildProfilesPanel />
          <div className={styles.services}>
            <ParentHomePanel />
            <div className={styles.secondaryServices}>
              <ParentNoticesPanel />
              <ParentHealthPanel />
            </div>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
