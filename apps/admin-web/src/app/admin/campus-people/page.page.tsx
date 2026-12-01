import { AdminShell } from "../../admin-shell";
import { PeoplePanel } from "./people-panel";
export const metadata = { title: "校区人员名单" };
export default function Page() {
  return (
    <AdminShell currentPath="/admin/campus-people">
      <header data-page-hero>
        <h1>校区人员名单</h1>
        <p>按班级查看学生与老师，维护资料和在园状态。</p>
      </header>
      <PeoplePanel />
    </AdminShell>
  );
}
