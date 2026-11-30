"use client";
import { useEffect, useState, type FormEvent } from "react";
import type {
  PickupExceptionCategoryValue,
  PickupExceptionProjection,
} from "@student-care/contracts";
import {
  INCIDENT_CATEGORIES,
  INCIDENT_STATUSES,
  INCIDENT_OUTCOMES,
  readPickupExceptions,
  reportPickupException,
} from "./pickup-exception-client";
import styles from "./staff-pickup.module.css";

export function PickupExceptionReport() {
  const [data, setData] = useState<PickupExceptionProjection | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("正在读取接送异常…");
  const [studentId, setStudent] = useState(""),
    [category, setCategory] = useState<PickupExceptionCategoryValue | "">(""),
    [confirmed, setConfirmed] = useState(false);
  const today = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
  const [date, setDate] = useState(today);
  useEffect(() => {
    const abort = new AbortController();
    void readPickupExceptions(false, abort.signal)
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
    setConfirmed(false);
    try {
      setData(await readPickupExceptions());
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "暂时无法读取。");
    } finally {
      setBusy(false);
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !data?.canReport || !studentId || !category || !confirmed) return;
    setBusy(true);
    try {
      await reportPickupException({ studentId, date, category });
      setData(await readPickupExceptions());
      setConfirmed(false);
      setCategory("");
      setMessage("异常已登记，机构管理员可跟进处理。尚未办理离校。");
    } catch (error) {
      setData(null);
      setMessage(error instanceof Error ? error.message : "登记未完成，请刷新确认。");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      aria-labelledby="pickup-incident-heading"
      className={styles.incidents}
      data-pickup-incidents
    >
      <h2 id="pickup-incident-heading">接送异常登记</h2>
      <p>现场信息不一致时，请先联系负责人。登记或结案不会自动确认离校。</p>
      <button
        className={styles.secondaryButton}
        type="button"
        disabled={busy}
        onClick={() => void refresh()}
      >
        刷新异常记录
      </button>
      <p role="status" aria-live="polite">
        {message}
      </p>
      {data ? (
        <>
          <form onSubmit={(event) => void submit(event)}>
            <fieldset
              className={styles.incidentFields}
              disabled={busy || !data.canReport || !data.candidates.length}
            >
              <legend>登记负责班级的异常</legend>
              <label>
                <span id="pickup-incident-student-label">学生</span>
                <select
                  aria-labelledby="pickup-incident-student-label"
                  value={studentId}
                  onChange={(event) => {
                    setStudent(event.target.value);
                    setConfirmed(false);
                  }}
                  required
                >
                  <option value="">请选择学生</option>
                  {data.candidates.map((child) => (
                    <option key={child.id} value={child.id}>
                      {child.label} · {child.classRef}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                发生日期
                <input
                  type="date"
                  value={date}
                  max={today}
                  required
                  onChange={(event) => {
                    setDate(event.target.value);
                    setConfirmed(false);
                  }}
                />
              </label>
              <label>
                <span id="pickup-incident-category-label">异常类别</span>
                <select
                  aria-labelledby="pickup-incident-category-label"
                  value={category}
                  required
                  onChange={(event) => {
                    setCategory(event.target.value as PickupExceptionCategoryValue);
                    setConfirmed(false);
                  }}
                >
                  <option value="">请选择类别</option>
                  {Object.entries(INCIDENT_CATEGORIES).map(([key, text]) => (
                    <option key={key} value={key}>
                      {text}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(event) => setConfirmed(event.target.checked)}
                />
                我已核对学生和现场异常，不在此处填写接送凭证。
              </label>
              <button
                className={styles.primaryButton}
                type="submit"
                disabled={busy || !confirmed || !studentId || !category}
              >
                登记异常
              </button>
            </fieldset>
          </form>
          {!data.candidates.length ? <p>当前负责班级没有可登记的学生。</p> : null}
          {data.records.map((item) => (
            <article className={styles.incidentRow} key={item.id} data-pickup-incident={item.id}>
              <h3>
                {item.studentLabel} · {INCIDENT_STATUSES[item.status]}
              </h3>
              <p>
                {item.date} · {INCIDENT_CATEGORIES[item.category]} · {item.classRef}
              </p>
              {item.outcome ? <p>处理方式：{INCIDENT_OUTCOMES[item.outcome]}</p> : null}
            </article>
          ))}
          {!data.records.length ? <p>当前负责班级暂无接送异常。</p> : null}
        </>
      ) : null}
    </section>
  );
}
