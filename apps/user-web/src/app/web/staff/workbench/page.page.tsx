import type { Metadata } from "next";

import { WebsitePeopleSearch } from "../../people-search";
import { StaffWorkbenchPanel } from "./staff-workbench-panel";
import { StaffDayOverview } from "../arrivals/arrivals-panel";
import { StaffPage } from "../staff-page";

export const metadata: Metadata = {
  title: "老师工作台",
  description: "受邀老师在授权校区内查看并处理工作任务。",
};

export default function StaffWorkbenchPage() {
  return (
    <StaffPage active="workbench" title="老师工作台">
      <StaffDayOverview />
      <StaffWorkbenchPanel />
      <WebsitePeopleSearch role="staff" />
    </StaffPage>
  );
}
