"use client";

import { Menu, Minus, Plus, X } from "lucide-react";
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
  approvals: "M4 4h3v3h10V4h3v18H4zm5-2h6v3H9zm-3 12 5 5 7-8-1.5-1.5-5.5 6-3.5-3.5z",
  operations: "M2 2h9v9H2zm11 0h9v9h-9zM2 13h9v9H2zm11 0h9v9h-9z",
  monthly: "M4 4h2V2h2v2h8V2h2v2h2q2 0 2 2v14q0 2-2 2H4q-2 0-2-2V6q0-2 2-2M5 7v2h14V7zm1 6v3h3v-3zm5 0v3h3v-3z",
  "public-content": "M2 5h8l2 3h10v13H2zm11 0 1 1h7V4h-9z",
  "accounts-security": "M12 2l9 3v6q0 7-9 12-9-5-9-12V5zm-6 10 5 5 7-8-1.5-1.5-5.5 6L7.5 10z",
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
  const changedForms = useRef(new WeakSet<HTMLFormElement>());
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
    <div data-tongxin-campus={institution?.homeHref === "/home" ? "true" : undefined} className={`admin-layout workspace-standard${isNavigationOpen ? " nav-open" : ""}`}>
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
                    <svg aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path fillRule="evenodd" d={groupIcons[id]} /></svg>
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
      </aside>
      <main className="admin-main" id="main-content" inert={isNavigationOpen}>
        <div className="admin-workspace-bar">
          <span><Link href="/admin/workbench" prefetch={false}>校区管理工作台</Link></span>
          {campusDirectory && <AdminPeopleSearch />}
          {campusDirectory && (
            <div className="admin-current-campus" onChangeCapture={(event) => {
              const edited = Array.from(document.forms).some(form => changedForms.current.has(form));
              if (edited && !window.confirm("切换校区会重新加载页面，未保存的编辑将丢失。确认切换？")) event.stopPropagation();
            }}>
              <CampusSelector admin />
            </div>
          )}
          <nav aria-label="管理快捷入口"><Link href="/home" prefetch={false}>网站首页</Link><Link href="/admin/account" prefetch={false} aria-current={currentPath==="/admin/account"?"page":undefined}>我的账号</Link></nav>
          <AdminSiteInbox />
        </div>
        {currentRoute && currentPath !== "/admin/workbench" ? (
          <WebsiteBreadcrumb
            homeHref="/admin/workbench"
            homeLabel="管理工作台"
            current={currentRoute.label}
          />
        ) : null}
        <div className="workspace-content"
          onChangeCapture={event => {
            const form = (event.target as HTMLElement).closest("form");
            if (form) changedForms.current.add(form);
          }}
          onResetCapture={event => changedForms.current.delete(event.target as HTMLFormElement)}
          onSubmitCapture={event => changedForms.current.delete(event.target as HTMLFormElement)}
        >{children}</div>
      </main>
    </div>
  );
}
