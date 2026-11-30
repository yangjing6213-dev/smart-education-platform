import type { Metadata } from "next";
import { SiteBreadcrumb, SiteFooter, SiteHeader } from "../../visitor/site-header";
import sharedStyles from "../../parent/binding/parent-binding-panel.module.css";
import layoutStyles from "../../parent/leave/leave-panel.module.css";
import { StaffNavigation } from "../staff-navigation";
import { StaffCareReviewPanel } from "./staff-care-review-panel";

export const metadata: Metadata = {
  title: "成长记录审核",
  description: "负责人审核并单独发布授权校区内的成长记录。",
};

export default function StaffCareReviewPage() {
  return (
    <>
      <SiteHeader active="staff-care" />
      <main className={sharedStyles.main} id="main-content">
        <div className={`${sharedStyles.container} ${layoutStyles.staffContainer}`}>
          <SiteBreadcrumb current="成长记录审核" />

          <header data-page-hero><h1>成长记录审核</h1></header>
          <p className={sharedStyles.intro}>
            先核对老师提交的记录。审核通过不会自动发给家长，负责人还要单独发布。
          </p>

          <div className={layoutStyles.staffLayout}>
            <StaffNavigation active="care-review" />
            <StaffCareReviewPanel />
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
