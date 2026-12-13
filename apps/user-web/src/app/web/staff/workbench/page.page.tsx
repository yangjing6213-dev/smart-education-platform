import type { Metadata } from "next";

import { SiteFooter, SiteHeader } from "../../visitor/site-header";
import sharedStyles from "../../parent/binding/parent-binding-panel.module.css";
import layoutStyles from "../../parent/leave/leave-panel.module.css";
import { WebsitePeopleSearch } from "../../people-search";
import { StaffNavigation } from "../staff-navigation";
import { StaffWorkbenchPanel } from "./staff-workbench-panel";
import { StaffDayOverview } from "../arrivals/arrivals-panel";

export const metadata: Metadata = {
  title: "老师工作台",
  description: "受邀老师在授权校区内查看并处理工作任务。",
};

export default function StaffWorkbenchPage() {
  return (
    <>
      <SiteHeader active="staff-workbench" />
      <main className={sharedStyles.main} id="main-content">
        <div className={`${sharedStyles.container} ${layoutStyles.staffContainer}`}>
          <StaffNavigation active="workbench" />
          <StaffDayOverview />
          <div className={layoutStyles.staffLayout}>
            <StaffWorkbenchPanel />
          </div>
          <WebsitePeopleSearch role="staff" />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
