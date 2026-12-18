import type { Metadata } from "next";
import sharedStyles from "../../parent/binding/parent-binding-panel.module.css";
import { LeavePanel } from "../../parent/leave/leave-panel";
import { StaffPage } from "../staff-page";

export const metadata: Metadata = {
  title: "请假审核",
  description: "受邀老师在授权校区内查看请假申请，逐项处理并保留记录。",
};

export default function StaffLeavePage() {
  return (
    <StaffPage active="leave" title="请假审核">
      <header data-page-hero><p className={sharedStyles.eyebrow}>老师任务</p><h1>请假审核</h1><p className={sharedStyles.intro}>
        使用机构邀请的老师账号登录后，查看服务端按授权校区和班级筛选的申请，再逐项确认或退回。
      </p></header>
      <LeavePanel key="staff" role="staff" />
    </StaffPage>
  );
}
