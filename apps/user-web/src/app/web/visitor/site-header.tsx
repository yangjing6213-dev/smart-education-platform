"use client";

import { Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { DirectionIcon } from "../direction-icon";
import { WebsiteBreadcrumb } from "../../../../../../packages/brand-assets/website-navigation";
import { SiteUserInbox } from "../site-inbox";

export type VisitorSection =
  | "login"
  | "home"
  | "institution"
  | "day-flow"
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
  { href: "/#visitor-home", label: "首页" },
  { href: "/web/visitor/institution", label: "机构介绍" },
  { href: "/web/visitor/day-flow", label: "服务方向" },
  { href: "/#contact-intent", label: "联系我们" },
  { href: "/web/login", label: "账号登录" },
];

const loginLinks: typeof visitorLinks = [
  { href: "/#visitor-home", label: "访客首页" },
  { href: "/web/login", label: "账号登录" },
];

const accountLinks: typeof visitorLinks = [
  { href: "/web/workspace", label: "返回工作台" },
  { href: "/web/account", label: "我的账号" },
];

const parentLinks: typeof visitorLinks = [
  { href: "/web/parent/home", label: "家长首页" },
  { href: "/web/account", label: "我的账号" },
  { href: "/web/parent/learning", label: "学习摘要" },
  { href: "/web/parent/binding", label: "关系绑定" },
  { href: "/web/parent/fees", label: "费用资料" },
  { href: "/web/parent/monthly", label: "月度反馈" },
  { href: "/web/parent/pickup", label: "接送安排" },
  { href: "/web/parent/leave", label: "请假申请" },
];

const staffLinks: typeof visitorLinks = [
  { href: "/web/staff/workbench", label: "员工工作台" },
  { href: "/web/account", label: "我的账号" },
  { href: "/web/staff/binding", label: "关系审核" },
  { href: "/web/staff/daily", label: "工作日报" },
  { href: "/web/staff/care", label: "成长记录" },
  { href: "/web/staff/care-review", label: "成长记录审核" },
  { href: "/web/staff/leave", label: "请假审核" },
];

function homeForPath(pathname: string | null) {
  if (pathname === "/web/login") {
    return { href: "/#visitor-home", ariaLabel: "同芯学园访客首页" };
  }
  if (pathname === "/web/account") {
    return { href: "/web/workspace", ariaLabel: "同芯学园工作台" };
  }
  if (pathname?.startsWith("/web/parent/")) {
    return { href: "/web/parent/home", ariaLabel: "同芯学园家长首页" };
  }
  if (pathname?.startsWith("/web/staff/")) {
    return { href: "/web/staff/workbench", ariaLabel: "同芯学园员工工作台" };
  }
  return { href: "/#visitor-home", ariaLabel: "同芯学园访客首页" };
}

export function SiteHeader({ active }: { readonly active: VisitorSection }) {
  const [open, setOpen] = useState(false);
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const currentHref = pathname;
  const isParent = active.startsWith("parent-");
  const isStaff = active.startsWith("staff-");
  const MenuIcon = open ? X : Menu;
  const roleHome =
    active === "account"
      ? { href: "/web/workspace", label: "返回工作台", ariaLabel: "返回同芯学园工作台" }
      : isParent
        ? { href: "/web/parent/home", label: "家长首页", ariaLabel: "同芯学园家长首页" }
        : isStaff
          ? { href: "/web/staff/workbench", label: "员工工作台", ariaLabel: "同芯学园员工工作台" }
          : active === "login"
            ? { href: "/#visitor-home", label: "返回首页", ariaLabel: "同芯学园访客首页" }
            : undefined;
  const links =
    active === "account"
      ? accountLinks
      : isParent
        ? parentLinks
        : isStaff
          ? staffLinks
          : active === "login"
            ? loginLinks
            : visitorLinks;

  const staffPageLabels: Readonly<Record<string, string>> = {
    "/web/staff/monthly": "班级月度总结",
    "/web/staff/child-monthly": "孩子个人月报",
    "/web/staff/pickup": "接送核验",
    "/web/staff/resources": "教学资源",
    "/web/staff/guides": "新员工指南",
  };
  const currentLabel = currentHref === "/" || currentHref === roleHome?.href ? undefined :
    links.find((link) => link.href === currentHref)?.label ??
    (currentHref?.startsWith("/visitor/content/") ? "校园动态" : staffPageLabels[currentHref ?? ""]);
  const inboxRole = isParent ? "parent" : isStaff ? "staff" : active === "account" ? "account" : undefined;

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
      <header className="site-header" data-public-site={roleHome ? undefined : ""} id={currentHref === "/" ? "visitor-home" : undefined} tabIndex={currentHref === "/" ? -1 : undefined}>
        <div className="site-header-inner">
          <a
            className="brand"
            href={roleHome?.href ?? "/#visitor-home"}
            aria-label={roleHome?.ariaLabel ?? "同芯学园访客首页"}
          >
            <img className="brand-logo" src="/assets/tongxin-logo.png" alt="同芯学园" />
          </a>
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
                aria-current={link.href === currentHref || (link.href === "/#visitor-home" && currentHref === "/") ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                {link.label}
              </a>
            ))}
          </nav>
          <a
            className="header-action"
            href={
              roleHome?.href ?? (currentHref === "/" ? "#contact-intent" : "/#contact-intent")
            }
          >
            {roleHome?.label ?? "预约咨询"}
            <DirectionIcon direction={
              roleHome && roleHome.href !== currentHref ? "left" : !roleHome && currentHref === "/" ? "down" : "right"
            } />
          </a>
        </div>
      </header>
      {currentLabel ? (
        <div className="site-breadcrumb-wrap">
          <WebsiteBreadcrumb homeHref={roleHome?.href ?? "/#visitor-home"}
            homeLabel={active === "login" ? "首页" : roleHome?.label ?? "首页"} current={currentLabel} />
        </div>
      ) : null}
      {inboxRole ? <SiteUserInbox role={inboxRole} /> : null}
    </>
  );
}

export function SiteFooter({ showInstitutionNote = true }: { readonly showInstitutionNote?: boolean }) {
  const pathname = usePathname();
  const home = homeForPath(pathname);
  return (
    <footer id="site-footer" className="site-footer">
      <div className="site-footer-inner">
        <div className="footer-brand">
          <a className="brand brand-footer" href={home.href} aria-label={`返回${home.ariaLabel}`}>
            <img className="brand-logo" src="/assets/tongxin-logo.png" alt="同芯学园" />
          </a>
          {showInstitutionNote ? (
            <p className="footer-description">
              机构介绍与企业文化采用机构提供的正式资料；业务演示数据按页面说明展示。
            </p>
          ) : null}
          {pathname === "/" && <nav className="tx-footer-links" aria-label="页脚导航">
            <a href="#contact-intent">预约咨询</a><a href="/web/login">账号登录</a><a href="#welcome">重看开场</a>
          </nav>}
          <p className="font-attribution">
            本网站使用 OPPO Sans 4.0 字体，版权归 OPPO 广东移动通信有限公司所有。{" "}
            <a href="/fonts/OPPO Sans 4.0 License Notice.txt">字体许可说明</a>
          </p>
        </div>
      </div>
    </footer>
  );
}
