"use client";
import { useEffect, useRef, useState } from "react";
import {
  parseLearningSession,
  type LearningSessionView,
} from "../../../../../../../packages/contracts/src/learning-session";
import {
  WebsiteFeedbackError,
  websiteFeedbackMessage,
} from "../../../../../../../packages/brand-assets/website-feedback";
import { ParentLearningInviteClient } from "../../../../local-synthetic/parent-learning-invite-client";
import styles from "../learning/learning-panel.module.css";
const states = {
  ACTIVE: "进行中",
  COMPLETED: "已完成",
  CLOSED: "已结束",
  EXPIRED: "时间已到",
  HANDED_OFF: "需老师协助",
};
export function PracticePanel() {
  const [studentId, setStudentId] = useState(""),
    [rows, setRows] = useState<LearningSessionView[]>([]),
    [selected, setSelected] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [ready, setReady] = useState(false),
    [message, setMessage] = useState("正在确认练习权限…"),
    [duration, setDuration] = useState<5 | 10 | 15>(5),
    [limit, setLimit] = useState<5 | 10 | 15>(5),
    [hintLimit, setHintLimit] = useState(0),
    [enabled, setEnabled] = useState(false);
  const mounted = useRef(false),
    locked = useRef(false),
    generation = useRef(0);
  const current =
    rows.find((r) => r.id === selected) ??
    rows.find((r) => r.status === "ACTIVE") ??
    rows[0] ??
    null;
  async function api(path: string, input?: unknown) {
    const response = await fetch("/api-local/parent/" + path, {
      method: input === undefined ? "GET" : "POST",
      headers: input === undefined ? {} : { "content-type": "application/json" },
      ...(input === undefined ? {} : { body: JSON.stringify(input) }),
      cache: "no-store",
      redirect: "error",
    });
    if (!response.ok)
      throw new WebsiteFeedbackError(
        response.status === 401
          ? "登录已失效，请重新登录。"
          : response.status === 403
            ? "学习暂不可用，请确认监护关系、学习授权和监督设置。"
            : response.status === 409
              ? "练习状态已变化，请刷新后继续。"
              : "练习暂不可用，请稍后刷新重试。",
      );
    return ((await response.json()) as { data: unknown }).data;
  }
  async function load(id: string) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    const run = ++generation.current;
    const client = new ParentLearningInviteClient({ baseUrl: window.location.origin });
    try {
      await client.connect();
      const snap = client.snapshot,
        control = snap.parentControls?.find((v) => v.studentId === id);
      if (snap.status !== "READY" || !control)
        throw new WebsiteFeedbackError("请先确认孩子的监护关系和学习查看权限。");
      if (!control.enabled) {
        if (mounted.current && run === generation.current) {
          setRows([]);
          setEnabled(false);
          setReady(true);
          setMessage("陪伴学习已关闭，可在学习摘要中调整监督设置。");
        }
        return;
      }
      const data = await api("students/" + id + "/learning-sessions");
      if (!Array.isArray(data) || data.length > 20) throw Error();
      const parsed = data.map((v) => parseLearningSession(v, id));
      if (parsed.some((v) => !v)) throw Error();
      if (mounted.current && run === generation.current) {
        setRows(parsed as LearningSessionView[]);
        setLimit(control.maxDurationMinutes);
        setDuration((v) => Math.min(v, control.maxDurationMinutes) as 5 | 10 | 15);
        setHintLimit(control.maxHintLevel);
        setEnabled(true);
        setReady(true);
        setMessage("练习记录已更新。请由家长陪伴使用。");
      }
    } catch (e) {
      if (mounted.current && run === generation.current) {
        setRows([]);
        setEnabled(false);
        setReady(false);
        setMessage(websiteFeedbackMessage(e));
      }
    } finally {
      client.disconnect();
      locked.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  useEffect(() => {
    mounted.current = true;
    const id = new URLSearchParams(window.location.search).get("student") ?? "";
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(id)) {
      setStudentId(id);
      void load(id);
    } else setMessage("请从学习摘要中选择已绑定的孩子进入练习。");
    return () => {
      mounted.current = false;
      generation.current++;
    };
  }, []);
  async function act(
    action: "start" | "answer" | "hint" | "close",
    extra: Record<string, unknown> = {},
  ) {
    if (locked.current || (!current && action !== "start")) return;
    locked.current = true;
    setBusy(true);
    const run = ++generation.current;
    try {
      const data = await api(
        action === "start"
          ? "students/" + studentId + "/learning-sessions"
          : "learning-sessions/" + current!.id + "/" + action,
        action === "start"
          ? {
              questionId: "math-grade-3-addition-01",
              consentVersion: "LEARNING_DEMO_V2",
              durationMinutes: duration,
            }
          : { ...extra, expectedVersion: current!.version },
      );
      const parsed = parseLearningSession(data, studentId);
      if (!parsed) throw Error();
      if (mounted.current && run === generation.current) {
        setRows((prior) => [parsed, ...prior.filter((v) => v.id !== parsed.id)]);
        setSelected(parsed.id);
        setMessage(
          action === "answer"
            ? parsed.mainCorrect
              ? "已记录作答。继续完成下方巩固练习。"
              : "已记录作答，请再想一想，也可以按顺序查看提示。"
            : action === "hint"
              ? "提示已更新，请自己再试一次。"
              : action === "close"
                ? "本次练习已结束。"
                : "练习已开始，请先独立尝试。",
        );
      }
    } catch (e) {
      if (mounted.current && run === generation.current) {
        setRows([]);
        setEnabled(false);
        setReady(false);
        setMessage(websiteFeedbackMessage(e));
      }
    } finally {
      locked.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  const active = !!current && current.status === "ACTIVE";
  const attemptLimit = current?.mainAttemptLimit ?? 8;
  const nextHint = (current?.highestHintLevel ?? -1) + 1;
  return (
    <section className={styles.panel} aria-label="陪伴练习">
      <div className={styles.toolbar}>
        <p role="status" aria-live="polite">
          {message}
        </p>
        <button
          className={styles.secondaryButton}
          disabled={busy || !studentId}
          onClick={() => void load(studentId)}
        >
          刷新练习
        </button>
      </div>
      {!ready && (
        <div className={styles.emptyState}>
          <a className={styles.primaryButton} href="/web/login">
            账号登录
          </a>
          <a className={styles.secondaryButton} href="/web/parent/binding">
            查看关系与授权
          </a>
        </div>
      )}
      <a className={styles.secondaryButton} href="/web/parent/learning">
        学习摘要与监督设置
      </a>
      {ready && enabled && !rows.some((r) => r.status === "ACTIVE") && (
        <div className={styles.controls}>
          <label htmlFor="practice-duration">本次练习时长</label>
          <select
            id="practice-duration"
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value) as 5 | 10 | 15)}
          >
            {([5, 10, 15] as const)
              .filter((n) => n <= limit)
              .map((n) => (
                <option key={n} value={n}>
                  {n} 分钟
                </option>
              ))}
          </select>
          <button
            className={styles.primaryButton}
            disabled={busy}
            onClick={() => void act("start")}
          >
            开始练习
          </button>
        </div>
      )}
      {current && (
        <article className={styles.studentCard} aria-label="当前练习">
          <div className={styles.studentHeading}>
            <h2>
              {current.studentLabel} · {states[current.status]}
            </h2>
            <span>已尝试 {current.mainAttempts} 次</span>
          </div>
          <section className={styles.summary}>
            <h3>
              {current.question.subject} · {current.question.knowledgePoint}
            </h3>
            <p>{current.question.prompt}</p>
            {!current.mainCorrect && (
              <div className={styles.practiceChoices}>
                {current.question.choices.map((c) => (
                  <button
                    className={styles.secondaryButton}
                    key={c.id}
                    disabled={busy || !active || current.mainAttempts >= attemptLimit}
                    onClick={() => void act("answer", { itemId: "main", choice: c.id })}
                  >
                    {c.id} · {c.label}
                  </button>
                ))}
              </div>
            )}
            {current.mainCorrect && <p>主练习已完成，继续巩固。</p>}
            {current.visibleHint && (
              <div className={styles.notice}>
                <strong>第 {current.visibleHint.level} 层提示 · AI 辅助</strong>
                <p>{current.visibleHint.text}</p>
              </div>
            )}
            {active && !current.mainCorrect && nextHint <= hintLimit && nextHint <= 3 && (
              <button
                className={styles.secondaryButton}
                disabled={
                  busy ||
                  current.mainAttempts <= current.lastHintAtAttempt ||
                  current.mainAttempts < nextHint + 1 ||
                  current.mainAttempts >= attemptLimit
                }
                onClick={() => void act("hint", { level: nextHint })}
              >
                查看第 {nextHint} 层提示
              </button>
            )}
            {current.needsTeacherFollowUp && <p>建议联系老师继续指导。</p>}
          </section>
          {current.consolidation.map((item) => (
            <section
              className={styles.summary}
              key={item.id}
              aria-label={"巩固练习" + item.id.slice(-1)}
            >
              <h3>巩固练习 {item.id.slice(-1)}</h3>
              <p>{item.prompt}</p>
              {item.answered ? (
                <p>{item.correct ? "已完成本题。" : "已记录本题，可以请老师继续指导。"}</p>
              ) : (
                <div className={styles.practiceChoices}>
                  {item.choices.map((c) => (
                    <button
                      className={styles.secondaryButton}
                      key={c.id}
                      disabled={busy || !active}
                      onClick={() => void act("answer", { itemId: item.id, choice: c.id })}
                    >
                      {c.id} · {c.label}
                    </button>
                  ))}
                </div>
              )}
            </section>
          ))}
          {active && (
            <button
              className={styles.secondaryButton}
              disabled={busy}
              onClick={() => void act("close")}
            >
              结束本次练习
            </button>
          )}
        </article>
      )}
      {rows.length > 1 && (
        <section className={styles.summary} aria-label="练习历史">
          <h3>练习历史</h3>
          {rows.map((row) => (
            <button
              key={row.id}
              className={styles.secondaryButton}
              disabled={busy}
              onClick={() => setSelected(row.id)}
            >
              {new Date(row.startedAt).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false })} · {states[row.status]}
            </button>
          ))}
        </section>
      )}
    </section>
  );
}
