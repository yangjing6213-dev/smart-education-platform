"use client";

import { ClipboardCheck, Files, LayoutGrid, Menu, ShieldCheck, Triangle, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ADMIN_NAV_GROUPS, ADMIN_ROUTES } from "./admin-routes";
import { WebsiteBreadcrumb } from "../../../../packages/brand-assets/website-navigation";
import { AdminSiteInbox } from "./admin-site-inbox";

const adminRoutesByHref = new Map<string, (typeof ADMIN_ROUTES)[number]>(
  ADMIN_ROUTES.map((route) => [route.href, route]),
);
const groupIcons = {
  approvals: ClipboardCheck,
  operations: LayoutGrid,
  "public-content": Files,
  "accounts-security": ShieldCheck,
};

export function AdminShell({
  currentPath,
  children,
}: Readonly<{ currentPath: string; children: ReactNode }>) {
  const [isNavigationOpen, setNavigationOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const MenuIcon = isNavigationOpen ? X : Menu;
  const currentRoute = adminRoutesByHref.get(currentPath);

  useEffect(() => {
    if (!isNavigationOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setNavigationOpen(false);
      toggleRef.current?.focus();
    };
    const mobileLayout = window.matchMedia("(max-width: 760px)");
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (!event.matches) setNavigationOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    mobileLayout.addEventListener("change", closeOnDesktop);
    return () => {
      window.removeEventListener("keydown", closeOnEscape);
      mobileLayout.removeEventListener("change", closeOnDesktop);
    };
  }, [isNavigationOpen]);

  return (
    <div className={`admin-layout${isNavigationOpen ? " nav-open" : ""}`}>
      <div className="mobile-navigation-bar">
        <button
          aria-controls="admin-navigation"
          aria-expanded={isNavigationOpen}
          aria-label={isNavigationOpen ? "关闭菜单" : "打开菜单"}
          className="nav-toggle"
          onClick={() => setNavigationOpen((open) => !open)}
          ref={toggleRef}
          type="button"
        >
          <MenuIcon aria-hidden="true" focusable="false" size={19} />
          {isNavigationOpen ? "关闭" : "菜单"}
        </button>
        <span className="mobile-route-title">
          {adminRoutesByHref.get(currentPath)?.label ?? "机构管理工作台"}
        </span>
      </div>
      {isNavigationOpen ? (
        <button
          aria-label="关闭导航菜单"
          className="drawer-backdrop"
          onClick={() => {
            setNavigationOpen(false);
            toggleRef.current?.focus();
          }}
          tabIndex={-1}
          type="button"
        />
      ) : null}
      <aside className="admin-sidebar">
        <header className="admin-brand">
          <Link href="/admin/institution" prefetch={false} aria-label="返回机构管理工作台">
            <img src="/assets/tongxin-logo.png" width={766} height={226} alt="同芯学园" />
          </Link>
          <strong>机构管理工作台</strong>
        </header>
        <nav aria-label="机构管理页面" id="admin-navigation">
          {ADMIN_NAV_GROUPS.map(({ id, label, hrefs }) => {
            const GroupIcon = groupIcons[id];
            return <section
              aria-labelledby={`admin-navigation-${id}`}
              className="admin-nav-group"
              data-admin-nav-group={id}
              key={id}
            >
              <h2 id={`admin-navigation-${id}`}>
                <GroupIcon aria-hidden="true" focusable="false" size={16} />
                {label}
              </h2>
              <div className="admin-nav-links">
                {hrefs.map((href) => {
                  const route = adminRoutesByHref.get(href);
                  if (!route) throw new Error(`Admin navigation references an unknown route: ${href}`);
                  return (
                    <Link
                      aria-current={currentPath === href ? "page" : undefined}
                      className={currentPath === href ? "admin-nav-link active" : "admin-nav-link"}
                      href={href}
                      key={href}
                      onClick={() => setNavigationOpen(false)}
                      prefetch={false}
                    >
                      <span>{route.label}</span>
                      <Triangle aria-hidden="true" className="tongxin-direction admin-nav-indicator"
                        fill="currentColor" focusable="false" size={10} />
                    </Link>
                  );
                })}
              </div>
            </section>;
          })}
        </nav>
        <p className="admin-font-attribution">
          本网站使用 OPPO Sans 4.0 字体，版权归 OPPO 广东移动通信有限公司所有。{" "}
          <a href="/fonts/OPPO Sans 4.0 License Notice.txt">字体许可说明</a>
        </p>
      </aside>
      <main className="admin-main" id="main-content" inert={isNavigationOpen}>
        {currentRoute && currentPath !== "/admin/institution" ? (
          <WebsiteBreadcrumb homeHref="/admin/institution" homeLabel="管理工作台" current={currentRoute.label} />
        ) : null}
        {children}
        <AdminSiteInbox />
      </main>
    </div>
  );
}
