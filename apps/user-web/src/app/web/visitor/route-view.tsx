import { readActivities, readGallery, readCampuses } from "./public-campus-content";
import { readPublicCommunity } from "./public-community";
import { CampusCarousel } from "./campus-carousel";
import { CampusChoice } from "./campus-choice";
import { Suspense, type ReactNode } from "react";
import { notFound } from "next/navigation.js";
import { PublicInstitutionClient, type PublicInstitutionReadState } from "./public-institution";
import { steps } from "./visitor-editorial";
import { ContactInformationPage, TermsInformationPage } from "./information-pages";
import { SchoolDay } from "./school-day";
import { Quote } from "lucide-react";
import { DirectionIcon } from "../direction-icon";
import { SiteBreadcrumb, SiteFooter, SiteHeader, type VisitorSection } from "./site-header";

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
    >
      <article className="content-page visitor-content-page">
        <header className="visitor-content-header">
          <p className="eyebrow">同芯学园 · 已发布公开内容</p>
          <p className="visitor-content-brand">公开资料来自已发布的机构内容。</p>
        </header>
        <p className="status-message" role="status" aria-live="polite">
          当前显示已发布且可公开的内容。
        </p>
        <header data-page-hero>
          <h1 id="visitor-content-heading">{title}</h1>
        </header>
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

function officialInstitutionPage() {
  return (
    <main
      id="main-content"
      className="visitor-main public-vertical-main"
      aria-labelledby="official-institution-heading"
      data-official-institution-profile
    >
      <SiteBreadcrumb current="学园介绍" />
      <section
        className="public-vertical-hero banner-hero banner-institution"
        aria-labelledby="official-institution-heading"
      >
        <div>
          <h1 id="official-institution-heading">学园介绍</h1>
          <p>做有温度的教育，温暖孩子成长路。</p>
        </div>
        <img src="/assets/tongxin/reading.webp" alt="" width={760} height={507} />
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
        <a className="text-link" href="/web/visitor/institution/teachers">
          认识教师团队
          <DirectionIcon />
        </a>
        <h2 id="campuses-heading">校区分布</h2>
        <Suspense fallback={<p>正在读取校区…</p>}>
          <CampusDirectory />
        </Suspense>
      </section>
    </main>
  );
}

async function News({ client }: { client: PublicInstitutionClient }) {
  const result = await client.list("home");
  const items = result.state === "READY" ? result.items : [];
  const dynamicState = result.state;
  return (
    <>
      {" "}
      {dynamicState === "ERROR" ? (
        <p className="status-message" role="status" aria-live="polite">
          校园动态暂时无法读取，机构介绍仍可浏览。
        </p>
      ) : null}
      {items.length > 0 ? (
        <section
          className="public-vertical-section"
          aria-labelledby="visitor-public-content-heading"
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
              <article className="content-card" key={item.slug}>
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
    </>
  );
}
async function Gallery() {
  const { state, gallery } = await readGallery();
  const galleryError = state === "ERROR";
  return (
    <>
      {" "}
      <CampusCarousel
        photos={
          galleryError
            ? []
            : gallery?.configured
              ? gallery.photos.filter(photo => photo.source === "media").map(
                  (photo) =>
                    [
                      "/api-local/public/content/media/" + photo.id,
                      photo.alt,
                    ] as const,
                )
              : []
        }
      />
      {galleryError ? <p role="status">动态照片暂时无法读取，请稍后刷新。</p> : null}
    </>
  );
}
async function Activities() {
  const { state, activities } = await readActivities();
  const activityError = state === "ERROR";
  return (
    <>
      {" "}
      {activityError ? <p role="status">最新活动暂时无法读取，请稍后刷新。</p> : null}
      {activities.length ? (
        <div className="visitor-update-grid" aria-label="近期活动">
          {activities.slice(0, 6).map((activity) => (
            <article className="content-card" data-public-activity={activity.id} key={activity.id}>
              <h3>{activity.title}</h3>
              <p>{activity.summary}</p>
              <p>
                {activity.startDate} 至 {activity.endDate} · {activity.location}
              </p>
              <p style={{ whiteSpace: "pre-wrap" }}>{activity.body}</p>
              {activity.images.map((media) =>
                media.mime === "video/mp4" ? (
                  <video
                    key={media.id}
                    className="visitor-activity-video"
                    src={"/api-local/public/content/media/" + media.id}
                    aria-label={media.alt}
                    controls
                    preload="none"
                    playsInline
                  />
                ) : (
                  <img
                    key={media.id}
                    className="visitor-activity-photo"
                    src={"/api-local/public/content/media/" + media.id}
                    alt={media.alt}
                    loading="lazy"
                  />
                ),
              )}
            </article>
          ))}
        </div>
      ) : null}
    </>
  );
}
async function Reviews() {
  const community = await readPublicCommunity();
  const reviews = community.data.reviews,
    reviewError = community.state === "ERROR";
  return (
    <>
      {" "}
      {reviews.length || reviewError ? (
        <section
          id="parent-reviews"
          className="public-vertical-section"
          aria-labelledby="parent-reviews-heading"
        >
          <div className="visitor-section-heading">
            <h2 id="parent-reviews-heading">家长评价</h2>
          </div>
          {reviews.length ? (
            <div className="public-parent-reviews">
              {reviews.map((review) => (
                <figure className="parent-review-card" key={review.id}>
                  <Quote aria-hidden="true" size={30} />
                  <blockquote>{review.body}</blockquote>
                  <figcaption>
                    {review.alias} · {review.rating} 分
                  </figcaption>
                </figure>
              ))}
            </div>
          ) : (
            <p role="status">家长评价暂时无法读取，请稍后刷新。</p>
          )}
        </section>
      ) : null}
    </>
  );
}

async function CampusDirectory() {
  const { names, introductions, state } = await readCampuses();
  return (
    <>
      <CampusChoice names={names} introductions={introductions} />
      {!introductions.length && (
        <p role="status">
          {state === "ERROR"
            ? "校区介绍暂时无法读取，可先咨询老师。"
            : "可向老师确认服务时段、接送范围和费用。"}
        </p>
      )}
    </>
  );
}

function publicHomePage(client: PublicInstitutionClient) {
  return (
    <main
      id="main-content"
      className="visitor-main public-vertical-main"
      aria-labelledby="visitor-home-heading"
    >
      <SchoolDay />
      <section
        id="visitor-teacher-team"
        className="public-vertical-section campus-introduction-section"
        aria-labelledby="campus-introductions-heading"
        tabIndex={-1}
      >
        <div className="visitor-section-heading">
          <h2 id="campus-introductions-heading">同芯校区介绍</h2>
        </div>
        <Suspense
          fallback={
            <a className="text-link" href="/web/visitor/contact#contact-intent">
              向老师咨询校区
            </a>
          }
        >
          <CampusDirectory />
        </Suspense>
      </section>
      <Suspense fallback={null}>
        <News client={client} />
      </Suspense>
      <section
        id="visitor-campus-activity"
        className="public-vertical-section visitor-home-activity-section"
        aria-labelledby="visitor-home-activity-heading"
        tabIndex={-1}
      >
        <Suspense fallback={<h2 id="visitor-home-activity-heading">同芯学园动态</h2>}>
          <Gallery />
        </Suspense>
        <Suspense fallback={null}>
          <Activities />
        </Suspense>
      </section>
      <Suspense fallback={null}>
        <Reviews />
      </Suspense>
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
    content = publicHomePage(institutionClient);
  } else if (section === "contact") {
    const { names, introductions } = await readCampuses();
    content = <ContactInformationPage campusNames={names} introductions={introductions} />;
  } else if (section === "terms") {
    content = <TermsInformationPage />;
  } else if (section === "institution") {
    content = officialInstitutionPage();
  } else {
    content = (
      <main
        id="main-content"
        className="visitor-main public-vertical-main visitor-day-flow"
        aria-labelledby="day-flow-heading"
      >
        <SiteBreadcrumb current="服务方向" />
        <section
          className="public-vertical-hero banner-hero banner-day-flow"
          aria-labelledby="day-flow-heading"
        >
          <div>
            <h1 id="day-flow-heading">同芯学园的一日陪伴</h1>
            <p>从放学交接，到安心离园。</p>
          </div>
          <img src="/assets/tongxin/snack.webp" alt="" width={760} height={507} />
        </section>
        <section
          id="day"
          className="public-vertical-section"
          aria-labelledby="day-flow-steps-heading"
        >
          <h2 id="day-flow-steps-heading">托管流程示例</h2>
          <p>上学日和假期安排可能不同。服务时间、供餐和收费请与意向校区确认。</p>
          <a href="#day" className="show-all-steps">查看全天流程</a>
          {steps.map(({ id, title, body }) => (
            <article key={id} id={id} tabIndex={-1} className="care-step">
              <h3>{title}</h3>
              <p>{body}</p>
            </article>
          ))}
          <h2>校区服务与费用</h2>
          <Suspense fallback={<a href="/web/visitor/contact#contact-intent">预约咨询</a>}>
            <CampusDirectory />
          </Suspense>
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
