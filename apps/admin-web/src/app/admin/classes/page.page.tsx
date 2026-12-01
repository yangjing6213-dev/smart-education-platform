import { AdminShell } from "../../admin-shell";
import { ClassesPanel } from "./classes-panel";
export const metadata = { title: "班级清单" };
export default function Page() {
  return (
    <AdminShell currentPath="/admin/classes">
      <header data-page-hero>
        <h1>班级清单</h1>
        <p>创建班级，维护名称，查看负责老师与在园人数。</p>
      </header>
      <ClassesPanel />
    </AdminShell>
  );
}
