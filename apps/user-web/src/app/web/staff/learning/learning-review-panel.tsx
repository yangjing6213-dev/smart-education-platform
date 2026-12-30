"use client";
import { useEffect, useRef, useState } from "react";
import {
  parseLearningReview,
  type LearningReview,
  type LearningReviewStudent,
} from "../../../../../../../packages/contracts/src/learning-review";
import styles from "../../parent/binding/parent-binding-panel.module.css";
import dailyStyles from "../daily/staff-daily.module.css";
const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export function LearningReviewPanel() {
  const [date, setDate] = useState(today),
    [view, setView] = useState<LearningReview | null>(null),
    [message, setMessage] = useState("正在读取学习跟进…"),
    [busy, setBusy] = useState(false);
  const generation = useRef(0);
  async function load(selected: string) {
    const run = ++generation.current;
    setBusy(true);
    setView(null);
    try {
      const response = await fetch(
        "/api-local/staff/learning-review?date=" + encodeURIComponent(selected),
        { cache: "no-store" },
      );
      const raw = await response.json();
      const value = response.ok ? parseLearningReview(raw.data) : null;
      if (!value || value.date !== selected)
        throw Error(
          response.status === 401
            ? "请重新登录。"
            : response.status === 403
              ? "仅负责班级的老师可以查看。"
              : "学习跟进暂不可用，请稍后重试。",
        );
      if (run === generation.current) {
        setView(value);
        setMessage(
          value.assigned
            ? "只汇总已结束的固定练习；家长只会看到老师确认发布的摘要。"
            : "尚未分配负责班级，请联系机构管理员。",
        );
      }
    } catch (e) {
      if (run === generation.current)
        setMessage(
          e instanceof Error && !/fetch|JSON|network/iu.test(e.message)
            ? e.message
            : "网络暂不可用，请重试。",
        );
    } finally {
      if (run === generation.current) setBusy(false);
    }
  }
  useEffect(() => {
    void load(date);
    return () => {
      generation.current++;
    };
  }, [date]);
  async function publish(student: LearningReviewStudent, close = false) {
    if (busy || (close ? !student.contactRequestedAt : !student.canPublish)) return;
    const guardian = student.contactQueue ? "监护人 " + student.contactQueue.guardianOrder : "家长";
    if (close && !window.confirm("确认已处理" + student.studentLabel + "的" + guardian + "联系请求？")) return;
    const run = generation.current;
    setBusy(true);
    try {
      const response = await fetch("/api-local/staff/learning-review", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          studentId: student.studentId,
          date,
          sourceFingerprint: student.sourceFingerprint,
          confirmed: true,
          ...(close ? {action:"resolve-contact"} : {}),
        }),
      });
      if ([401,403,404].includes(response.status)) {
        if (run === generation.current) setView(null);
        throw Error(response.status === 401 ? "请重新登录。" : "当前无权查看，请重新核对负责班级。");
      }
      if (response.status === 409 && run === generation.current) {
        await load(date);
        if (generation.current === run + 1) setMessage("状态已变化，请核对最新结果再操作。");
        return;
      }
      const raw = await response.json(),
        value = response.ok ? parseLearningReview(raw.data) : null;
      if (!value)
        throw Error(
          response.status === 409
            ? "来源或状态已变化，请刷新后重新核对。"
            : "暂未保存，请刷新后重试。",
        );
      if (run === generation.current) {
        setView(value);
        setMessage(close ? "已记录本次联系。" : "摘要已由你复核并发布，已批准绑定的家长可刷新查看。");
      }
    } catch (e) {
      if (run === generation.current)
        setMessage(
          e instanceof Error && !/fetch|JSON|network/iu.test(e.message)
            ? e.message
            : "网络暂不可用，请刷新后重试。",
        );
    } finally {
      if (run === generation.current) setBusy(false);
    }
  }
  return (
    <section className={styles.panel} aria-label="老师学习跟进">
      <form
        className={styles.section}
        onSubmit={(e) => {
          e.preventDefault();
          void load(date);
        }}
      >
        <label className={dailyStyles.field}>
          统计日期（北京时间）
          <input
            aria-label="学习跟进日期"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            disabled={busy}
          />
        </label>
        <button className={styles.secondaryButton} disabled={busy}>
          刷新学习跟进
        </button>
      </form>
      <p role="status">{message}</p>
      {view?.students.length === 0 && view.assigned ? <p>负责班级暂无在读学生。</p> : null}
      {view?.students.map((s) => (
        <article
          className={styles.itemCard}
          key={s.studentId}
          data-learning-review-student={s.studentId}
        >
          <h2>
            {s.studentLabel} · {s.classRef}
          </h2>
          {s.contactRequestedAt ? (
            <p data-learning-contact-request>
              已收到家长联系请求 · {s.contactQueue && `共 ${s.contactQueue.pending} 条待办，先联系监护人 ${s.contactQueue.guardianOrder}（按当前绑定顺序） · `}{new Date(s.contactRequestedAt).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false })}
              <button type="button" className={styles.secondaryButton} disabled={busy} onClick={()=>void publish(s,true)}>标记已联系</button>
              。请通过机构约定方式联系，不会自动发送外部消息。
            </p>
          ) : (
            <p>暂无家长联系请求。</p>
          )}
          <p>
            已结束 {s.sessionCount} 次 · 完成 {s.completedSessions} 次 · 使用 {s.usedMinutes} 分钟 ·
            待老师关注 {s.attentionCount} 次
          </p>
          {s.knowledgePoints.map((p) => (
            <p key={p.label}>
              {p.label}：{p.completedSessions} / {p.sessionCount} 次完成
            </p>
          ))}
          {s.activeSessions ? (
            <p>另有 {s.activeSessions} 次练习进行中，结束后刷新再复核。</p>
          ) : null}
          {s.publishedAt ? (
            <p>已人工复核并发布 · {new Date(s.publishedAt).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false })}</p>
          ) : s.canPublish ? (
            <form
              className={styles.section}
              key={s.sourceFingerprint}
              onSubmit={(e) => {
                e.preventDefault();
                void publish(s);
              }}
            >
              <label className={styles.confirmation}>
                <input type="checkbox" required disabled={busy} />
                我已核对以上情况，同意将本日摘要提供给已批准绑定的家长
              </label>
              <button className={styles.primaryButton} disabled={busy}>
                确认复核并发布摘要
              </button>
            </form>
          ) : (
            <p>暂无可发布摘要，请确认学习授权有效且本日练习已结束。</p>
          )}
        </article>
      ))}
    </section>
  );
}
