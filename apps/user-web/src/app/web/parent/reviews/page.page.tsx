import { SiteHeader, SiteFooter, SiteBreadcrumb } from "../../visitor/site-header";
import { ParentReviewPanel } from "./review-panel";
export const metadata = { title: "我的评价" };
export default function Page() {
  return (
    <>
      <SiteHeader active="parent-home" />
      <main id="main-content" className="visitor-main public-vertical-main">
        <SiteBreadcrumb current="我的评价" />
        <header className="public-vertical-hero" data-page-hero>
          <h1>我的评价</h1>
          <p>分享真实体验，帮助同芯学园持续改进。</p>
        </header>
        <ParentReviewPanel />
      </main>
      <SiteFooter />
    </>
  );
}
