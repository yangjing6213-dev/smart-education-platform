import type { Metadata } from "next";
import { SiteBreadcrumb, SiteFooter, SiteHeader } from "../../visitor/site-header";
import sharedStyles from "../../parent/binding/parent-binding-panel.module.css";
import layoutStyles from "../../parent/leave/leave-panel.module.css";
import { StaffNavigation } from "../staff-navigation";
import { StaffChildMonthlyPanel } from "./staff-child-monthly-panel";

export const metadata: Metadata = {
  title: "孩子个人月报",
  description: "受邀教师填写孩子个人月报，提交负责人审核后单独发布。",
};
export default function StaffChildMonthlyPage() {
  return (
    <>
      <SiteHeader active="staff-workbench" />
      <main className={sharedStyles.main} id="main-content">
        <div className={`${sharedStyles.container} ${layoutStyles.staffContainer}`}>
          <SiteBreadcrumb current="孩子个人月报" />
          <p className={sharedStyles.eyebrow}>老师任务 · 受邀账号</p>
          <header data-page-hero><h1>孩子个人月报</h1></header>
          <p className={sharedStyles.intro}>
            选择孩子和月份，保存四项反馈，再提交负责人审核。审核通过后仍需单独发布，家长才能查看。
          </p>

          <div className={layoutStyles.staffLayout}>
            <StaffNavigation active="child-monthly" />
            <StaffChildMonthlyPanel />
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
