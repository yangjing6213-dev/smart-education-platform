"use client";

export function WebsiteBreadcrumb({
  homeHref,
  homeLabel,
  current,
}: {
  readonly homeHref: string;
  readonly homeLabel: string;
  readonly current: string;
}) {
  return (
    <nav className="website-breadcrumb" aria-label="当前位置">
      <ol>
        <li><a href={homeHref}>{homeLabel}</a></li>
        <li aria-current="page">
          <span className="website-breadcrumb-separator" aria-hidden="true" />
          {current}
        </li>
      </ol>
    </nav>
  );
}

export function WebsiteInbox({
  id,
  icon,
  children,
  open,
  onOpenChange,
}: {
  readonly id: string;
  readonly icon: React.ReactNode;
  readonly children: React.ReactNode;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}) {
  return (
    <>
      <button
        className="website-inbox-trigger"
        type="button"
        aria-haspopup="dialog"
        aria-controls={id}
        aria-expanded={open}
        onClick={(event) => {
          const panel = event.currentTarget.nextElementSibling;
          if (panel instanceof HTMLDialogElement && !panel.open) {
            panel.showModal();
            onOpenChange(true);
          }
        }}
      >
        {icon}
        <span>站内信息</span>
      </button>
      <dialog
        className="website-inbox-dialog"
        id={id}
        aria-labelledby={id + "-title"}
        onClose={(event) => {
          onOpenChange(false);
          const trigger = event.currentTarget.previousElementSibling;
          if (trigger instanceof HTMLButtonElement) trigger.focus();
        }}
      >
        <header className="website-inbox-header">
          <h2 id={id + "-title"}>站内信息</h2>
          <form method="dialog">
            <button aria-label="关闭站内信息" type="submit">×</button>
          </form>
        </header>
        {open ? children : null}
      </dialog>
    </>
  );
}


export function WebsiteFooterLinks({ organizationHref }: { readonly organizationHref?: string | undefined }) {
  return (
    <nav className="website-footer-links" aria-label="帮助与条款">
      <div className="website-footer-group">
        <h2 className="visually-hidden">帮助与服务</h2>
        <a href={organizationHref ?? "/web/visitor/contact#faq"}>{organizationHref ? "机构公开资料" : "常见问题与联系"}</a>
        <a href="/web/login">账号登录</a>
      </div>
      <div className="website-footer-group">
        <h2 className="visually-hidden">合规条款</h2>
        {!organizationHref && <a href="/web/visitor/terms#privacy">隐私与个人信息保护</a>}
        <a href={organizationHref ? "/fonts/OPPO%20Sans%204.0%20License%20Notice.txt" : "/web/visitor/terms"}>字体与版权</a>
      </div>
    </nav>
  );
}
