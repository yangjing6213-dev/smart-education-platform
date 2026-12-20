"use client";

type NavigationLink = "a" | React.ComponentType<{ href: string; children: React.ReactNode }>;

export function WebsiteBreadcrumb({
  linkComponent: Link = "a",
  homeHref,
  homeLabel,
  current,
}: {
  readonly linkComponent?: NavigationLink;
  readonly homeHref: string;
  readonly homeLabel: string;
  readonly current: string;
}) {
  return (
    <nav className="website-breadcrumb" aria-label="当前位置">
      <ol>
        <li><Link href={homeHref}>{homeLabel}</Link></li>
        <li aria-current="page">
          <span className="website-breadcrumb-separator" aria-hidden="true" />
          {current}
        </li>
      </ol>
    </nav>
  );
}

// Keep form focus clear of the fixed inbox, including fields already inside the viewport.
function keepFocusAboveInbox(trigger: HTMLButtonElement | null) {
  if (!trigger) return;
  const reveal = ({ target }: FocusEvent) => {
    if (
      !(target instanceof HTMLElement) ||
      target === trigger ||
      !target.matches("input, select, textarea, button:focus-visible") ||
      target.closest("dialog")
    ) {
      return;
    }
    const field = target.getBoundingClientRect();
    const inbox = trigger.getBoundingClientRect();
    const gap = 8;
    if (
      field.right > inbox.left - gap && field.left < inbox.right + gap &&
      field.bottom > inbox.top - gap && field.top < inbox.bottom + gap
    ) {
      target.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    }
  };
  document.addEventListener("focusin", reveal);
  return () => document.removeEventListener("focusin", reveal);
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
        ref={keepFocusAboveInbox}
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


export function WebsiteFooterLinks({ organizationHref, linkComponent: Link = "a" }: {
  readonly organizationHref?: string | undefined;
  readonly linkComponent?: NavigationLink;
}) {
  return (
    <nav className="website-footer-links" aria-label="帮助与条款">
      <div className="website-footer-group">
        <h2 className="visually-hidden">帮助与服务</h2>
        <Link href={organizationHref ?? "/web/visitor/contact#faq"}>{organizationHref ? "机构公开资料" : "常见问题与联系"}</Link>
        <Link href="/web/login">账号登录</Link>
      </div>
      <div className="website-footer-group">
        <h2 className="visually-hidden">合规条款</h2>
        {!organizationHref && <Link href="/web/visitor/terms#privacy">隐私与个人信息保护</Link>}
        {organizationHref
          ? <a href="/fonts/OPPO%20Sans%204.0%20License%20Notice.txt">字体与版权</a>
          : <Link href="/web/visitor/terms">字体与版权</Link>}
      </div>
    </nav>
  );
}
