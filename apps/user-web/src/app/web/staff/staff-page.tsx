import type { ComponentProps, ReactNode } from "react";
import { SiteBreadcrumb, SiteFooter, SiteHeader } from "../visitor/site-header";
import shared from "../parent/binding/parent-binding-panel.module.css";
import layout from "../parent/leave/leave-panel.module.css";
import { StaffNavigation } from "./staff-navigation";

export function StaffPage({ active, title, children }: {
  active: ComponentProps<typeof StaffNavigation>["active"];
  title: string;
  children: ReactNode;
}) {
  return (
    <>
      <SiteHeader active={active === "account" ? "account" : "staff-workbench"} />
      <main className={shared.main} data-staff-page={active}>
        <div className={shared.container + " " + layout.staffContainer}>
          <SiteBreadcrumb current={title} />
          <div className={layout.staffLayout}>
            <StaffNavigation active={active} />
            <div id="main-content" className="staff-task-content" tabIndex={-1} aria-label={title} role="region">
              {children}
            </div>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
