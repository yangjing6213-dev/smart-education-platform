import type { Metadata } from "next";
import { AdminShell } from "../../admin-shell";
import { TeamEditor } from "./team-editor";

export const metadata: Metadata = { title: "教师团队" };

export default function PublicTeachersPage() {
  return (
    <AdminShell currentPath="/admin/public-teachers">
      <header data-page-hero><h1>教师团队</h1><p>维护老师资料、照片及公开状态。</p></header>
      <TeamEditor />
    </AdminShell>
  );
}
