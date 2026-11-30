import { DirectionIcon } from "../direction-icon";

const campuses = ["四小校区", "滨海校区", "八小校区", "五小校区", "后港校区"] as const;

const services = [
  { id: "pickup", title: "课后接送与照看", summary: "了解孩子从学校到校区，怎样与老师交接。", detail: "告诉老师孩子就读的学校，一起确认对应校区的接送范围、集合地点和交接方式。" },
  { id: "study", title: "学习习惯与作业陪伴", summary: "留出安静的时间，陪孩子把手上的事一件件做完。", detail: "托管中的学习陪伴关注学习能力、习惯与兴趣。咨询时可以和老师谈谈孩子整理作业、安排时间时遇到的困难。" },
  { id: "communication", title: "成长记录与家校沟通", summary: "从一条记录开始，了解孩子在校区的日常。", detail: "家长账号完成孩子绑定并通过审核后，可查看老师已发布的成长记录。需要进一步了解时，可以就具体记录与老师沟通。" },
] as const;

const steps = [
  ["放学交接", "确认学校和接送安排，与老师完成交接。"],
  ["到园安顿", "整理书包和用品，准备当天的学习和活动。"],
  ["学习与活动", "在老师陪伴下安排作业、阅读或参与校区活动。"],
  ["离园沟通", "和老师完成离园交接，了解孩子当天的情况。"],
] as const;

const questions = [
  ["要先注册账号才能预约吗？", "可以直接填写咨询表，留下联系人和手机号，选择想了解的事项。"],
  ["怎样确认哪个校区可以接孩子？", "在咨询方向里选择「课后托管」。老师联系您时，可以一起确认就读学校、接送范围和合适的校区。"],
  ["可以先和老师聊聊孩子的学习习惯吗？", "可以。在老师回电时，说说孩子写作业或安排时间遇到的困难。"],
  ["托管时间和餐食怎样确认？", "各校区的服务安排请向对应老师确认，可以在回电时一起询问。"],
  ["在哪里看孩子的成长记录？", "从「账号登录」进入家长端。绑定关系通过审核后，打开成长记录即可查看老师已发布的内容。"],
  ["预约要填写孩子的姓名吗？", "预约只需留下联系人的称呼和手机号，咨询方向可以选填。"],
] as const;

export function CampusBand() {
  return <section className="tx-campus-band" aria-label="校区分布">
    <p><strong>{campuses.length}</strong> 个校区</p>
    <ul>{campuses.map(name => <li key={name}>{name}</li>)}</ul>
  </section>;
}

export function ServiceDirectory({ expanded = false }: { readonly expanded?: boolean }) {
  return <section className="tx-section tx-split" aria-label="托管服务">
    <div><h2>{expanded ? "可以向老师了解什么？" : "托管服务"}</h2>
      <p className="tx-lead">从课后接送，到学习陪伴和家校沟通。</p></div>
    <div className="tx-list">{services.map(({ id, title, summary, detail }, i) => expanded
      ? <details key={id} id={id} open={i === 0}><summary>{title}</summary><p>{detail}</p></details>
      : <a className="tx-list-link" href={"/web/visitor/day-flow#" + id} key={id}>
          <span><strong>{title}</strong><small>{summary}</small></span>
          <span className="tx-disc"><DirectionIcon /></span>
        </a>)}</div>
  </section>;
}

export function CampusDay() {
  return <section className="tx-section tx-day" id="day" aria-labelledby="tx-day-heading">
    <div className="tx-heading"><h2 id="tx-day-heading">托管的一天</h2><p>具体时间和接送安排由对应校区与家长确认。</p></div>
    <ol>{steps.map(([title, body]) => <li key={title}><h3>{title}</h3><p>{body}</p></li>)}</ol>
  </section>;
}

export function FamilyQuestions() {
  return <section className="tx-section tx-split" id="faq" aria-labelledby="faq-heading">
    <div><h2 id="faq-heading">家长常问</h2><p className="tx-lead">从第一次咨询，到第一次查看成长记录。</p></div>
    <div className="tx-list">{questions.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
  </section>;
}

export function CampusStory() {
  return <section id="visitor-campus-activity" className="tx-section tx-story" aria-labelledby="visitor-home-activity-heading" tabIndex={-1}>
    <div className="tx-heading"><h2 id="visitor-home-activity-heading">同芯学园动态</h2></div>
    <img data-institution-activity-photo className="visitor-home-activity-photo" src="/assets/institution-activity-visit.jpg"
      alt="同芯学园校园活动现场" width={1600} height={977} loading="lazy" decoding="async" />
    <div className="tx-story-note"><div><h3>书香伴我行研学活动</h3><p>孩子们和带队老师一起留下了这张合影。</p></div>
      <a className="tx-link" href="#visitor-teacher-team">认识带队的老师<DirectionIcon /></a></div>
  </section>;
}

export function TeacherTeam() {
  return <section id="visitor-teacher-team" className="tx-section" aria-labelledby="institution-team-heading" tabIndex={-1}>
    <div className="tx-heading"><h2 id="institution-team-heading">用心陪伴孩子成长</h2><p>认识在同芯陪伴孩子的老师们。</p></div>
    <div className="institution-team-grid">
      <img className="institution-team-photo" src="/assets/teacher-team-outdoor.jpg" alt="同芯学园教师团队户外合影" width={1600} height={1036} loading="lazy" decoding="async" />
      <img className="institution-team-photo" src="/assets/teacher-team-campus.jpg" alt="同芯学园教师团队校区合影" width={1210} height={804} loading="lazy" decoding="async" />
    </div>
  </section>;
}
