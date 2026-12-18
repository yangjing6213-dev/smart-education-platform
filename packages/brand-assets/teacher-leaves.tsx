"use client";

import type { TeacherLeave } from "../contracts/src/teacher-attendance";

const labels = { PENDING: "待审批", APPROVED: "已通过", RETURNED: "已退回" } as const;
const endpoint = (manager: boolean) =>
  (manager ? "/api/admin" : "/api-local/staff") + "/teacher-attendance/leaves";
const period = (item: TeacherLeave) =>
  item.start_at.replace("T", " ") + " 至 " + item.end_at.replace("T", " ");

// Use each Next application’s React runtime; the shared assets package does not ship React.
interface Hooks {
  useEffect(effect: React.EffectCallback, dependencies: React.DependencyList): void;
  useState<T>(initial: T): [T, React.Dispatch<React.SetStateAction<T>>];
  useRef<T>(initial: T): React.RefObject<T>;
}
export function teacherLeaveComponents({ useEffect, useRef, useState }: Hooks) {
  function useLeaves(manager: boolean, revision: number) {
    const [leaves, setLeaves] = useState<TeacherLeave[] | undefined>(undefined);
    const [failure, setFailure] = useState("");
    useEffect(() => {
      let current: AbortController | undefined;
      async function load() {
        if (current || document.hidden) return;
        const controller = new AbortController();
        current = controller;
        try {
          const res = await fetch(endpoint(manager), {
            cache: "no-store", redirect: "error",
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
          });
          if (!res.ok) throw new Error();
          const payload = await res.json();
          if (!Array.isArray(payload?.data?.leaves)) throw new Error();
          if (controller.signal.aborted) return;
          setLeaves(payload.data.leaves);
          setFailure("");
        } catch {
          if (controller.signal.aborted) return;
          setLeaves(undefined);
          setFailure("暂时无法读取老师请假记录，将自动重试。");
        } finally {
          current = undefined;
        }
      }
      void load();
      const timer = window.setInterval(load, 30000);
      document.addEventListener("visibilitychange", load);
      return () => {
        current?.abort();
        clearInterval(timer);
        document.removeEventListener("visibilitychange", load);
      };
    }, [manager, revision]);
    return { leaves, failure };
  }

  function TeacherLeaveMessages({ manager = false }: { manager?: boolean }) {
    const { leaves, failure } = useLeaves(manager, 0);
    if (failure) return <p role="status">{failure}</p>;
    const items = leaves?.filter(item => manager ? item.can_review : item.status !== "PENDING");
    if (!items?.length) return null;
    return (
      <ul className="website-inbox-list" aria-label={manager ? "老师请假待办" : "请假审批结果"}>
        {items.slice(0, 10).map(item => (
          <li key={item.id}>
            <strong>{manager ? item.teacher_name + " · 请假待审批" : "请假" + labels[item.status]}</strong>
            <p>{period(item)}</p>
            {!manager && <p>审批意见：{item.review_reason}</p>}
          </li>
        ))}
        <li><a href={(manager ? "/admin/teacher-attendance" : "/web/staff/attendance") + "?tab=leave"}>
          {manager ? "查看全部请假审批" : "查看全部请假记录"}
        </a></li>
      </ul>
    );
  }

  function TeacherLeaves({ manager = false, reload = 0 }: { manager?: boolean; reload?: number }) {
    const [revision, setRevision] = useState(0);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);
    const lock = useRef(false);
    const { leaves, failure } = useLeaves(manager, revision + reload);
    async function submit(event: React.FormEvent<HTMLFormElement>, item?: TeacherLeave) {
      event.preventDefault();
      if (lock.current) return;
      const form = event.currentTarget;
      const data = new FormData(form);
      const reason = String(data.get("reason") ?? "").trim();
      const start = String(data.get("start_at") ?? "");
      const end = String(data.get("end_at") ?? "");
      const button = (event.nativeEvent as SubmitEvent).submitter;
      const decision = button instanceof HTMLButtonElement ? button.value : "";
      setMessage("");
      if (!reason) return setError(item ? "请填写审批意见。" : "请填写请假事由。");
      if (!item && (!start || !end || end <= start)) return setError("结束时间应晚于开始时间。");
      if (item && decision !== "APPROVED" && decision !== "RETURNED") return setError("请选择审批结果。");
      lock.current = true;
      setSaving(true);
      setError("");
      try {
        const response = await fetch(endpoint(manager) + (item ? "/" + item.id + "/review" : ""), {
          method: "POST", headers: { "content-type": "application/json" }, redirect: "error",
          body: JSON.stringify(item ? { decision, reason } : { start_at: start, end_at: end, reason }),
          signal: AbortSignal.timeout(15000),
        });
        const result = await response.json();
        if (!response.ok || result?.data?.saved !== true) {
          setError(result?.error?.message || "提交未完成，请核对最新记录。");
          return;
        }
        form.reset();
        setMessage(item ? "审批结果已反馈给申请老师。" : "请假申请已提交给机构管理员。");
      } catch {
        setError("未收到提交结果，请先核对请假记录。");
      } finally {
        setRevision(n => n + 1);
        lock.current = false;
        setSaving(false);
      }
    }
    return (
      <>
        {!manager && (
          <section className="workspace-card">
            <h2>申请请假</h2>
            <p>按北京时间填写实际起止时间。审批通过后，假期内应打的班次免打，已有打卡记录保留。</p>
            <form className="workspace-edit-form" onSubmit={submit}>
              <div className="workspace-actions">
                <label>开始时间<input type="datetime-local" name="start_at" required disabled={saving} /></label>
                <label>结束时间<input type="datetime-local" name="end_at" required disabled={saving} /></label>
              </div>
              <label>请假事由
                <textarea name="reason" required maxLength={300} rows={2} disabled={saving} />
              </label>
              <div className="workspace-actions">
                <button className="workspace-primary" type="submit" disabled={saving || !leaves}>提交请假申请</button>
              </div>
            </form>
          </section>
        )}
        <section className="workspace-card" aria-label="请假记录">
          <h2>{manager ? "老师请假审批" : "我的请假记录"}</h2>
          {message && <p role="status">{message}</p>}
          {error && <p role="alert">{error}</p>}
          {failure ? <p role="alert">{failure}</p> : !leaves ? <p>正在读取请假记录…</p> :
            !leaves.length && <p>暂无请假记录。</p>}
          {leaves?.map(item => (
            <article key={item.id}>
              <h3>{manager && item.teacher_name + " · "}{period(item)} · {labels[item.status]}</h3>
              <p>请假事由：{item.reason}</p>
              {item.review_reason && <p>审批意见：{item.review_reason}</p>}
              {manager && item.can_review && (
                <form onSubmit={event => submit(event, item)}>
                  <label>请假审批意见
                    <textarea name="reason" required maxLength={300} rows={2} disabled={saving} />
                  </label>
                  <div className="workspace-actions">
                    <button type="submit" value="RETURNED" disabled={saving}>退回请假</button>
                    <button type="submit" value="APPROVED" className="workspace-primary" disabled={saving}>同意请假</button>
                  </div>
                </form>
              )}
            </article>
          ))}
        </section>
      </>
    );
  }
  return { TeacherLeaveMessages, TeacherLeaves };
}
