import Link from "next/link";
import { readActivities, readGallery, readCampuses } from "./public-campus-content";
import { readPublicCommunity } from "./public-community";
import { CampusCarousel } from "./campus-carousel";
import { CampusCards, CampusChoice } from "./campus-choice";
import { Suspense, type ReactNode } from "react";
import { notFound } from "next/navigation.js";
import { PublicInstitutionClient, type PublicInstitutionReadState } from "./public-institution";
import { steps } from "./visitor-editorial";
import { ContactInformationPage, TermsInformationPage } from "./information-pages";
import { DayJournal } from "./day-journal";
import { CoverLettering } from "./cover-lettering";
import { SchoolDay } from "./school-day";
import { Quote } from "lucide-react";
import { DirectionIcon } from "../direction-icon";
import { SiteBreadcrumb, SiteFooter, SiteHeader, type VisitorSection } from "./site-header";

const officialInstitution = {
  introduction:
    "一家和别的学习机构不一样、崇尚个性化的学习中心。我们注重培养孩子的学习能力、学习习惯与学习兴趣，做有温度的教育，温暖孩子成长之路。",
  vision: "做家长最信任的托育平台，成为最有爱最具影响力的教育企业。",
  subtitle: "一起读书，一起长大",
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
  const scenes = [
    { title: "愿景", copy: officialInstitution.vision, image: "welcome", alt: "两个小伙伴背着书包走进学园" },
    { title: "使命", copy: officialInstitution.mission, image: "read", alt: "两个小伙伴一起读书，发现书中的嫩芽" },
    { title: "价值观", copy: officialInstitution.values, image: "walk", alt: "放学时，小伙伴们在校门口挥手道别" },
  ];
  return (
    <main
      id="main-content"
      className="visitor-main public-vertical-main institution-story"
      aria-labelledby="official-institution-heading"
      data-official-institution-profile
    >
      <SiteBreadcrumb current="学园介绍" />
      <header className="public-vertical-hero institution-cover">
        <img src="/assets/tongxin/garden-reading.png" width={1448} height={1086}
          fetchPriority="high" alt="两个小伙伴共读一本书，指着书页上的嫩芽" />
        <div>
          <CoverLettering art="introduction">
            <h1 id="official-institution-heading">学园介绍</h1>
          </CoverLettering>
          <CoverLettering art="together">
            <p>{officialInstitution.subtitle}</p>
          </CoverLettering>
        </div>
      </header>
      <section className="institution-intro" aria-label="学园简介">
        <p>{officialInstitution.introduction}</p>
      </section>
      <section id="institution-culture" className="institution-scenes" aria-label="同芯学园 · 企业文化">
        {scenes.map(({ title, copy, image, alt }) => (
          <article key={image}>
            <img src={`/assets/tongxin/garden-${image}.webp`} alt={alt} width={1180} height={787} />
            <h2>{title}</h2>
            <p>{copy}</p>
          </article>
        ))}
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

async function HomeCampuses() {
  const { introductions, state } = await readCampuses();
  return (
    <section
      id="visitor-teacher-team"
      className="public-vertical-section campus-introduction-section"
      aria-labelledby="campus-introductions-heading"
      tabIndex={-1}
    >
      <div className="visitor-section-heading">
        <h2 id="campus-introductions-heading">同芯校区介绍</h2>
      </div>
      <div className="campus-scene-pair">
        <img src="/assets/tongxin/campus-hall.jpg" width={1920} height={1080} loading="lazy"
          alt="同芯学园走廊的餐食展示墙与阅读角" />
        <img src="/assets/tongxin/campus-reception.jpg" width={1920} height={1080} loading="lazy"
          alt="同芯学园前台与图书陈列区" />
      </div>
      {introductions.length ? (
        <CampusCards introductions={introductions} />
      ) : (
        <p role="status">{state === "ERROR" ? "校区介绍暂时无法读取，请稍后再试。" : "校区介绍整理中。"}</p>
      )}
    </section>
  );
}

async function CampusDirectory() {
  const { names, introductions, state } = await readCampuses(true);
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
        <News client={client} />
      </Suspense>
      <Suspense fallback={null}>
        <HomeCampuses />
      </Suspense>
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
    content = <ContactInformationPage />;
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
        <SiteBreadcrumb current="专业服务" />
        <DayJournal />
        <section
          id="care-services"
          className="public-vertical-section"
          aria-labelledby="day-flow-steps-heading"
        >
          <h2 id="day-flow-steps-heading">服务须知</h2>
          <p>上学日和假期安排可能不同。服务时间、供餐和收费请与意向校区确认。</p>
          <a href="#day" className="show-all-steps">查看全天作息</a>
          {steps.map(({ id, title, body }) => (
            <article key={id} id={id} tabIndex={-1} className="care-step">
              <h3>{title}</h3>
              <p>{body}</p>
            </article>
          ))}
          <h2>校区服务与费用</h2>
          <Suspense fallback={<Link href="/web/visitor/contact#contact-intent">预约咨询</Link>}>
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
