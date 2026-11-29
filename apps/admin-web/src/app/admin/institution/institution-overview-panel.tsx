import Link from "next/link";
import { ClipboardCheck, Files, NotebookPen, Triangle, UsersRound } from "lucide-react";

const QUICK_LINKS = [
  {
    href: "/admin/binding-review",
    title: "家长关系审核",
    description: "查看家长提交的关系申请。",
    icon: ClipboardCheck,
  },
  {
    href: "/admin/care-record-review",
    title: "成长记录审核与发布",
    description: "审核成长记录，再决定是否向家长开放。",
    icon: NotebookPen,
  },
  {
    href: "/admin/home-content",
    title: "首页内容管理",
    description: "编辑本机展示内容并查看发布状态。",
    icon: Files,
  },
  {
    href: "/admin/public-teachers",
    title: "教师介绍管理",
    description: "维护模拟教师介绍的本机展示状态。",
    icon: UsersRound,
  },
] as const;

export function InstitutionOverviewPanel() {
  return (
    <section aria-labelledby="institution-overview-title" className="institution-overview-panel">
      <header className="institution-overview-header">
        <h1 id="institution-overview-title">机构概览</h1>
        <p>查看当前模拟范围，并直接进入常用管理工作。</p>
      </header>

      <dl aria-label="当前合成范围" className="institution-overview-scope">
        <div>
          <dt>机构</dt>
          <dd>模拟机构</dd>
        </div>
        <div>
          <dt>校区</dt>
          <dd>模拟东校区</dd>
        </div>
      </dl>

      <section
        aria-labelledby="institution-overview-shortcuts"
        className="institution-overview-work"
      >
        <div className="institution-overview-section-heading">
          <h2 id="institution-overview-shortcuts">常用工作</h2>
        </div>
        <ul className="institution-overview-links">
          {QUICK_LINKS.map(({ href, title, description, icon: Icon }) => (
            <li key={href}>
              <Link className="institution-overview-link" href={href}>
                <Icon aria-hidden="true" className="institution-overview-icon" focusable="false" size={22} />
                <span className="institution-overview-link-copy">
                  <strong>{title}</strong>
                  <span>{description}</span>
                </span>
                <Triangle aria-hidden="true" className="tongxin-direction institution-overview-arrow"
                  fill="currentColor" focusable="false" size={12} />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <p className="institution-overview-note">
        本页只展示本机模拟资料；链接不会连接真实机构服务，也不会执行真实审核或发布。
      </p>
    </section>
  );
}
