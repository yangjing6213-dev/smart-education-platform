import { AttendancePanel } from "./attendance-panel";
import { StaffPage } from "../staff-page";

export const metadata = { title: "考勤管理", robots: { index: false, follow: false } };
export default function AttendancePage() {
  return (
    <StaffPage active="attendance" title="考勤管理">
      <header data-page-hero>
        <h1>考勤管理</h1>
        <p>在排班校区打卡，提交请假或补卡申请，查看出勤和审批结果。</p>
      </header>
      <AttendancePanel />
    </StaffPage>
  );
}
