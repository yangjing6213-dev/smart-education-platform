import type { Metadata } from "next";
import sharedStyles from "../../parent/binding/parent-binding-panel.module.css";
import { StaffMonthlyPanel } from "./staff-monthly-panel";
import { StaffPage } from "../staff-page";

export const metadata: Metadata = {
  title: "班级月度总结",
  description: "受邀老师填写、修改和提交班级内部月度总结。",
};
export default function StaffMonthlyPage() {
  return (
    <StaffPage active="monthly" title="班级月度总结">
      <header data-page-hero><p className={sharedStyles.eyebrow}>老师任务 · 受邀账号</p><h1>班级月度总结</h1><p className={sharedStyles.intro}>
        按月份选择四项工作反馈，保存后提交负责人审核；退回或来源变化的总结需要重新核对。
      </p></header>
      <StaffMonthlyPanel />
    </StaffPage>
  );
}
