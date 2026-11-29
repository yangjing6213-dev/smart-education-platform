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
