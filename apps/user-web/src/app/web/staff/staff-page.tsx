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
      <main className={shared.main} id="main-content">
        <div className={shared.container + " " + layout.staffContainer}>
          <SiteBreadcrumb current={title} />
          <div className={layout.staffLayout}>
            <StaffNavigation active={active} />
            {children}
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
