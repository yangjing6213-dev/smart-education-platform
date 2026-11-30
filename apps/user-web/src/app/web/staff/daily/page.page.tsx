import type { Metadata } from "next";
import { SiteBreadcrumb, SiteFooter, SiteHeader } from "../../visitor/site-header";
import sharedStyles from "../../parent/binding/parent-binding-panel.module.css";
import layoutStyles from "../../parent/leave/leave-panel.module.css";
import { StaffNavigation } from "../staff-navigation";
import { StaffDailyPanel } from "./staff-daily-panel";

export const metadata: Metadata = {
  title: "老师工作日报",
  description: "受邀老师在本人授权范围内填写并提交工作日报。",
};

export default function StaffDailyPage() {
  return (
    <>
      <SiteHeader active="staff-workbench" />
      <main className={sharedStyles.main} id="main-content">
        <div className={`${sharedStyles.container} ${layoutStyles.staffContainer}`}>
          <SiteBreadcrumb current="老师工作日报" />
          <p className={sharedStyles.eyebrow}>老师任务 · 受邀账号</p>
          <header data-page-hero><h1>老师工作日报</h1></header>
          <p className={sharedStyles.intro}>
            按固定选项记录当日工作，提交后由负责人审核；退回的日报可以修改后重新提交。
          </p>
          <p className={sharedStyles.notice}>
            日报供授权老师与管理人员查看，不向家长开放。
          </p>
          <div className={layoutStyles.staffLayout}>
            <StaffNavigation active="daily" />
            <StaffDailyPanel />
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
