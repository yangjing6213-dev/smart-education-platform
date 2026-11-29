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
import { useEffect, useState } from "react";
import Link from "next/link";
import { projectIdentity } from "../../../local-synthetic/invite-session";
import { DirectionIcon } from "../direction-icon";
import styles from "../parent/leave/leave-panel.module.css";

const staffLinks = [
  { page: "workbench", href: "/web/staff/workbench", label: "员工工作台", icon: LayoutDashboard },
  { page: "binding", href: "/web/staff/binding", label: "关系审核", icon: UserRoundCheck },
  { page: "daily", href: "/web/staff/daily", label: "工作日报", icon: FileText },
  { page: "monthly", href: "/web/staff/monthly", label: "班级月度总结", icon: CalendarDays, access: "monthly" },
  { page: "child-monthly", href: "/web/staff/child-monthly", label: "孩子个人月报", icon: FileText, access: "monthly" },
  { page: "care", href: "/web/staff/care", label: "成长记录", icon: ClipboardList },
  { page: "care-review", href: "/web/staff/care-review", label: "成长记录审核", icon: ClipboardCheck },
  { page: "leave", href: "/web/staff/leave", label: "请假审核", icon: CalendarDays },
  { page: "pickup", href: "/web/staff/pickup", label: "接送核验", icon: ScanLine, access: "pickup" },
  { page: "resources", href: "/web/staff/resources", label: "教学资源", icon: LibraryBig, access: "library" },
  { page: "guides", href: "/web/staff/guides", label: "新员工指南", icon: BookOpenCheck, access: "library" },
] as const;

export function StaffNavigation({
  active,
}: Readonly<{ active: (typeof staffLinks)[number]["page"] }>) {
  const [navigationAccess, setNavigationAccess] = useState<{
    page: typeof active;
    monthly: boolean;
    pickup: boolean;
    library: boolean;
  } | null>(null);
  useEffect(() => {
    let disposed = false;
    const controller = new AbortController();
    async function readAccess(): Promise<void> {
      let monthly = false;
      let pickup = false;
      let library = false;
      try {
        const response = await fetch("/api-local/me", {
          credentials: "same-origin",
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
        });
        if (!response.ok) throw new Error("Identity unavailable");
        const payload: unknown = await response.json();
        if (typeof payload !== "object" || payload === null || !("data" in payload))
          throw new Error("Identity unavailable");
        const hrefs = new Set(
          projectIdentity(payload.data).services.map((service) => service.href),
        );
        monthly = hrefs.has("/web/staff/monthly");
        pickup = hrefs.has("/web/staff/pickup");
        library = hrefs.has("/web/staff/resources");
      } catch {
        // Navigation stays closed without changing the user's login state.
      }
      if (!disposed) setNavigationAccess({ page: active, monthly, pickup, library });
    }
    void readAccess();
    return () => {
      disposed = true;
      controller.abort();
    };
  }, [active]);
  const libraryOnly = active === "resources" || active === "guides";
  const access = navigationAccess?.page === active ? navigationAccess : null;
  const links = staffLinks.filter((link) => {
    const permission = "access" in link ? link.access : undefined;
    if (libraryOnly && permission !== "library") return false;
    return permission === undefined || access?.[permission] === true;
  });
  if (links.length === 0) return null;

  return (
    <nav className={styles.sidebar} aria-label="员工服务" data-library-navigation={libraryOnly || undefined}>
      <p>{libraryOnly ? "员工资料" : "员工服务"}</p>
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
    </nav>
  );
}
