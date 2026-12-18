import { StudentsPanel } from "./students-panel";
import { StaffPage } from "../staff-page";
export const metadata = { title: "班级名单" };
export default function Page() {
  return (
    <StaffPage active="students" title="班级名单">
      <header data-page-hero>
        <h1>班级名单</h1>
        <p>查看并维护自己负责班级的学生资料。</p>
      </header>
      <StudentsPanel />
    </StaffPage>
  );
}
