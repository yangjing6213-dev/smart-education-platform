import type { Metadata } from "next";
import { WebsiteSupplyPanel } from "../../../../../../../packages/brand-assets/website-supply-panel";
import { SiteBreadcrumb, SiteFooter, SiteHeader } from "../../visitor/site-header";
import shared from "../../parent/binding/parent-binding-panel.module.css";
import layout from "../../parent/leave/leave-panel.module.css";
import { StaffNavigation } from "../staff-navigation";
export const metadata: Metadata = { title: "物资申请" };
export default function StaffSuppliesPage() {
  return (
    <>
      <SiteHeader active="staff-workbench" />
      <main className={shared.main} id="main-content">
        <div className={`${shared.container} ${layout.staffContainer}`}>
          <SiteBreadcrumb current="物资申请" />
          <div className={layout.staffLayout}>
            <StaffNavigation active="supplies" />
            <WebsiteSupplyPanel />
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
