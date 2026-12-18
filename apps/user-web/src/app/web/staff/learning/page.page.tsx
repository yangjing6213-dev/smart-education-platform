import { LearningReviewPanel } from "./learning-review-panel";
import { StaffPage } from "../staff-page";
export const metadata = { title: "学习跟进与摘要复核", robots: { index: false, follow: false } };
export default function Page() {
  return (
    <StaffPage active="learning" title="学习跟进与摘要复核">
      <header data-page-hero>
        <h1>学习跟进与摘要复核</h1>
        <p>查看负责班级的联系请求，核对学习情况后发布家长摘要。</p>
      </header>
      <LearningReviewPanel />
    </StaffPage>
  );
}
