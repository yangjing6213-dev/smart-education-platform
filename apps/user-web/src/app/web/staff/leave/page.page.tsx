import type { Metadata } from "next";
import { SiteBreadcrumb, SiteFooter, SiteHeader } from "../../visitor/site-header";
import sharedStyles from "../../parent/binding/parent-binding-panel.module.css";
import { LeavePanel } from "../../parent/leave/leave-panel";
import styles from "../../parent/leave/leave-panel.module.css";
import { StaffNavigation } from "../staff-navigation";

export const metadata: Metadata = {
  title: "请假审核",
  description: "受邀老师在授权校区内查看请假申请，逐项处理并保留记录。",
};

export default function StaffLeavePage() {
  return (
    <>
      <SiteHeader active="staff-leave" />
      <main className={sharedStyles.main} id="main-content">
        <div className={`${sharedStyles.container} ${styles.staffContainer}`}>
          <SiteBreadcrumb current="请假审核" />
          <p className={sharedStyles.eyebrow}>老师任务</p>
          <header data-page-hero><h1>请假审核</h1></header>
          <p className={sharedStyles.intro}>
            使用机构邀请的老师账号登录后，查看服务端按授权校区和班级筛选的申请，再逐项确认或退回。
          </p>

          <div className={styles.staffLayout}>
            <StaffNavigation active="leave" />
            <LeavePanel key="staff" role="staff" />
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
