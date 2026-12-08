"use client";

import {
  BookOpenCheck,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  FileText,
  LayoutDashboard,
  LibraryBig,
  ScanLine,
  UserRoundCheck,
} from "lucide-react";
import Link from "next/link";
import { useWebsiteIdentity } from "../website-session-context";
import { DirectionIcon } from "../direction-icon";
import styles from "../parent/leave/leave-panel.module.css";

const staffLinks = [
  { page: "workbench", href: "/web/staff/workbench", label: "老师工作台", icon: LayoutDashboard },
  { page: "attendance", href: "/web/staff/attendance", label: "考勤打卡", icon: ClipboardCheck },
  { page: "supplies", href: "/web/staff/supplies", label: "物资申请", icon: ClipboardList },
  { page: "students", href: "/web/staff/students", label: "班级学生名单", icon: UserRoundCheck },
  { page: "binding", href: "/web/staff/binding", label: "关系审核", icon: UserRoundCheck },
  { page: "daily", href: "/web/staff/daily", label: "工作日报", icon: FileText },
  { page: "monthly", href: "/web/staff/monthly", label: "班级月度总结", icon: CalendarDays, access: "monthly" },
  { page: "child-monthly", href: "/web/staff/child-monthly", label: "孩子个人月报", icon: FileText, access: "monthly" },
  { page: "care", href: "/web/staff/care", label: "发布成长记录", icon: ClipboardList },
  { page: "care-review", href: "/web/staff/care-review", label: "成长记录审核", icon: ClipboardCheck },
  { page: "leave", href: "/web/staff/leave", label: "请假审核", icon: CalendarDays },
  { page: "pickup", href: "/web/staff/pickup", label: "接送核验", icon: ScanLine, access: "pickup" },
  { page: "resources", href: "/web/staff/resources", label: "教学资源", icon: LibraryBig, access: "library" },
  { page: "guides", href: "/web/staff/guides", label: "新老师指南", icon: BookOpenCheck, access: "library" },
] as const;

export function StaffNavigation({
  active,
}: Readonly<{ active: (typeof staffLinks)[number]["page"] }>) {
  const identity = useWebsiteIdentity();
  const libraryOnly = active === "resources" || active === "guides";
  const allowed = new Set(identity?.services.map(service => service.href) ?? []);
  const links = staffLinks.filter(link => {
    if (libraryOnly && link.page !== "resources" && link.page !== "guides") return false;
    return allowed.has(link.href);
  });
  if (!identity || identity.role !== "staff") return null;

  return (
    <nav className={styles.sidebar} aria-label="老师任务" data-library-navigation={libraryOnly || undefined}>
      <p>老师任务</p>
      {links.map(({ page, icon: Icon, href, label }) => (
        <Link
          aria-current={active === page ? "page" : undefined}
          data-staff-pickup-navigation={page === "pickup" ? "" : undefined}
          href={href}
          key={href}
          prefetch={false}
        >
          <Icon aria-hidden="true" focusable="false" size={16} />
          <span>{label}</span>
          <DirectionIcon />
        </Link>
      ))}
      <Link href="/web/usage-guide" prefetch={false}>
        <BookOpenCheck aria-hidden="true" focusable="false" size={16} /><span>使用指导</span><DirectionIcon />
      </Link>
      <Link href="/web/account" prefetch={false}>
        <UserRoundCheck aria-hidden="true" focusable="false" size={16} /><span>我的账号</span><DirectionIcon />
      </Link>
    </nav>
  );
}
