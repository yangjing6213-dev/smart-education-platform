import type { Metadata } from "next";
import { Info } from "lucide-react";
import { SiteFooter, SiteHeader } from "../../visitor/site-header";
import sharedStyles from "../../parent/binding/parent-binding-panel.module.css";
import layoutStyles from "../../parent/leave/leave-panel.module.css";
import { StaffNavigation } from "../staff-navigation";
import { StaffWorkbenchPanel } from "./staff-workbench-panel";
import workbenchStyles from "./staff-workbench.module.css";

export const metadata: Metadata = {
  title: "员工工作台",
  description: "受邀员工在授权校区内查看并处理工作任务。",
};

export default function StaffWorkbenchPage() {
  return (
    <>
      <SiteHeader active="staff-workbench" />
      <main className={sharedStyles.main} id="main-content">
        <div className={`${sharedStyles.container} ${layoutStyles.staffContainer}`}>
          <header className={workbenchStyles.heading}>
            <div>
              <h1>员工工作台</h1>
              <p>查看所属校区的工作任务，进入日报、成长记录和审核。</p>
            </div>
            <p className={workbenchStyles.demoNote}>
              <Info aria-hidden="true" focusable="false" size={18} />
              本机合成数据，仅用于模拟体验。
            </p>
          </header>
          <div className={layoutStyles.staffLayout}>
            <StaffNavigation active="workbench" />
            <StaffWorkbenchPanel />
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
