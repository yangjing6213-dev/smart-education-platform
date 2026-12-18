import type { Metadata } from "next";
import sharedStyles from "../../parent/binding/parent-binding-panel.module.css";
import { StaffDailyPanel } from "./staff-daily-panel";
import { StaffPage } from "../staff-page";

export const metadata: Metadata = {
  title: "老师工作日报",
  description: "受邀老师在本人授权范围内填写并提交工作日报。",
};

export default function StaffDailyPage() {
  return (
    <StaffPage active="daily" title="老师工作日报">
      <header data-page-hero><p className={sharedStyles.eyebrow}>老师任务 · 受邀账号</p><h1>老师工作日报</h1><p className={sharedStyles.intro}>
        按固定选项记录当日工作，提交后由负责人审核；退回的日报可以修改后重新提交。
      </p></header>
      <p className={sharedStyles.notice}>
        日报供授权老师与管理人员查看，不向家长开放。
      </p>
      <StaffDailyPanel />
    </StaffPage>
  );
}
