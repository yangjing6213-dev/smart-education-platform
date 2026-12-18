import type { Metadata } from "next";
import sharedStyles from "../../parent/binding/parent-binding-panel.module.css";
import { StaffBindingPanel } from "./staff-binding-panel";
import { StaffPage } from "../staff-page";

export const metadata: Metadata = {
  title: "家长关系审核",
  description: "老师审核当前授权范围内的家长关系申请。",
};

export default function StaffBindingPage() {
  return (
    <StaffPage active="binding" title="家长关系审核">
      <header data-page-hero><p className={sharedStyles.eyebrow}>老师任务</p><h1>家长关系审核</h1><p className={sharedStyles.intro}>
        查看当前授权校区的待审核申请，批准或退回后，家长可以在自己的页面查看结果。
      </p></header>
      <StaffBindingPanel />
    </StaffPage>
  );
}
