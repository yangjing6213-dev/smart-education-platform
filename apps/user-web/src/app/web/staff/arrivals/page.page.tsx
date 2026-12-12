import { SiteHeader, SiteFooter, SiteBreadcrumb } from "../../visitor/site-header";
import { StaffNavigation } from "../staff-navigation";
import { ArrivalsPanel } from "./arrivals-panel";

export const metadata = { title: "登记到校" };

export default function Page() {
  return (
    <>
      <SiteHeader active="staff-workbench" />
      <main id="main-content" className="visitor-main public-vertical-main">
        <StaffNavigation active="arrivals" />
        <SiteBreadcrumb current="登记到校" />
        <header data-page-hero>
          <h1>登记到校</h1>
          <p>核实学生已到校后勾选登记。当天误登可撤回，已离校或进入复核的记录请联系负责人。</p>
        </header>
        <ArrivalsPanel />
      </main>
      <SiteFooter />
    </>
  );
}
