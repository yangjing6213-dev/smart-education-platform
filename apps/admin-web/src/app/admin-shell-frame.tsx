"use client";

import { CalendarDays, ClipboardCheck, Files, LayoutGrid, Menu, Minus, Plus, ShieldCheck, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ADMIN_NAV_GROUPS, ADMIN_ROUTES } from "./admin-routes";
import {
  WebsiteBreadcrumb,
} from "../../../../packages/brand-assets/website-navigation";
import { AdminSiteInbox } from "./admin-site-inbox";
import { AdminPeopleSearch } from "./admin/people-search";
import { CampusSelector } from "../../../user-web/src/app/web/campus-selector";


const adminRoutesByHref = new Map<string, (typeof ADMIN_ROUTES)[number]>(
  ADMIN_ROUTES.map((route) => [route.href, route]),
);
const groupIcons = {
  approvals: ClipboardCheck,
  operations: LayoutGrid,
  monthly: CalendarDays,
  "public-content": Files,
  "accounts-security": ShieldCheck,
};

export function AdminShellFrame({
  currentPath,
  children,
  platformOperations=false,
  campusDirectory=false,
  institution,
}: Readonly<{ currentPath: string; children: ReactNode; campusDirectory?: boolean; platformOperations?:boolean; institution?:{name:string;homeHref:string;logo?:string|undefined} }>) {
  const [isNavigationOpen, setNavigationOpen] = useState(false);
  const [openGroup,setOpenGroup]=useState<string|null>(()=>ADMIN_NAV_GROUPS.find(g=>(g.hrefs as readonly string[]).includes(currentPath))?.id??"operations");
  const toggleRef = useRef<HTMLButtonElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const MenuIcon = isNavigationOpen ? X : Menu;
  const currentRoute = adminRoutesByHref.get(currentPath);
  const homeHref = institution?.homeHref ?? "/home";
  const brandName = institution?.name ?? "同芯学园";
  const brandLogo = institution ? institution.logo : "/assets/admin-brand-logo.png";
  const [unavailableLogo, setUnavailableLogo] = useState<string>();

  useEffect(()=>{setOpenGroup(ADMIN_NAV_GROUPS.find(g=>(g.hrefs as readonly string[]).includes(currentPath))?.id??null);},[currentPath]);

  useEffect(() => {
    if (!isNavigationOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if(event.key === "Tab"){const controls=[...(sidebarRef.current?.querySelectorAll<HTMLElement>('a[href],button:not(:disabled),select:not(:disabled),input:not(:disabled)')??[])].filter(el=>el.getClientRects().length>0);const first=controls[0],last=controls.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}return;}
      if (event.key !== "Escape") return;
      setNavigationOpen(false);
      toggleRef.current?.focus();
    };
    const selected=sidebarRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    (selected??sidebarRef.current?.querySelector<HTMLElement>("a[href]"))?.focus();
    const mobileLayout = window.matchMedia("(max-width: 900px)");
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
    <div className={`admin-layout workspace-standard${isNavigationOpen ? " nav-open" : ""}`}>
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
          {adminRoutesByHref.get(currentPath)?.label ?? "校区管理工作台"}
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
      <aside className="admin-sidebar" ref={sidebarRef}>
        <header className="admin-brand">
          <Link href={homeHref} prefetch={false} aria-label={brandName + "首页"} className="admin-brand-link">
            {brandLogo && brandLogo !== unavailableLogo ? (
              <img src={brandLogo} alt={brandName} onError={() => setUnavailableLogo(brandLogo)} />
            ) : (
              <strong>{brandName}</strong>
            )}
          </Link>
        </header>
        <nav aria-label="机构管理页面" id="admin-navigation">
          {ADMIN_NAV_GROUPS.map(({ id, label, hrefs }) => {
            const GroupIcon = groupIcons[id];
            const expanded=openGroup===id,DisclosureIcon=expanded?Minus:Plus;
            return (
              <section
                aria-labelledby={`admin-navigation-${id}`}
                className="admin-nav-group"
                data-admin-nav-group={id}
                key={id}
              >
                <h2 id={`admin-navigation-${id}`}>
                  <button type="button" data-admin-group-toggle={id} aria-expanded={expanded} aria-controls={`admin-group-${id}`} onClick={()=>setOpenGroup(expanded?null:id)}>
                    <GroupIcon aria-hidden="true" focusable="false" size={18} />
                    <span>{label}</span>
                    <DisclosureIcon aria-hidden="true" focusable="false" size={15}/>
                  </button>
                </h2>
                <div className="admin-nav-links" id={`admin-group-${id}`} hidden={!expanded}>
                  {hrefs.map((href) => {
                    if(href==="/admin/platform-operations"&&!platformOperations)return null;
                    const route = adminRoutesByHref.get(href);
                    if (!route)
                      throw new Error(`Admin navigation references an unknown route: ${href}`);
                    return (
                      <Link
                        aria-current={currentPath === href ? "page" : undefined}
                        className={
                          currentPath === href ? "admin-nav-link active" : "admin-nav-link"
                        }
                        href={href}
                        key={href}
                        onClick={() => setNavigationOpen(false)}
                        prefetch={false}
                      >
                        <span>{route.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </nav>
        {campusDirectory ? <div className="admin-sidebar-campus"><CampusSelector admin /></div> : null}
      </aside>
      <main className="admin-main" id="main-content" inert={isNavigationOpen}>
        <div className="admin-workspace-bar">
          <span>校区管理工作台</span>
          {campusDirectory && <AdminPeopleSearch />}
          <nav aria-label="管理快捷入口"><Link href={homeHref} prefetch={false}>网站首页</Link><Link href="/admin/account" prefetch={false} aria-current={currentPath==="/admin/account"?"page":undefined}>我的账号</Link></nav>
        </div>
        {currentRoute && currentPath !== "/admin/workbench" ? (
          <WebsiteBreadcrumb
            homeHref="/admin/workbench"
            homeLabel="管理工作台"
            current={currentRoute.label}
          />
        ) : null}
        <div className="workspace-content">{children}</div>
        <AdminSiteInbox />
      </main>
    </div>
  );
}
