import type { Metadata } from "next";
import { SiteBreadcrumb, SiteFooter, SiteHeader } from "../../visitor/site-header";
import sharedStyles from "../../parent/binding/parent-binding-panel.module.css";
import layoutStyles from "../../parent/leave/leave-panel.module.css";
import { StaffNavigation } from "../staff-navigation";
import { StaffBindingPanel } from "./staff-binding-panel";

export const metadata: Metadata = {
  title: "家长关系审核",
  description: "老师审核当前授权范围内的家长关系申请。",
};

export default function StaffBindingPage() {
  return (
    <>
      <SiteHeader active="staff-workbench" />
      <main className={sharedStyles.main} id="main-content">
        <div className={`${sharedStyles.container} ${layoutStyles.staffContainer}`}>
          <SiteBreadcrumb current="家长关系审核" />
          <p className={sharedStyles.eyebrow}>老师任务</p>
          <header data-page-hero><h1>家长关系审核</h1></header>
          <p className={sharedStyles.intro}>
            查看当前授权校区的待审核申请，批准或退回后，家长可以在自己的页面查看结果。
          </p>

          <div className={layoutStyles.staffLayout}>
            <StaffNavigation active="binding" />
            <StaffBindingPanel />
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
