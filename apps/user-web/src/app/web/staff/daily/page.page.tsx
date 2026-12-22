import type { Metadata } from "next";
import { StaffDailyPanel } from "./staff-daily-panel";
import { StaffPage } from "../staff-page";

export const metadata: Metadata = {
  title: "老师工作日报",
  description: "受邀老师在本人授权范围内填写并提交工作日报。",
};

export default function StaffDailyPage() {
  return (
    <StaffPage active="daily" title="老师工作日报">
      <StaffDailyPanel />
    </StaffPage>
  );
}
