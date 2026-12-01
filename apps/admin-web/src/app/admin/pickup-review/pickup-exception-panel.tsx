"use client";
import { useEffect, useState } from "react";
import type {
  PickupExceptionOutcomeValue,
  PickupExceptionProjection,
  PickupExceptionView,
} from "../../../../../../packages/contracts/src/pickup-exception.ts";
import {
  INCIDENT_CATEGORIES,
  INCIDENT_STATUSES,
  INCIDENT_OUTCOMES,
  readPickupExceptions,
  decidePickupException,
} from "../../../../../user-web/src/app/web/staff/pickup/pickup-exception-client";

export function PickupExceptionPanel() {
  const [data, setData] = useState<PickupExceptionProjection | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("正在读取当前校区异常…");
  const [outcomes, setOutcomes] = useState<Record<string, PickupExceptionOutcomeValue | "">>({}),
    [checks, setChecks] = useState<Record<string, boolean>>({});
  useEffect(() => {
    const abort = new AbortController();
    void readPickupExceptions(true, abort.signal)
      .then((value) => {
        if (!abort.signal.aborted) {
          setData(value);
          setMessage("");
        }
      })
      .catch((error) => {
        if (!abort.signal.aborted)
          setMessage(error instanceof Error ? error.message : "暂时无法读取。");
      });
    return () => abort.abort();
  }, []);
  async function refresh() {
    setBusy(true);
    setData(null);
    setChecks({});
    setOutcomes({});
    try {
      setData(await readPickupExceptions(true));
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "暂时无法读取。");
    } finally {
      setBusy(false);
    }
  }
  async function review(item: PickupExceptionView, action: "FOLLOW" | "RESOLVE") {
    const outcome = outcomes[item.id];
    if (busy || !data?.canReview || !outcome || !checks[item.id]) return;
    setBusy(true);
    try {
      await decidePickupException(item.id, { version: item.version, action, outcome });
      setData(await readPickupExceptions(true));
      setChecks({});
      setOutcomes({});
      setMessage("处理结果已保存。接送授权及离校记录保持不变。");
    } catch (error) {
      setData(null);
      setChecks({});
      setMessage(error instanceof Error ? error.message : "处理未完成，请刷新确认。");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="pickup-review"
      aria-labelledby="pickup-exception-heading"
      data-pickup-exception-panel
    >
      <header className="pickup-review-header" data-page-hero>
        <h1 id="pickup-exception-heading">接送异常处理</h1>
        <p>查看当前校区的异常，核对现场情况后人工跟进或结案。</p>
      </header>
<div className="workspace-card workspace-panel-body">
      <p>异常处理不会替代一次性凭证核验，也不会自动办理学生离校。</p>
      <button
        className="pickup-review-secondary"
        disabled={busy}
        type="button"
        onClick={() => void refresh()}
      >
        刷新异常记录
      </button>
      <p className="pickup-review-message" role="status" aria-live="polite">
        {message}
      </p>
      {data ? (
        <div className="pickup-review-list">
          {data.records.map((item) => (
            <article className="pickup-review-row" key={item.id} data-pickup-exception={item.id}>
              <div className="pickup-review-row-heading">
                <h2>{item.studentLabel}</h2>
                <span>{INCIDENT_STATUSES[item.status]}</span>
              </div>
              <p>
                {item.classRef} · {item.date} · {INCIDENT_CATEGORIES[item.category]}
              </p>
              {item.outcome ? <p>处理方式：{INCIDENT_OUTCOMES[item.outcome]}</p> : null}
              {item.status !== "RESOLVED" ? (
                <fieldset className="pickup-exception-fields" disabled={busy || !data.canReview}>
                  <legend>人工处理</legend>
                  <label>
                    <span id={"pickup-outcome-" + item.id}>处理方式</span>
                    <select
                      aria-labelledby={"pickup-outcome-" + item.id}
                      value={outcomes[item.id] ?? ""}
                      onChange={(event) => {
                        setOutcomes((old) => ({
                          ...old,
                          [item.id]: event.target.value as PickupExceptionOutcomeValue,
                        }));
                        setChecks((old) => ({ ...old, [item.id]: false }));
                      }}
                    >
                      <option value="">请选择已完成的处理方式</option>
                      {Object.entries(INCIDENT_OUTCOMES).map(([key, text]) => (
                        <option key={key} value={key}>
                          {text}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={checks[item.id] ?? false}
                      onChange={(event) =>
                        setChecks((old) => ({ ...old, [item.id]: event.target.checked }))
                      }
                    />
                    我已核对现场情况和处理方式。
                  </label>
                  <div className="pickup-review-actions">
                    {item.status === "OPEN" ? (
                      <button
                        className="pickup-review-secondary"
                        disabled={busy || !checks[item.id] || !outcomes[item.id]}
                        type="button"
                        onClick={() => void review(item, "FOLLOW")}
                      >
                        记录跟进
                      </button>
                    ) : null}
                    <button
                      className="pickup-review-primary"
                      disabled={busy || !checks[item.id] || !outcomes[item.id]}
                      type="button"
                      onClick={() => void review(item, "RESOLVE")}
                    >
                      确认结案
                    </button>
                  </div>
                </fieldset>
              ) : null}
            </article>
          ))}
          {!data.records.length ? (
            <p className="pickup-review-empty">当前校区暂无接送异常。</p>
          ) : null}
        </div>
      ) : null}
    </div></section>
  );
}
