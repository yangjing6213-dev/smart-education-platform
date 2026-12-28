"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  NoticeInviteClient,
  noticeReference,
  type AdminNotice,
  type NoticeInviteSnapshot,
} from "./notice-invite-client";

const STATUS_LABEL: Record<AdminNotice["status"], string> = {
  DRAFT: "草稿",
  SUBMITTED: "待审核",
  RETURNED: "已退回",
  APPROVED: "已审核，待发布",
  PUBLISHED: "已发布",
  REVOKED: "已撤回",
};

const INITIAL: NoticeInviteSnapshot = {
  status: "CHECKING",
  displayName: "",
  canPublish: false,
  canRevoke: false,
  notices: [],
  message: "正在确认账号权限…",
};

function targetLabel(target: AdminNotice["target"]): string {
  return target === "CLASS" ? "班级通知" : "机构公告";
}

export function NoticeReviewPanel() {
  const client = useMemo(() => new NoticeInviteClient(), []);
  const [snapshot, setSnapshot] = useState(INITIAL);
  const [confirmedId, setConfirmedId] = useState<string | null>(null);
  const busyRef = useRef(true);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    void client.connect().then(() => {
      if (!mountedRef.current) return;
      busyRef.current = false;
      setSnapshot(client.snapshot);
    });
    return () => {
      mountedRef.current = false;
      client.disconnect();
    };
  }, [client]);

  async function perform(action: () => Promise<void>, allowUnavailable = false) {
    if (busyRef.current || (!allowUnavailable && snapshot.status !== "READY")) return;
    busyRef.current = true;
    setConfirmedId(null);
    setSnapshot({
      ...client.snapshot,
      status: "BUSY",
      notices: [],
      message: "正在更新通知…",
    });
    try {
      await action();
    } finally {
      if (mountedRef.current) {
        busyRef.current = false;
        setSnapshot(client.snapshot);
      }
    }
  }

  const busy = snapshot.status === "CHECKING" || snapshot.status === "BUSY";
  const ready = snapshot.status === "READY";

  function renderNotice(notice: AdminNotice) {
    const confirmed = confirmedId === notice.id;
    return (
      <article className="notice-review-row" key={notice.id}>
        <div className="notice-review-row-heading">
          <h2>
            {notice.title} · {STATUS_LABEL[notice.status]}
          </h2>
        </div>
        <p className="notice-review-meta">{notice.classLabel ?? targetLabel(notice.target)}</p>
        <p className="notice-review-meta">{noticeReference(notice)}</p>
        <p className="notice-review-body">{notice.body}</p>
        <label className="notice-review-confirm">
          <input type="checkbox" checked={confirmed} disabled={busy}
            onChange={event => setConfirmedId(event.currentTarget.checked ? notice.id : null)} />
          我已核对这条通知的内容和接收范围
        </label>
        {notice.status === "SUBMITTED" ? (
          <div className="notice-review-actions">
            <button data-action-kind="confirm"
              className="notice-review-primary"
              disabled={busy || !confirmed}
              onClick={() =>
                void perform(() => client.review(notice.id, notice.version, "APPROVE"))
              }
              type="button"
            >
              审核通过
            </button>
            <button
              className="notice-review-secondary"
              disabled={busy || !confirmed}
              onClick={() =>
                void perform(() => client.review(notice.id, notice.version, "RETURN"))
              }
              type="button"
            >
              退回修改
            </button>
          </div>
        ) : null}
        {notice.status === "APPROVED" && snapshot.canPublish ? (
          <div className="notice-review-actions">
            <button
              className="notice-review-primary"
              disabled={busy || !confirmed}
              onClick={() => void perform(() => client.publish(notice.id, notice.version))}
              type="button"
            >
              发布给家长
            </button>
          </div>
        ) : null}
        {notice.status === "PUBLISHED" && snapshot.canRevoke ? (
          <div className="notice-review-actions">
            <button data-action-kind="danger"
              className="notice-review-secondary"
              disabled={busy || !confirmed}
              onClick={() => void perform(() => client.revoke(notice.id, notice.version))}
              type="button"
            >
              撤回发布
            </button>
          </div>
        ) : null}
      </article>
    );
  }

  return (
    <section
      aria-busy={busy}
      aria-labelledby="notice-review-title"
      className="notice-review"
      data-notice-review-state={snapshot.status}
    >
      <header className="notice-review-header" data-page-hero>
        <p className="notice-review-eyebrow">机构管理 · 通知协作</p>
        <h1 id="notice-review-title">通知审核与发布</h1>
        {snapshot.displayName && <p>审核账号：{snapshot.displayName}</p>}
        <p>校区负责人独立审核。审核通过后需另行发布，指定范围内的家长才可查看并确认。</p>
        {ready && snapshot.canPublish && !snapshot.canRevoke && (
          <p className="notice-review-message">当前账号可发布，不能撤回。若误发，请立即告知有撤回权限的校区负责人，说明班级、标题、发布时间和通知编号。由负责人在此页核对后撤回，再按需发布更正通知。</p>
        )}
      </header>
<div className="workspace-card workspace-panel-body">

      <div className="notice-review-toolbar">
        <span>{ready ? snapshot.notices.length : 0} 条待处理通知</span>
        {ready || snapshot.status === "ERROR" || snapshot.status === "FORBIDDEN" ? (
          <button
            className="notice-review-secondary"
            disabled={busy}
            onClick={() =>
              void perform(
                () => (client.snapshot.status === "READY" ? client.refresh() : client.connect()),
                true,
              )
            }
            type="button"
          >
            {busy ? "正在刷新…" : ready ? "刷新通知" : "重新连接"}
          </button>
        ) : null}
      </div>

      <p aria-live="polite" className="notice-review-message" role="status">
        {snapshot.message}
      </p>

      {snapshot.status === "UNAUTHENTICATED" ? (
        <p className="notice-review-empty">
          <Link className="workspace-button" href="/admin/login?next=%2Fadmin%2Fnotice-review">前往管理端登录</Link>
        </p>
      ) : null}

      {snapshot.status === "FORBIDDEN" ? (
        <p className="notice-review-empty">当前账号无权查看通知，通知内容已隐藏。</p>
      ) : null}

      <section aria-labelledby="notice-review-queue-title" className="notice-review-section">
        <div className="notice-review-section-heading">
          <h2 id="notice-review-queue-title">待处理通知</h2>
          <span>{ready ? snapshot.notices.length : 0}</span>
        </div>
        {ready && snapshot.notices.length > 0 ? (
          <div className="notice-review-list">{snapshot.notices.map(renderNotice)}</div>
        ) : (
          <p className="notice-review-empty">
            {snapshot.status === "CHECKING"
              ? "正在读取当前授权范围的通知…"
              : snapshot.status === "ERROR"
                ? "当前通知列表不可用，请刷新后重试。"
                : "当前授权范围暂无待处理通知。"}
          </p>
        )}
      </section>

      <p className="notice-review-footnote">
        通知记录在本系统中查看，不通过外部短信或消息服务发送。
      </p>
    </div></section>
  );
}
