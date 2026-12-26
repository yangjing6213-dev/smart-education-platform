"use client";

import { Triangle } from "lucide-react";
import { useOrganizationBrand } from "../../../organization/context-panel";
import { useWebsiteIdentity } from "../../website-session-context";
import styles from "./parent-home.module.css";

const services = [
  { href: "/web/parent/growth-trail", title: "今日成长轨迹" },
  { href: "/web/parent/homework", title: "课后作业" },
  { href: "/web/parent/pickup", title: "接送授权" },
  { href: "/web/parent/leave", title: "请假申请" },
] as const;

export function FamilyServices({ children }: { children: React.ReactNode }) {
  const identity = useWebsiteIdentity();
  const brand = useOrganizationBrand();
  const common = services.filter(({ href }) => identity?.services.some(item => item.href === href));
  return (
    <header className="role-day" data-tongxin={brand?.homeHref === "/home" || undefined}>
      <div className="school-day-summary">{children}</div>
      <nav aria-labelledby="parent-services-title" className="school-day-actions">
        <span id="parent-services-title" className="school-day-label">常用服务</span>
        {common.map(({ href, title }, index) => (
          <a key={href} className={index === 0 ? "school-day-primary" : "school-day-secondary"} href={href}>
            {title}<Triangle className={styles.entryTriangle} aria-hidden="true" size={12} fill="currentColor" />
          </a>
        ))}
      </nav>
    </header>
  );
}
