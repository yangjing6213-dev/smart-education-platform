import type { Metadata } from "next";
import { SiteBreadcrumb, SiteFooter, SiteHeader } from "../../visitor/site-header";
import sharedStyles from "../../parent/binding/parent-binding-panel.module.css";
import layoutStyles from "../../parent/leave/leave-panel.module.css";
import { StaffNavigation } from "../staff-navigation";
import { StaffCarePanel } from "./staff-care-panel";

export const metadata: Metadata = {
  title: "成长记录填写",
  description: "受邀老师为授权范围内的孩子填写成长记录，保存草稿后提交审核。",
};

export default function StaffCarePage() {
  return (
    <>
      <SiteHeader active="staff-care" />
      <main className={sharedStyles.main} id="main-content">
        <div className={`${sharedStyles.container} ${layoutStyles.staffContainer}`}>
          <SiteBreadcrumb current="成长记录填写" />
          <p className={sharedStyles.eyebrow}>老师任务</p>
          <header data-page-hero><h1>成长记录填写</h1></header>
          <p className={sharedStyles.intro}>
            为负责的孩子填写六项日常观察，保存草稿后提交负责人审核。审核通过后，仍需由负责人单独发布给家长。
          </p>

          <div className={layoutStyles.staffLayout}>
            <StaffNavigation active="care" />
            <StaffCarePanel />
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
