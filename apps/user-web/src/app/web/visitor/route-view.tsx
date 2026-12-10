import {readPublicCampusContent} from "./public-campus-content";
import {DEFAULT_CAMPUS_PHOTOS} from "../../../../../../packages/brand-assets/campus-dynamics";
import { readPublicCommunity } from "./public-community";
import { CampusCarousel } from "./campus-carousel";
import type { ParentReviewCard } from "../../../../../../packages/contracts/src/website-community";
import type { ReactNode } from "react";
import { notFound } from "next/navigation.js";
import {
  createSyntheticPublicVerticalResponse,
  isPublicDayFlow,
  resolvePublicVertical,
} from "../../../pages/visitor-public-verticals";
import {
  PublicInstitutionClient,
  type PublicInstitutionReadState,
  type PublicInstitutionVisitorItem,
} from "./public-institution";
import { campuses, services, steps } from "./visitor-editorial";
import { ContactInformationPage, TermsInformationPage } from "./information-pages";
import { Quote } from "lucide-react";
import { DirectionIcon } from "../direction-icon";
import { SiteBreadcrumb, SiteFooter, SiteHeader, type VisitorSection } from "./site-header";

const publicVerticals = createSyntheticPublicVerticalResponse();
const officialInstitution = {
  introduction:
    "一家和别的学习机构不一样、崇尚个性化的学习中心。我们注重培养孩子的学习能力、学习习惯与学习兴趣，做有温度的教育，温暖孩子成长之路。",
  vision: "做家长最信任的托育平台，成为最有爱最具影响力的教育企业。",
  idea: "做有温度的教育 温暖孩子成长路",
  mission:
    "成就每一个同芯学园人精神和物质双向幸福的同时，为更多学子成长赋能，让每一个家庭因为我们的存在变得更加幸福和快乐！",
  values: "向善向上，学生至上。至诚守信，谦虚感恩。创新协作，修己达人。",
} as const;

function unavailableMessage(state: PublicInstitutionReadState): string {
  if (state === "NOT_CONFIGURED") return "公开机构资料尚未配置，暂时无法展示。";
  if (state === "EMPTY" || state === "READY") return "当前没有已发布且可公开的内容。";
  return "公开机构资料暂时无法读取，请稍后重试。";
}

function unavailablePage(title: string, state: PublicInstitutionReadState): ReactNode {
  return (
    <main
      id="main-content"
      className="visitor-main public-vertical-main"
      aria-labelledby="visitor-unavailable-heading"
    >
      <section className="public-vertical-hero" role="status" aria-live="polite">
        <p className="visitor-section-kicker">同芯学园 · 访客公开信息</p>
        <h1 id="visitor-unavailable-heading">{title}</h1>
        <p className="public-vertical-lede">{unavailableMessage(state)}</p>
        <SiteBreadcrumb current="公开信息" />
      </section>
    </main>
  );
}

function publicContentPage(
  title: string,
  summary: string,
  paragraphs: readonly string[],
): ReactNode {
  return (
    <main
      id="main-content"
      className="visitor-main public-vertical-main"
      aria-labelledby="visitor-content-heading"
      data-synthetic="true"
    >
      <article className="content-page visitor-content-page">
        <header className="visitor-content-header">
          <p className="eyebrow">同芯学园 · 已发布公开内容 · 合成数据</p>
          <p className="visitor-content-brand">公开资料来自已发布的机构内容。</p>
        </header>
        <p className="status-message" role="status" aria-live="polite">
          当前显示已发布且可公开的内容。
        </p>
        <header data-page-hero><h1 id="visitor-content-heading">{title}</h1></header>
        {summary.length > 0 ? <p className="public-vertical-lede">{summary}</p> : null}
        <div className="content-body">
          {paragraphs.map((paragraph, index) => (
            <p key={`${index}:${paragraph}`}>{paragraph}</p>
          ))}
        </div>
        <SiteBreadcrumb current="公开信息" />
      </article>
    </main>
  );
}

function officialInstitutionPage(): ReactNode {
  return (
    <main
      id="main-content"
      className="visitor-main public-vertical-main"
      aria-labelledby="official-institution-heading"
      data-official-institution-profile
    >
      <SiteBreadcrumb current="学园介绍" />
      <section className="public-vertical-hero banner-hero banner-institution" aria-labelledby="official-institution-heading">
        <h1 id="official-institution-heading" className="visually-hidden">学园介绍</h1>
      </section>
      <section className="public-vertical-section" aria-label="学园简介">
        <p className="public-vertical-lede">{officialInstitution.introduction}</p>
      </section>
      <section
        id="institution-culture"
        className="public-vertical-section"
        aria-labelledby="official-culture-heading"
      >
        <div className="visitor-section-heading">
          <div>
            <p className="visitor-section-kicker">同芯学园 · 企业文化</p>
            <h2 id="official-culture-heading">做有温度的教育</h2>
          </div>
        </div>
        <div className="public-vertical-grid">
          <article className="public-vertical-card">
            <p className="visitor-section-kicker">愿景</p>
            <p>{officialInstitution.vision}</p>
          </article>
          <article className="public-vertical-card">
            <p className="visitor-section-kicker">理念</p>
            <p>{officialInstitution.idea}</p>
          </article>
          <article className="public-vertical-card">
            <p className="visitor-section-kicker">使命</p>
            <p>{officialInstitution.mission}</p>
          </article>
          <article className="public-vertical-card">
            <p className="visitor-section-kicker">价值观</p>
            <p>{officialInstitution.values}</p>
          </article>
        </div>
      </section>
      <section className="public-vertical-section" aria-labelledby="campuses-heading">
        <a className="text-link" href="/web/visitor/institution/teachers">认识教师团队<DirectionIcon /></a>
        <h2 id="campuses-heading">校区分布</h2>
        <p className="public-vertical-lede">{campuses.join("、")}，共 {campuses.length} 个校区。</p>
      </section>
    </main>
  );
}

function publicHomePage(
  items: readonly PublicInstitutionVisitorItem[],
  dynamicState: PublicInstitutionReadState,
  reviews: ParentReviewCard[],
  reviewError: boolean,
  campusContent: Awaited<ReturnType<typeof readPublicCampusContent>>,
): ReactNode {
  const { activities, gallery, introductions } = campusContent;
  const activityError = campusContent.state === "ERROR";
  const galleryError = campusContent.galleryState === "ERROR";
  return (
    <main
      id="main-content"
      className="visitor-main public-vertical-main"
      aria-labelledby="visitor-home-heading"
    >
      <section
        className="public-vertical-hero visitor-home-intro banner-hero banner-home"
        aria-labelledby="visitor-home-heading"
        data-official-institution-profile
      >
        <h1 id="visitor-home-heading" className="visually-hidden">做有温度的教育 温暖孩子成长路</h1>
        <div className="hero-actions">
          <a className="button banner-home-button" href="/web/visitor/institution">
            了解同芯学园
            <DirectionIcon />
          </a>
        </div>
      </section>
      {dynamicState === "ERROR" ? (
        <p className="status-message" role="status" aria-live="polite">
          校园动态暂时无法读取，机构介绍仍可浏览。
        </p>
      ) : null}
      {items.length > 0 ? (
        <section
          className="public-vertical-section"
          aria-labelledby="visitor-public-content-heading"
          data-synthetic="true"
        >
          <div className="visitor-section-heading">
            <div>
              <p className="visitor-section-kicker">公开内容</p>
              <h2 id="visitor-public-content-heading">机构动态</h2>
            </div>
            <p className="section-note">仅展示已审核发布的内容。</p>
          </div>
          <div className="visitor-update-grid">
            {items.map((item) => (
              <article className="content-card" data-synthetic="true" key={item.slug}>

                <h3>{item.title}</h3>
                <p className="content-card-summary">{item.summary}</p>
                <a className="text-link" href={`/visitor/content/${encodeURIComponent(item.slug)}`}>
                  查看内容
                  <DirectionIcon />
                </a>
              </article>
            ))}
          </div>
        </section>
      ) : null}
      <section
        id="visitor-campus-activity"
        className="public-vertical-section visitor-home-activity-section"
        aria-labelledby="visitor-home-activity-heading"
        tabIndex={-1}
      >
        <CampusCarousel photos={galleryError?[]:gallery?.configured?gallery.photos.map(photo=>[photo.source==="preset"?"/assets/campus-dynamics/"+photo.id+".webp":"/api-local/public/content/media/"+photo.id,photo.alt] as const):DEFAULT_CAMPUS_PHOTOS} />
        {galleryError?<p role="status">动态照片暂时无法读取，请稍后刷新。</p>:null}
        {activityError?<p role="status">最新活动暂时无法读取，请稍后刷新。</p>:null}
        {activities.length?<div className="visitor-update-grid" aria-label="近期活动">{activities.slice(0,6).map(activity=><article className="content-card" data-public-activity={activity.id} key={activity.id}>
          <h3>{activity.title}</h3><p>{activity.summary}</p><p>{activity.startDate} 至 {activity.endDate} · {activity.location}</p><p style={{whiteSpace:"pre-wrap"}}>{activity.body}</p>
          {activity.images.map(media => media.mime === "video/mp4"
            ? <video key={media.id} className="visitor-activity-video" src={"/api-local/public/content/media/" + media.id} aria-label={media.alt} controls preload="none" playsInline />
            : <img key={media.id} className="visitor-activity-photo" src={"/api-local/public/content/media/" + media.id} alt={media.alt} loading="lazy" />)}
        </article>)}</div>:null}
      </section>
      <section
        id="visitor-teacher-team"
        className="public-vertical-section campus-introduction-section"
        aria-labelledby="campus-introductions-heading"
        tabIndex={-1}
      >
        <div className="visitor-section-heading">
          <h2 id="campus-introductions-heading">同芯校区介绍</h2>
        </div>
        {introductions.length ? (
          <div className="campus-introduction-grid">
            {introductions.map((campus) => (
              <article className="content-card campus-introduction-card" key={campus.id}>
                {campus.hasPhoto && <img className="campus-introduction-photo"
                  src={"/api-local/public/content/introductions/" + campus.id + "/photo"}
                  alt={campus.name + "照片"} loading="lazy" decoding="async" />}
                <h3>{campus.name}</h3>
                <p>{campus.description}</p>
              </article>
            ))}
          </div>
        ) : <p role="status">{campusContent.introductionState === "ERROR" ? "校区介绍暂时无法读取，请稍后刷新。" : "校区介绍整理中。"}</p>}
      </section>
      <section id="parent-reviews" className="public-vertical-section" aria-labelledby="parent-reviews-heading">
        <div className="visitor-section-heading">
          <h2 id="parent-reviews-heading">家长评价</h2>
        </div>
        {reviews.length ? <div className="public-parent-reviews">{reviews.map(review => <figure className="parent-review-card" key={review.id}>
          <Quote aria-hidden="true" size={30} /><blockquote>{review.body}</blockquote><figcaption>{review.alias} · {review.rating} 分</figcaption>
        </figure>)}</div> : <div className="parent-review-card" role="status"><Quote aria-hidden="true" size={30} /><p>{reviewError ? "家长评价暂时无法读取，请稍后重试。" : "家长评价整理中"}</p></div>}
      </section>
    </main>
  );
}

export async function VisitorRouteView({
  path,
  section,
}: {
  readonly path: string;
  readonly section: VisitorSection;
}) {
  let content: ReactNode;
  const isContentDetail = path.startsWith("/visitor/content/");
  const institutionClient = new PublicInstitutionClient({
    baseUrl: process.env.PUBLIC_API_BASE_URL,
    publicRef: process.env.PUBLIC_CAMPUS_REF,
  });

  if (isContentDetail) {
    const slug = path.slice("/visitor/content/".length);
    const result = await institutionClient.read("home", slug);
    if (result.state === "EMPTY") notFound();
    content =
      result.state === "READY" && result.item !== undefined
        ? publicContentPage(result.item.title, result.item.summary, result.item.body)
        : unavailablePage("访客内容暂不可用", result.state);
  } else if (section === "home") {
    const [result,community,campusContent] = await Promise.all([institutionClient.list("home"),readPublicCommunity(),readPublicCampusContent()]);
    content = publicHomePage(result.state === "READY" ? result.items : [], result.state,community.data.reviews,community.state === "ERROR",campusContent);
  } else if (section === "contact") {
    content = <ContactInformationPage />;
  } else if (section === "terms") {
    content = <TermsInformationPage />;
  } else if (section === "institution") {
    content = officialInstitutionPage();
  } else {
    const result = resolvePublicVertical(publicVerticals, "dayFlow", "PUBLISHED", isPublicDayFlow);
    const flow = result.value;
    content = (
      <main
        id="main-content"
        className="visitor-main public-vertical-main visitor-day-flow"
        aria-labelledby="day-flow-heading"
        data-synthetic="true"
      >
        <SiteBreadcrumb current="服务方向" />
        <section className="public-vertical-hero banner-hero banner-day-flow" aria-labelledby="day-flow-heading">
          <h1 id="day-flow-heading" className="visually-hidden">同芯学园的一日陪伴</h1>
        </section>
        <section className="public-vertical-section" aria-labelledby="day-flow-steps-heading">
          <div className="visitor-section-heading">
            <div>
              <h2 id="day-flow-steps-heading">学习、探索，也好好回家</h2>
            </div>
            <p className="section-note">每个校区具体安排时间可能存在差异，以每个校区实际信息为准。</p>
          </div>
          <div className="public-vertical-timeline">
            {flow?.steps.map((step, index) => (
              <details
                className="public-vertical-timeline-step"
                data-synthetic="true"
                open
                key={step.time}
              >
                <summary>
                  <time>{step.time}</time>
                  <span>
                    <span className="visitor-card-index">{String(index + 1).padStart(2, "0")}</span>
                    <strong className="public-vertical-timeline-title">{step.title}</strong>
                  </span>
                </summary>
                <p>{step.description}</p>
              </details>
            ))}
          </div>
        </section>
        <section id="day" className="public-vertical-section" aria-labelledby="care-day-heading">
          <h2 id="care-day-heading">托管的一天</h2>
          <div className="public-vertical-grid">
            {steps.map(([title, body]) => (
              <article key={title} className="public-vertical-card"><h3>{title}</h3><p>{body}</p></article>
            ))}
          </div>
        </section>
        <section className="public-vertical-section" aria-labelledby="services-heading">
          <h2 id="services-heading">托管服务</h2>
          <div className="public-vertical-timeline">
            {services.map(({ id, title, summary, detail }) => (
              <details id={id} key={id} className="public-vertical-timeline-step">
                <summary><strong>{title}</strong></summary><p>{summary} {detail}</p>
              </details>
            ))}
          </div>
        </section>

      </main>
    );
  }

  return (
    <>
      <SiteHeader active={section} />
      {content}
      <SiteFooter />
    </>
  );
}
