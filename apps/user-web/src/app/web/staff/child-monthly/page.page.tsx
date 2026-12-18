import type { Metadata } from "next";
import sharedStyles from "../../parent/binding/parent-binding-panel.module.css";
import { StaffChildMonthlyPanel } from "./staff-child-monthly-panel";
import { StaffPage } from "../staff-page";

export const metadata: Metadata = {
  title: "孩子个人月报",
  description: "受邀教师填写孩子个人月报，提交负责人审核后单独发布。",
};
export default function StaffChildMonthlyPage() {
  return (
    <StaffPage active="child-monthly" title="孩子个人月报">
      <header data-page-hero><p className={sharedStyles.eyebrow}>老师任务 · 受邀账号</p><h1>孩子个人月报</h1><p className={sharedStyles.intro}>
        选择孩子和月份，保存四项反馈，再提交负责人审核。审核通过后仍需单独发布，家长才能查看。
      </p></header>
      <StaffChildMonthlyPanel />
    </StaffPage>
  );
}
