import { AdminShell } from "../../admin-shell";
import { ParentReviewsPanel } from "./reviews-panel";
export const metadata = { title: "家长评价审核" };
export default function Page() {
  return (
    <AdminShell currentPath="/admin/parent-reviews">
      <header data-page-hero>
        <h1>家长评价审核</h1>
        <p>审核评价，并选择是否在首页展示。</p>
      </header>
      <ParentReviewsPanel />
    </AdminShell>
  );
}
