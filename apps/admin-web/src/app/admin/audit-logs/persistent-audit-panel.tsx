"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  OPERATION_AUDIT_SOURCES,
  OPERATION_AUDIT_ACTIONS,
  parseOperationAuditFilter,
  parseOperationAuditPage,
  type OperationAuditPage,
  type OperationAuditFilter,
} from "../../../../../../packages/contracts/src/operation-audit";
import { statisticsToday } from "../../../../../../packages/contracts/src/campus-statistics";
import styles from "./audit-logs-panel.module.css";
export function PersistentAuditPanel() {
  const today = statisticsToday(),
    [from, setFrom] = useState(today),
    [to, setTo] = useState(today),
    [source, setSource] = useState(""),
    [data, setData] = useState<OperationAuditPage | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("正在读取审计记录…");
  const active = useRef(false),
    flight = useRef(false),
    applied = useRef<OperationAuditFilter>({ from: today, to: today });
  async function load(filter: OperationAuditFilter) {
    if (flight.current) return;
    flight.current = true;
    setBusy(true);
    setData(null);
    setMessage("正在读取…");
    let failureMessage = "审计记录暂时无法读取，请检查网络后重试。";
    try {
      const response = await fetch(
        "/api/admin/operation-audit?" + new URLSearchParams({ ...filter }),
        { cache: "no-store" },
      );
      if (!response.ok) {
        failureMessage =
          response.status === 401
            ? "登录已过期，请重新登录。"
            : response.status === 403
              ? "当前账号无权查看所选校区的审计记录。"
              : response.status === 400
                ? "查询条件无效，请核对校区和日期后重试。"
                : "审计记录暂时无法读取，请稍后重试。";
        throw new Error();
      }
      failureMessage = "审计响应未能读取，请刷新后重试。";
      const payload: unknown = await response.json(),
        value = parseOperationAuditPage(
          typeof payload === "object" && payload !== null && "data" in payload
            ? payload.data
            : undefined,
        );
      if (
        !value ||
        value.filters.from !== filter.from ||
        value.filters.to !== filter.to ||
        value.filters.source !== filter.source
      ) {
        failureMessage = "查询响应不正确，请刷新核对。";
        throw new Error();
      }
      if (active.current) {
        applied.current = {
          from: filter.from,
          to: filter.to,
          ...(filter.source ? { source: filter.source } : {}),
        };
        setData(value);
        setMessage(value.records.length ? "" : "当前校区和筛选条件下暂无操作记录。");
      }
    } catch {
      if (active.current) setMessage(failureMessage);
    } finally {
      flight.current = false;
      if (active.current) setBusy(false);
    }
  }
  useEffect(() => {
    active.current = true;
    void load(applied.current);
    return () => {
      active.current = false;
    };
  }, []);
  function search(e: FormEvent) {
    e.preventDefault();
    const f = parseOperationAuditFilter({ from, to, ...(source ? { source } : {}) });
    if (!f) {
      setData(null);
      setMessage("请选择有效日期，含首尾最多31天。");
      return;
    }
    void load(f);
  }
  return (
    <main className={styles.panel} data-operation-audit>
      <header data-page-hero>
        <h1>审计日志</h1>
        <p>核对当前校区的操作时间、操作者及记录版本。</p>
      </header>
      <form className={styles.filters} onSubmit={search}>
        <label className={styles.control}>
          开始日期
          <input
            type="date"
            required
            value={from}
            disabled={busy}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label className={styles.control}>
          结束日期
          <input
            type="date"
            required
            value={to}
            disabled={busy}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
        <label className={styles.control}>
          业务
          <select value={source} disabled={busy} onChange={(e) => setSource(e.target.value)}>
            <option value="">全部业务</option>
            {Object.entries(OPERATION_AUDIT_SOURCES).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={styles.clearButton} disabled={busy}>
          应用筛选
        </button>
      </form>
      <div className={styles.summary}>
        <span>按北京时间查询，每页最多50条。</span>
        <button
          className={styles.clearButton}
          type="button"
          disabled={busy}
          onClick={() => void load(applied.current)}
        >
          刷新记录
        </button>
      </div>
      <p role="status" aria-live="polite">
        {message}
      </p>
      {data ? (
        <section aria-label="操作记录">
          <h2>
            {data.filters.from} 至 {data.filters.to}
          </h2>
          {data.records.map((r) => (
            <article key={r.id} className={styles.summary} data-audit-record={r.id}>
              <div>
                <strong>
                  {OPERATION_AUDIT_SOURCES[r.source]} · {OPERATION_AUDIT_ACTIONS[r.action]}
                </strong>
                <p>
                  {r.actorLabel} · 版本 {r.version}
                </p>
                <p>
                  记录 {r.objectRef} · 操作者 {r.actorRef}
                </p>
              </div>
              <time dateTime={r.occurredAt}>
                {new Date(r.occurredAt).toLocaleString("zh-CN", {
                  timeZone: "Asia/Shanghai",
                  hour12: false,
                })}
              </time>
            </article>
          ))}
          {data.nextCursor ? (
            <button
              className={styles.clearButton}
              type="button"
              disabled={busy}
              onClick={() => void load({ ...applied.current, cursor: data.nextCursor! })}
            >
              下一页
            </button>
          ) : data.records.length ? (
            <p>已到最后一页。</p>
          ) : null}
        </section>
      ) : null}
      <p>
        此处展示已接入业务，以及事件发生时校区归属明确的账号与会话安全记录。旧事件未记录校区时不会倒推或归入任一校区；健康与通知快照不作为操作审计记录。
      </p>
    </main>
  );
}
