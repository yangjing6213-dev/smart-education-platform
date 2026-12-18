import type { Metadata } from "next";
import sharedStyles from "../../parent/binding/parent-binding-panel.module.css";
import { StaffCarePanel } from "./staff-care-panel";
import { StaffPage } from "../staff-page";

export const metadata: Metadata = {
  title: "成长记录填写",
  description: "受邀老师为授权范围内的孩子填写成长记录，保存草稿后提交审核。",
};

export default function StaffCarePage() {
  return (
    <StaffPage active="care" title="成长记录填写">
      <header data-page-hero><p className={sharedStyles.eyebrow}>老师任务</p><h1>成长记录填写</h1><p className={sharedStyles.intro}>
        为负责的孩子填写六项日常观察，保存草稿后提交负责人审核。审核通过后，仍需由负责人单独发布给家长。
      </p></header>
      <StaffCarePanel />
    </StaffPage>
  );
}
