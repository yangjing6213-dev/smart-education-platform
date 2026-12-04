import { SiteBreadcrumb, SiteFooter, SiteHeader } from "../../visitor/site-header";
import { StaffNavigation } from "../staff-navigation";
import { AttendancePanel } from "./attendance-panel";

export const metadata = { title: "考勤打卡", robots: { index: false, follow: false } };
export default function AttendancePage() {
  return (
    <>
      <SiteHeader active="staff-workbench" />
      <main id="main-content" className="visitor-main public-vertical-main">
        <SiteBreadcrumb current="考勤打卡" />
        <header data-page-hero>
          <h1>考勤打卡</h1>
          <p>在排班校区打卡，查看个人出勤和补卡结果。</p>
        </header>
        <div className="directory-staff-layout">
          <StaffNavigation active="attendance" />
          <AttendancePanel />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
