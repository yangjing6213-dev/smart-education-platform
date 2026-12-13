import { SiteHeader, SiteFooter } from "../../visitor/site-header";
import { StaffNavigation } from "../staff-navigation";
import { ArrivalsPanel } from "./arrivals-panel";

export const metadata = { title: "登记到校" };

export default function Page() {
  return (
    <>
      <SiteHeader active="staff-workbench" />
      <main id="main-content" className="visitor-main public-vertical-main" data-arrivals-page>
        <StaffNavigation active="arrivals" />
        <header data-page-hero>
          <h1>登记到校</h1>
        </header>
        <ArrivalsPanel />
      </main>
      <SiteFooter />
    </>
  );
}
