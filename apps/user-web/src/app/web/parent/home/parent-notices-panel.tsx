"use client";

import { noticeSourceLabel } from "@student-care/contracts";
import { OperationMessages } from "../../operation-messages";
import { TongxinIcon } from "../../tongxin-icon";
import { useEffect, useRef, useState } from "react";
import {
  ParentNoticesInviteClient,
  type ParentNoticesInviteSnapshot,
} from "../../../../local-synthetic/parent-notices-invite-client";
import { ParentHomeAction } from "./parent-home-action";
import styles from "./parent-home.module.css";

const initialSnapshot: ParentNoticesInviteSnapshot = {
  status: "CONNECTING",
  notices: [],
  message: "正在连接通知服务…",
};

const receiptLabels = {
  UNREAD: "未阅读",
  READ: "已阅读，等待确认知悉",
  ACKNOWLEDGED: "已确认知悉",
} as const;

export function ParentNoticesPanel({ inInbox = false }: { readonly inInbox?: boolean }) {
  const sectionId = inInbox ? "inbox-parent-notices" : "parent-notices";
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  type Panel = { client: ParentNoticesInviteClient; busy: boolean; pending: boolean };
  const clientRef = useRef<Panel | null>(null);
  const perform = async (action: (client: ParentNoticesInviteClient) => Promise<void>, broadcast = true) => {
    const current = clientRef.current;
    if (!current || current.busy) return;
    current.busy = true;
    setSnapshot({ ...initialSnapshot, status: "BUSY", message: "正在更新通知…" });
    try {
      await action(current.client);
      if (clientRef.current !== current) return;
      setSnapshot(current.client.snapshot);
      if (broadcast && current.client.snapshot.status === "READY")
        window.dispatchEvent(new CustomEvent("parent-notices-changed", { detail: sectionId }));
    } catch {
      if (clientRef.current !== current) return;
      setSnapshot({ ...initialSnapshot, status: "ERROR", message: "通知服务暂不可用，请重新连接。" });
    } finally {
      current.busy = false;
      if (clientRef.current === current && current.pending) {
        current.pending = false;
        void perform(client => client.refresh(), false);
      }
    }
  };

  useEffect(() => {
    const client = new ParentNoticesInviteClient({ baseUrl: window.location.origin });
    const current: Panel = { client, busy: false, pending: false };
    clientRef.current = current;
    // Only signal invalidation. Each panel must verify the current family and campus itself.
    function reload(event: Event) {
      if (!(event instanceof CustomEvent) || event.detail === sectionId) return;
      if (current.busy) current.pending = true;
      else void perform(c => c.refresh(), false);
    }
    window.addEventListener("parent-notices-changed", reload);
    void perform(c => c.connect(), false);
    return () => {
      window.removeEventListener("parent-notices-changed", reload);
      client.disconnect();
      if (clientRef.current === current) clientRef.current = null;
    };
  }, [sectionId]);

  const busy = snapshot.status === "CONNECTING" || snapshot.status === "BUSY";
  const unavailable = snapshot.status === "ERROR" || snapshot.status === "DENIED";

  return (
    <section
      aria-labelledby={sectionId + "-title"}
      aria-busy={busy}
      className={styles.panel}
      data-parent-notices-state={snapshot.status}
      id={sectionId}
      tabIndex={-1}
    >
      <div className={styles.sectionHeading}>
        <h2 id={sectionId + "-title"}>
          <TongxinIcon name="bell" size={21} />
          学园消息
        </h2>

      </div>
      <OperationMessages role="parent" />
      <div className={styles.toolbar}>
        <p className={styles.status} role="status" aria-live="polite">
          {snapshot.message}
        </p>
        <ParentHomeAction
          data-parent-notices-refresh
          onClick={() =>
            void perform((client) =>
              client.snapshot.status === "READY" ? client.refresh() : client.connect(),
            )
          }
          pending={busy}
          variant="secondary"
        >
          {busy ? "正在更新…" : unavailable ? "重新连接" : "刷新通知"}
        </ParentHomeAction>
      </div>

      {unavailable ? (
        <div className={styles.stateCard} role="alert">
          <h3>{snapshot.status === "DENIED" ? "暂时无法查看通知" : "暂时无法连接通知服务"}</h3>
          <p>
            {snapshot.status === "DENIED"
              ? "当前关系或权限不允许查看，页面已清除之前显示的通知。"
              : "请稍后重新连接读取通知。"}
          </p>
        </div>
      ) : snapshot.status !== "READY" ? (
        <p className={styles.stateCard}>正在读取已发布的通知…</p>
      ) : snapshot.notices.length === 0 ? (
        <p className={styles.stateCard}>当前没有已发布的通知。</p>
      ) : (
        <div className={styles.recordList}>
          {snapshot.notices.map((notice) => (
            <article
              className={styles.recordCard}
              data-parent-notice-row
              data-record-id={notice.id}
              data-receipt={notice.receiptStatus}
              key={notice.id}
            >
              <div className={styles.recordHeading}>
                <h3>{notice.title}</h3>
                <span className={styles.receipt}>{receiptLabels[notice.receiptStatus]}</span>
              </div>
              <p className={styles.recordMeta}>
                {noticeSourceLabel(notice)}
              </p>
              <p className={styles.body}>{notice.body}</p>
              {notice.receiptStatus === "UNREAD" ? (
                <ParentHomeAction
                  data-parent-notice-action="read"
                  disabled={busy}
                  icon="book"
                  onClick={() =>
                    void perform((client) => client.receipt(notice.id, notice.version, "read"))
                  }
                >
                  阅读通知
                </ParentHomeAction>
              ) : notice.receiptStatus === "READ" ? (
                <ParentHomeAction
                  data-parent-notice-action="ack"
                  disabled={busy}
                  icon="check"
                  onClick={() =>
                    void perform((client) => client.receipt(notice.id, notice.version, "ack"))
                  }
                >
                  确认知悉
                </ParentHomeAction>
              ) : (
                <p className={styles.acknowledged}>
                  <TongxinIcon name="check" size={17} />
                  已确认知悉这条通知。
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
