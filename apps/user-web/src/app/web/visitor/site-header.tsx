"use client";

import { DirectionIcon } from "../direction-icon";
import { Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useWebsiteIdentity } from "../website-session-context";
import { WebsiteBreadcrumb, WebsiteFooterLinks } from "../../../../../../packages/brand-assets/website-navigation";
import { SiteUserInbox } from "../site-inbox";
import { useOrganizationBrand } from "../../organization/context-panel";
import { safePublicAsset } from "../../organization/licensing-client";

export type VisitorSection =
  | "login"
  | "home"
  | "institution"
  | "day-flow"
  | "contact"
  | "terms"
  | "parent-learning"
  | "parent-binding"
  | "parent-home"
  | "parent-fees"
  | "parent-monthly"
  | "parent-pickup"
  | "parent-leave"
  | "staff-care"
  | "staff-workbench"
  | "staff-leave"
  | "account";

const visitorLinks: readonly {
  readonly href: string;
  readonly label: string;
}[] = [
  { href: "/home", label: "首页" },
  { href: "/home#visitor-campus-activity", label: "学园动态" },
  { href: "/web/visitor/institution", label: "学园介绍" },
  { href: "/web/visitor/day-flow", label: "服务方向" },
  { href: "/web/visitor/contact", label: "联系我们" },
  { href: "/web/login", label: "账号登录" },
];

const parentLinks: typeof visitorLinks = [
  { href: "/web/parent/home", label: "家长首页" },
  { href: "/web/parent/learning", label: "学习摘要" },
  { href: "/web/parent/binding", label: "关系绑定" },
  { href: "/web/parent/fees", label: "费用资料" },
  { href: "/web/parent/monthly", label: "月度反馈" },
  { href: "/web/parent/pickup", label: "接送安排" },
  { href: "/web/parent/leave", label: "请假申请" },
  { href: "/web/parent/reviews", label: "我的评价" },
  { href: "/web/account", label: "我的账号" },
];

const staffLinks: typeof visitorLinks = [
  { href: "/web/staff/workbench", label: "老师工作台" },
  { href: "/web/staff/students", label: "班级学生名单" },
  { href: "/web/staff/binding", label: "关系审核" },
  { href: "/web/staff/daily", label: "工作日报" },
  { href: "/web/staff/care", label: "发布成长记录" },
  { href: "/web/staff/care-review", label: "成长记录审核" },
  { href: "/web/staff/leave", label: "请假审核" },
  { href: "/web/account", label: "我的账号" },
];

export function SiteHeader({ active }: { readonly active: VisitorSection }) {
  const [open, setOpen] = useState(false);
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const currentHref = pathname === "/" ? "/home" : pathname;
  const MenuIcon = open ? X : Menu;
  const identity = useWebsiteIdentity();
  const org=useOrganizationBrand();
  const isParent = active.startsWith("parent-")||(active==="account"&&identity?.role==="parent");
  const isStaff = active.startsWith("staff-")||(active==="account"&&identity?.role==="staff");
  const roleHomeLabel = identity?.role === "staff" ? "老师工作台" : identity?.role === "parent" ? "家长首页" : "机构管理工作台";
  const roleLinks = isParent ? parentLinks : isStaff ? staffLinks : active === "account" ? [
    { href: identity?.workbenchHref ?? "/web/workspace", label: roleHomeLabel },
    { href: "/web/account", label: "我的账号" },
  ] : visitorLinks;
  const links = !isParent && !isStaff ? roleLinks : roleLinks.filter(link =>
    link.href === "/web/account" || link.href === identity?.workbenchHref ||
    identity?.services.some(service => service.href === link.href));
  const inboxRole = isParent ? "parent" : isStaff ? "staff" :
    active === "account" && identity?.role === "parent" ? "parent" :
    active === "account" && identity?.role === "staff" ? "staff" : undefined;

  useEffect(() => {
    function followPreviousContactLink() {
      if (pathname === "/home" && window.location.hash === "#contact-intent") {
        window.location.replace("/web/visitor/contact");
      }
    }
    followPreviousContactLink();
    window.addEventListener("hashchange", followPreviousContactLink);
    return () => window.removeEventListener("hashchange", followPreviousContactLink);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      menuToggleRef.current?.focus();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  return (
    <>
      <header className="site-header" data-visitor={inboxRole || org ? undefined : active}>
        <div className="site-header-inner">
          <a
            className="brand"
            href={org?.homeHref ?? "/home"}
            aria-label={(org?.name??"同芯学园")+"首页"}
          >
            {org&&!safePublicAsset(org.logo)?<strong>{org.name}</strong>:<img className="brand-logo" src={safePublicAsset(org?.logo)??"/assets/tongxin-logo.webp"} alt={org?.name??"同芯学园"} />}
          </a>
          {!org && !inboxRole && active !== "login" && active !== "account" && (
            <a href="/web/login" className="mobile-signin">登录<DirectionIcon /></a>
          )}
          <button
            className="menu-toggle"
            type="button"
            aria-label={open ? "关闭主导航" : "打开主导航"}
            aria-expanded={open}
            aria-controls="site-navigation"
            onClick={() => setOpen((value) => !value)}
            ref={menuToggleRef}
          >
            <MenuIcon aria-hidden="true" className="menu-toggle-icon" focusable="false" size={21} />
          </button>
          <nav
            id="site-navigation"
            className="site-navigation"
            aria-label="主导航"
            data-open={open ? "" : undefined}
          >
            {links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                aria-current={link.href === currentHref ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                {link.label}{link.href === "/web/login" && <DirectionIcon />}
              </a>
            ))}
          </nav>
          {inboxRole ? <SiteUserInbox role={inboxRole} /> : null}
        </div>
      </header>
    </>
  );
}

export function SiteFooter() {
  const brand = useOrganizationBrand();
  const org = brand?.homeHref === "/home" ? undefined : brand;
  const logo = safePublicAsset(org?.logo);
  return (
    <footer id="site-footer" className="site-footer">
      <div className="site-footer-inner">
        <div className="footer-brand">
          <a className="brand brand-footer" href={org?.homeHref ?? "/home"} aria-label={(org?.name ?? "同芯学园") + "首页"}>
            {!org ? <img className="footer-badge" src="/assets/footer-badge.webp" width={48} height={48} alt="同芯学园" />
              : logo ? <img className="brand-logo" src={logo} alt={org.name} />
              : <strong>{org.name}</strong>}
          </a>
        </div>
        <WebsiteFooterLinks organizationHref={org?.homeHref} />
      </div>
    </footer>
  );
}

export function SiteBreadcrumb({ current }: { readonly current: string }) {
  const identity = useWebsiteIdentity();
  const pathname = usePathname();
  const rolePage = pathname?.startsWith("/web/parent/") || pathname?.startsWith("/web/staff/") || pathname === "/web/account";
  const homeHref = rolePage ? identity?.workbenchHref ?? "/web/workspace" : "/home";
  const homeLabel = rolePage ? identity?.role === "staff" ? "老师工作台" : identity?.role === "parent" ? "家长首页" : "机构管理工作台" : "首页";
  if (pathname === homeHref) return null;
  return <div className="site-page-breadcrumb"><WebsiteBreadcrumb homeHref={homeHref} homeLabel={homeLabel} current={current} /></div>;
}
