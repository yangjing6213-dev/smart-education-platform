import type { Metadata } from "next";
import { SiteBreadcrumb, SiteFooter, SiteHeader } from "../../visitor/site-header";
import sharedStyles from "../binding/parent-binding-panel.module.css";
import { LeavePanel } from "./leave-panel";

export const metadata: Metadata = {
  title: "请假申请",
  description: "为已审核关系下的孩子提交请假申请，查看审核结果并确认知悉。",
};

export default function ParentLeavePage() {
  return (
    <>
      <SiteHeader active="parent-leave" />
      <main className={sharedStyles.main} id="main-content">
        <div className={sharedStyles.container}>
          <SiteBreadcrumb current="请假申请" />
          <p className={sharedStyles.eyebrow}>家长服务</p>
          <header data-page-hero><h1>请假申请</h1></header>
          <p className={sharedStyles.intro}>
            提交孩子的请假日期和原因，查看机构处理结果；被退回后可修改并重新提交。
          </p>
          <p className={sharedStyles.notice}>
            在这里提交请假申请，由负责班级的老师审核；请假结果请与老师确认。
          </p>
          <LeavePanel key="parent" role="parent" />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
