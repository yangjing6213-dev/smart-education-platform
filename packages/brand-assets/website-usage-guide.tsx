import { USAGE_GUIDE_ROLES, type UsageGuideRole, type UsageGuideSection } from "../contracts/src/usage-guide";
import "./website-usage-guide.css";

export function WebsiteUsageGuide({
  role,
  sections,
  workbenchHref,
}: {
  readonly role: UsageGuideRole;
  readonly sections: readonly UsageGuideSection[];
  readonly workbenchHref?: string;
}) {
  return (
    <article className="usage-guide-reader">
      <header data-page-hero>
        <h1>使用指导</h1>
        <p>{USAGE_GUIDE_ROLES[role]}的网页操作步骤。展开要办理的事项即可查阅。</p>
        {workbenchHref ? <a className="usage-guide-return" href={workbenchHref}>返回工作台</a> : null}
      </header>
      <div className="usage-guide-sections">
        {sections.map((section, index) => (
          <details className="usage-guide-section" key={section.title} open={index === 0}>
            <summary>{section.title}</summary>
            <div className="usage-guide-section-body">
              <ol>
                {section.steps.map((step) => <li key={step}>{step}</li>)}
              </ol>
              <p><strong>完成后</strong> {section.result}</p>
              {section.help ? <p><strong>遇到问题</strong> {section.help}</p> : null}
            </div>
          </details>
        ))}
      </div>
    </article>
  );
}
