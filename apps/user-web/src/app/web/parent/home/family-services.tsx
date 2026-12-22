"use client";

import { Triangle } from "lucide-react";
import { useOrganizationBrand } from "../../../organization/context-panel";
import { TongxinIcon } from "../../tongxin-icon";
import { useWebsiteIdentity } from "../../website-session-context";
import styles from "./parent-home.module.css";

const services = [
  { href: "/web/parent/growth-trail", title: "今日成长轨迹", icon: "book" },
  { href: "/web/parent/homework", title: "课后作业", icon: "book" },
  { href: "/web/parent/pickup", title: "接送授权", icon: "pickup" },
  { href: "/web/parent/leave", title: "请假申请", icon: "calendar" },
  { href: "/web/parent/learning", title: "学习摘要", icon: "book" },
  { href: "/web/parent/monthly", title: "月度反馈", icon: "file" },
  { href: "/web/parent/fees", title: "费用资料", icon: "list" },
  { href: "/web/parent/binding", title: "关系绑定与授权", icon: "users" },
  { href: "/web/usage-guide", title: "使用指导", icon: "info" },
] as const;

const sections = [
  { href: "#parent-care", label: "成长记录" },
  { href: "#parent-notices", label: "通知与确认" },
  { href: "#parent-health", label: "健康跟进摘要" },
];

export function FamilyServices({ children }: { children: React.ReactNode }) {
  const identity = useWebsiteIdentity();
  const brand = useOrganizationBrand();
  const available = services.filter(({ href }) =>
    href === "/web/usage-guide" || identity?.services.some(item => item.href === href));
  const common = available.filter(link => link.icon === "pickup" || link.icon === "calendar" || link.href === "/web/parent/growth-trail" || link.href === "/web/parent/homework");
  const more = available.filter(link => !common.some(item => item.href === link.href));
  return <>
    <header className="role-day" data-tongxin={brand?.homeHref === "/home" || undefined}>
      <div className="school-day-summary">{children}</div>
      <nav aria-labelledby="parent-services-title" className="school-day-actions">
        <span id="parent-services-title" className="school-day-label">常用服务</span>
        {common.map(({ href, title }, index) => (
          <a key={href} className={index === 0 ? "school-day-primary" : "school-day-secondary"} href={href}>
            {title}<Triangle className={styles.entryTriangle} aria-hidden="true" size={12} fill="currentColor" />
          </a>
        ))}
        <details className={styles.more}>
          <summary>更多服务</summary>
          <ul className={styles.entryGrid}>
            {more.map(({ href, title, icon }) => (
              <li key={href}>
                <a aria-label={title} className={styles.entryCard} href={href}>
                  <TongxinIcon name={icon} size={18} />
                  <strong>{title}</strong>
                  <Triangle aria-hidden="true" className={styles.entryTriangle} fill="currentColor" size={12} />
                </a>
              </li>
            ))}
          </ul>
        </details>
      </nav>
    </header>
    <nav aria-label="本页内容" className={styles.quickLinks}>
      {sections.map(({ href, label }) => (
        <a href={href} key={href}>
          {label}
          <Triangle aria-hidden="true" className={styles.quickTriangle} fill="currentColor" size={11} />
        </a>
      ))}
    </nav>
  </>;
}
