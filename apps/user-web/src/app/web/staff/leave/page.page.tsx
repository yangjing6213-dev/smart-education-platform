import type { Metadata } from "next";
import sharedStyles from "../../parent/binding/parent-binding-panel.module.css";
import { LeavePanel } from "../../parent/leave/leave-panel";
import { StaffPage } from "../staff-page";

export const metadata: Metadata = {
  title: "请假审核",
  description: "老师在授权校区内查看请假申请，逐项处理并保留记录。",
};

export default function StaffLeavePage() {
  return (
    <StaffPage active="leave" title="请假审核">
      <header data-page-hero><p className={sharedStyles.eyebrow}>老师任务</p><h1>请假审核</h1><p className={sharedStyles.intro}>
        核对日期和原因后，确认请假或退回修改。可切换到「已批准请假记录」查看已通过的申请。
      </p></header>
      <LeavePanel key="staff" role="staff" />
    </StaffPage>
  );
}
