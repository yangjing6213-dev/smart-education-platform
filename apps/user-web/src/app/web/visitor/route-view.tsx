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
import { CampusBand, CampusDay, CampusStory, FamilyQuestions, ServiceDirectory, TeacherTeam } from "./visitor-editorial";
import { ContactIntent } from "./contact-intent";
import { DirectionIcon } from "../direction-icon";
import { SiteFooter, SiteHeader, type VisitorSection } from "./site-header";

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
        <a className="button button-dark" href="/#visitor-home">
          <DirectionIcon direction="left" />
          返回访客首页
        </a>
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
        <h1 id="visitor-content-heading">{title}</h1>
        {summary.length > 0 ? <p className="public-vertical-lede">{summary}</p> : null}
        <div className="content-body">
          {paragraphs.map((paragraph, index) => (
            <p key={`${index}:${paragraph}`}>{paragraph}</p>
          ))}
        </div>
        <a className="button button-secondary" href="/#visitor-home" aria-label="返回访客首页">
          <DirectionIcon direction="left" />
          返回访客首页
        </a>
      </article>
    </main>
  );
}

function officialInstitutionPage(): ReactNode {
  return (
    <main id="main-content" className="tx-public" aria-labelledby="official-institution-heading" data-official-institution-profile>
      <section className="tx-subhead">
        <h1 id="official-institution-heading">认识同芯学园</h1><p>{officialInstitution.introduction}</p>
      </section>
      <section id="institution-culture" className="tx-section tx-split" aria-labelledby="official-culture-heading">
        <div><h2 id="official-culture-heading">我们重视什么</h2></div>
        <div className="tx-list">
          <details open><summary>孩子的学习能力、习惯与兴趣</summary><p>我们希望孩子拥有自己的学习方法，也愿意在老师的陪伴下继续尝试。</p></details>
          <details><summary>同芯的理念</summary><p>{officialInstitution.idea}</p></details>
          <details><summary>愿景与使命</summary><p>{officialInstitution.vision}</p><p>{officialInstitution.mission}</p></details>
          <details><summary>老师共同坚持的价值观</summary><p>{officialInstitution.values}</p></details>
          <small data-institution-copy-source="fixed">本页机构介绍为网站固定文案，目前不由管理后台编辑。</small>
        </div>
      </section>
      <CampusBand /><TeacherTeam /><CampusStory />
      <section className="tx-end"><p>想了解适合孩子的托管安排？</p><a className="tx-action" href="/#contact-intent">预约咨询</a></section>
    </main>
  );
}

function publicHomePage(
  items: readonly PublicInstitutionVisitorItem[],
  dynamicState: PublicInstitutionReadState,
): ReactNode {
  return (
    <main
      id="main-content"
      className="tx-public"
      aria-labelledby="visitor-home-heading"
    >
      <section className="tx-hero" aria-labelledby="visitor-home-heading" data-official-institution-profile>
        <div className="tx-hero-copy">
          <h1 id="visitor-home-heading"><span>放学以后，</span><span>来同芯学园。</span></h1>
          <p>为小学生提供课后托管、学习陪伴和家校沟通。</p>
          <div className="tx-actions"><a className="tx-action" href="#contact-intent">预约咨询</a>
            <a className="tx-link" href="/web/visitor/day-flow#day">看看托管的一天<DirectionIcon /></a></div>
        </div>
        <figure><img src="/assets/cover-team.webp" width={1600} height={1200}
          alt="同芯学园老师们在户外活动中合影" loading="lazy" decoding="async" /></figure>
      </section>
      <CampusBand />
      <ServiceDirectory />
      <CampusDay />
      <CampusStory />
      <TeacherTeam />
      {dynamicState === "ERROR" ? (
        <p className="status-message" role="status" aria-live="polite">
          校园动态暂时无法读取，机构介绍仍可浏览。
        </p>
      ) : null}
      {items.length > 0 ? (
        <section
          className="tx-section"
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
                <p className="eyebrow">公开内容 · 模拟数据</p>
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
      <FamilyQuestions />
      <section id="contact-intent" className="tx-section tx-split tx-consult" aria-labelledby="contact-intent-heading" tabIndex={-1}>
        <div><h2 id="contact-intent-heading">预约咨询</h2>
          <p className="tx-lead">想要更多了解同芯学园，在下方填写联系方式，老师将会联系你。</p></div>
        <noscript>请启用浏览器的 JavaScript 后提交预约咨询。</noscript>
        <ContactIntent />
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
    const result = await institutionClient.list("home");
    content = publicHomePage(result.state === "READY" ? result.items : [], result.state);
  } else if (section === "institution") {
    content = officialInstitutionPage();
  } else {
    const result = resolvePublicVertical(publicVerticals, "dayFlow", "PUBLISHED", isPublicDayFlow);
    const flow = result.value;
    content = (
      <main
        id="main-content"
        className="tx-public tx-service-page"
        aria-labelledby="day-flow-heading"
        data-synthetic="true"
      >
        <section className="tx-subhead" aria-labelledby="day-flow-heading">
          <h1 id="day-flow-heading">服务方向</h1><p>从接送到学习陪伴，先看看校区如何安排放学后的这一段时间。</p>
        </section>
        <ServiceDirectory expanded />
        <CampusDay />
        <details className="tx-sample-flow"><summary>查看一日流程示例</summary>
        <section className="tx-section">
          <h2>{flow?.title ?? "一日流程"}</h2>
          <p className="public-vertical-lede">{flow?.summary ?? "暂无可公开的一日流程。"}</p>
          <p className="status-message" role="status" aria-live="polite">
            已加载合成的一日流程示例。
          </p>
          <span className="public-vertical-chip">仅作演示 · 不代表真实校区安排</span>
        </section>
        <section className="tx-section" aria-labelledby="day-flow-steps-heading">
          <div className="visitor-section-heading">
            <div>
              <p className="visitor-section-kicker">一段放学后时光</p>
              <h2 id="day-flow-steps-heading">学习、探索，也好好回家</h2>
            </div>
            <p className="section-note">具体安排以经确认的校区信息为准。</p>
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
        </details>
        <FamilyQuestions />
        <section className="public-vertical-callout tx-end" aria-labelledby="day-flow-next-heading">
          <h2 id="day-flow-next-heading">每一天都留有余地</h2>
          <p>流程仅用于说明服务节奏，具体安排以经确认的校区信息为准。</p>
          <a className="button button-dark" href="/#visitor-home">
            <DirectionIcon direction="left" />
            返回访客首页
          </a>
        </section>
      </main>
    );
  }

  return (
    <>
      <SiteHeader active={section} />
      {content}
      <SiteFooter showInstitutionNote={section !== "home" || isContentDetail} />
    </>
  );
}
