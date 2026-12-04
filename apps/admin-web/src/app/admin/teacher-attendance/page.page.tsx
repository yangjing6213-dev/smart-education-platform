import { AdminShell } from "../../admin-shell";
import { AttendancePanel } from "./attendance-panel";

export const metadata = { title: "考勤管理" };

export default function TeacherAttendancePage() {
  return (
    <AdminShell currentPath="/admin/teacher-attendance">
      <header data-page-hero>
        <h1>考勤管理</h1>
        <p>查看各校区老师的出勤，安排班次并复核补卡。</p>
      </header>
      <AttendancePanel />
    </AdminShell>
  );
}
