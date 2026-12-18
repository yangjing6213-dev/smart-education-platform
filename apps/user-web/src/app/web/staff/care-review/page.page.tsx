import type { Metadata } from "next";
import sharedStyles from "../../parent/binding/parent-binding-panel.module.css";
import { StaffCareReviewPanel } from "./staff-care-review-panel";
import { StaffPage } from "../staff-page";

export const metadata: Metadata = {
  title: "成长记录审核",
  description: "负责人审核并单独发布授权校区内的成长记录。",
};

export default function StaffCareReviewPage() {
  return (
    <StaffPage active="care-review" title="成长记录审核">
      <header data-page-hero><h1>成长记录审核</h1><p className={sharedStyles.intro}>
        先核对老师提交的记录。审核通过不会自动发给家长，负责人还要单独发布。
      </p></header>
      <StaffCareReviewPanel />
    </StaffPage>
  );
}
