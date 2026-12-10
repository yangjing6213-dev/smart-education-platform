import type { Metadata } from "next";
import { AdminShell } from "../../../admin-shell";
import { TeacherSchedule } from "../teacher-schedule";

export const metadata: Metadata = { title: "老师排班" };
export const dynamic = "force-dynamic";

export default function SchedulePage() {
  return <AdminShell currentPath="/admin/teacher-attendance"><TeacherSchedule /></AdminShell>;
}
