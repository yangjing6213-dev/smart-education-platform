"use client";

import { useEffect, useRef, useState } from "react";
import { STAFF_DAILY_REVIEW_FIELD_LABELS } from "../../../local-review/staff-daily";
import { DAILY_REPORT_OPTIONS as STAFF_DAILY_REVIEW_OPTIONS } from "../../../../../../packages/contracts/src/report-fields.ts";
import Link from "next/link";
import {
  StaffDailyReviewClient,
  type StaffDailyReviewAction,
  type StaffDailyReviewSnapshot,
} from "./staff-daily-review-client";
import styles from "./staff-daily-review.module.css";

type Field = keyof typeof STAFF_DAILY_REVIEW_OPTIONS;
const fields = Object.keys(STAFF_DAILY_REVIEW_OPTIONS) as Field[];
const statusLabels = {
  SUBMITTED: "待负责人审核",
  CONFIRMED: "已确认",
  RETURNED: "已退回修改",
} as const;
const initialSnapshot: StaffDailyReviewSnapshot = {
  status: "CONNECTING",
  session: null,
  rows: [],
  auditEvents: {},
  message: "正在连接审核队列…",
  error: null,
};

export function StaffDailyReviewPanel() {
  const clientRef = useRef<StaffDailyReviewClient | null>(null);
  const mounted = useRef(false);
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const busy = snapshot.status === "CONNECTING" || snapshot.status === "BUSY";

  useEffect(() => {
    mounted.current = true;
    const client = new StaffDailyReviewClient();
    clientRef.current = client;
    const connecting = client.connect();
    setSnapshot(client.snapshot);
    void connecting.finally(() => {
      if (mounted.current && clientRef.current === client) setSnapshot(client.snapshot);
    });
    return () => {
      mounted.current = false;
      client.disconnect();
      if (clientRef.current === client) clientRef.current = null;
    };
  }, []);

  function run(operation: (client: StaffDailyReviewClient) => Promise<void>): void {
    const client = clientRef.current;
    if (!client) return;
    const pending = operation(client);
    setSnapshot(client.snapshot);
    void pending.finally(() => {
      if (mounted.current && clientRef.current === client) setSnapshot(client.snapshot);
    });
  }

  return (
    <section
      className={styles.panel}
      data-staff-daily-review-panel
      data-staff-daily-review-state={snapshot.status}
      aria-labelledby="staff-daily-review-title"
    >
      <div className={styles.toolbar}>
        <div>
          <p className={styles.eyebrow}>负责人审核 · 授权校区和班级</p>
          <h2 id="staff-daily-review-title">待审核日报</h2>
          <p>只能审核其他老师提交的日报；审核确认后，老师可查看处理结果。</p>
        </div>
        {snapshot.status === "UNAUTHENTICATED" ? (
          <Link
            className={styles.secondaryButton}
            href="/admin/login?next=/admin/staff-daily-review"
            prefetch={false}
          >
            登录审核账号
          </Link>
        ) : snapshot.status === "FORBIDDEN" ? (
          <Link
            className={styles.secondaryButton}
            href="/admin/login?next=/admin/staff-daily-review"
            prefetch={false}
          >
            切换账号
          </Link>
        ) : snapshot.status === "ERROR" ? (
          <button
            className={styles.secondaryButton}
            type="button"
            onClick={() => run((client) => client.connect())}
            data-staff-daily-review-reconnect
          >
            重新连接
          </button>
        ) : (
          <button
            className={styles.secondaryButton}
            type="button"
            disabled={busy || snapshot.status !== "READY"}
            onClick={() => run((client) => client.refresh())}
            data-staff-daily-review-refresh
          >
            刷新队列
          </button>
        )}
      </div>
      <p
        className={snapshot.error ? styles.error : styles.message}
        role={snapshot.error ? "alert" : "status"}
      >
        {snapshot.error ?? snapshot.message}
      </p>
      {snapshot.session ? (
        <p className={styles.scope}>
          当前审核身份：{snapshot.session.label} · 仅本校区及已授权班级
        </p>
      ) : null}
      {snapshot.rows.length ? (
        <div className={styles.list}>
          {snapshot.rows.map((row, index) => (
            <article
              className={styles.card}
              key={`${row.date}-${index}`}
              data-staff-daily-review-row={index}
            >
              <div className={styles.cardHeading}>
                <div>
                  <p className={styles.author}>提交人：{row.authorLabel}</p>
                  <h3>工作日报 · {row.date}</h3>
                </div>
                <span className={styles.badge} data-staff-daily-review-status={row.status}>
                  {statusLabels[row.status]}
                </span>
              </div>
              <dl className={styles.details}>
                {fields.map((field) => {
                  const label =
                    STAFF_DAILY_REVIEW_OPTIONS[field].find(
                      ([code]) => code === row.values[field],
                    )?.[1] ?? "";
                  return (
                    <div key={field}>
                      <dt>{STAFF_DAILY_REVIEW_FIELD_LABELS[field]}</dt>
                      <dd>{label}</dd>
                    </div>
                  );
                })}
                {row.values.reportNote ? (
                  <div style={{ gridColumn: "1 / -1", minWidth: 0 }}>
                    <dt>补充说明</dt>
                    <dd style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                      {row.values.reportNote}
                    </dd>
                  </div>
                ) : null}
              </dl>
              <p className={styles.note}>
                来源分类：任务 {row.sourceCounts.TASK} · 考勤 {row.sourceCounts.ATTENDANCE} ·
                托管记录 {row.sourceCounts.CARE_RECORD} · 接送 {row.sourceCounts.PICKUP} · 异常{" "}
                {row.sourceCounts.PICKUP_EXCEPTION}
              </p>
              {row.learningSummary ? (
                <p className={styles.note}>
                  固定题学习摘要：2 人及以上完成练习；
                  {row.learningSummary.usedGuidance ? "使用过分步提示" : "未使用分步提示"}；
                  {row.learningSummary.needsTeacherFollowUp ? "有教师跟进提示" : "暂无教师跟进提示"}
                  。
                </p>
              ) : null}
              <div className={styles.actions}>
                {row.actions.map((code) => {
                  const action: StaffDailyReviewAction =
                    code === "confirm" ? "CONFIRM" : code === "return" ? "RETURN" : "WITHDRAW";
                  return (
                    <button data-action-kind={action === "CONFIRM" ? "primary" : action === "RETURN" ? "secondary" : "danger"}
                      className={
                        action === "CONFIRM" ? styles.primaryButton : styles.secondaryButton
                      }
                      type="button"
                      key={action}
                      disabled={busy}
                      data-staff-daily-review-action={action}
                      onClick={() => run((client) => client.review(row.id, row.version, action))}
                    >
                      {action === "CONFIRM"
                        ? "确认日报"
                        : action === "RETURN"
                          ? "退回修改"
                          : "撤回确认"}
                    </button>
                  );
                })}
              </div>
            </article>
          ))}
        </div>
      ) : snapshot.status === "READY" ? (
        <p className={styles.empty}>当前授权范围没有待审核日报。</p>
      ) : null}
      <p className={styles.footnote}>
        请核对工作内容和补充说明。日报仅供内部查看，避免填写个人隐私。
      </p>
    </section>
  );
}
