import { SiteHeader, SiteFooter, SiteBreadcrumb } from "../../visitor/site-header";
import { StaffNavigation } from "../staff-navigation";
import { StudentsPanel } from "./students-panel";
export const metadata = { title: "班级学生名单" };
export default function Page() {
  return (
    <>
      <SiteHeader active="staff-workbench" />
      <main id="main-content" className="visitor-main public-vertical-main">
        <SiteBreadcrumb current="班级学生名单" />
        <header data-page-hero>
          <h1>班级学生名单</h1>
          <p>查看并维护自己负责班级的学生资料。</p>
        </header>
        <div className="directory-staff-layout">
          <StaffNavigation active="students" />
          <StudentsPanel />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
