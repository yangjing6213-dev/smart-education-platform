"use client";

import { useEffect, useRef, useState } from "react";
import {
  LeaveClient,
  type LeaveInput,
  type LeaveRole,
  type LeaveSnapshot,
} from "../../../../local-synthetic/leave-client";
import sharedStyles from "../binding/parent-binding-panel.module.css";
import styles from "../home/parent-home.module.css";
import leaveStyles from "./leave-panel.module.css";

const initialSnapshot: LeaveSnapshot = {
  status: "IDLE",
  role: null,
  displayName: "",
  bindings: [],
  requests: [],
  message: "请登录账号。",
};
const initialInput: LeaveInput = {
  bindingId: "",
  startDate: "",
  endDate: "",
  reason: "FAMILY_ARRANGEMENT",
};
const reasonLabels = {
  FAMILY_ARRANGEMENT: "家庭安排",
  TEMPORARY_MATTER: "临时事务",
} as const;
const statusLabels = {
  SUBMITTED: "待审核",
  CONFIRMED: "已确认请假",
  RETURNED: "已退回，待修改",
  WITHDRAWN: "已撤回",
} as const;

export function LeavePanel({ role }: { readonly role: LeaveRole }) {
  const clientRef = useRef<{ client: LeaveClient; busy: boolean } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [history, setHistory] = useState(false);
  const requests = snapshot.requests.filter(row => role === "parent" ? history || row.status !== "WITHDRAWN"
    : history ? row.status === "CONFIRMED" : row.status !== "CONFIRMED");
  const [input, setInput] = useState(initialInput);
  const timed = input.startTime !== undefined;
  const invalidTime = !!(timed && input.startTime && input.endTime && input.startTime >= input.endTime);
  const [editingId, setEditingId] = useState<string | null>(null);

  useEffect(() => {
    setHistory(false);
    const client = new LeaveClient({ role, baseUrl: window.location.origin });
    const current = { client, busy: false };
    clientRef.current = current;
    const restore = client.restore();
    setSnapshot(client.snapshot);
    setEditingId(null);
    setInput(initialInput);
    void restore.then(() => {
      if (clientRef.current !== current) return;
      const next = client.snapshot;
      setSnapshot(next);
      if (next.bindings.length === 1)
        setInput({ ...initialInput, bindingId: next.bindings[0]!.id });
    });
    return () => {
      if (clientRef.current === current) clientRef.current = null;
      client.disconnect();
    };
  }, [role]);

  const perform = async (action: (client: LeaveClient) => Promise<true | void>) => {
    const current = clientRef.current;
    if (!current || current.busy) return;
    current.busy = true;
    try {
      const work = action(current.client);
      setSnapshot(current.client.snapshot);
      const submitted = await work;
      if (clientRef.current !== current) return;
      if (submitted) setInput(previous => ({ ...previous, reasonNote: "" }));
      const next = current.client.snapshot;
      setSnapshot(next);
      if (next.status === "ERROR" && next.role) return;
      const canKeepSelection = next.bindings.some(row => row.id === input.bindingId && row.selectable);
      const canKeepEdit = !editingId || next.requests.some(row =>
        row.id === editingId && row.bindingId === input.bindingId && row.status === "RETURNED",
      );
      if (!canKeepSelection || !canKeepEdit) {
        setEditingId(null);
        setInput(initialInput);
      }
    } catch {
      if (clientRef.current !== current) return;
      setEditingId(null);
      const next = current.client.snapshot;
      setSnapshot(
        next.status === "IDLE" || next.status === "CONNECTING"
          ? { ...initialSnapshot, status: "ERROR", message: "请假服务暂不可用，请稍后重试。" }
          : next,
      );
    } finally {
      if (clientRef.current === current) current.busy = false;
    }
  };
  const updateInput = <Field extends keyof LeaveInput>(field: Field, value: LeaveInput[Field]) =>
    setInput((current) => ({ ...current, [field]: value }));
  const busy = snapshot.status === "CONNECTING" || snapshot.status === "BUSY";
  const editing = snapshot.requests.find(
    (row) => row.id === editingId && row.status === "RETURNED",
  );
  const chosen = editing?.bindingId ?? input.bindingId;
  const selectedBinding = snapshot.bindings.find(row => row.id === chosen && row.selectable);
  const pending = snapshot.requests.filter((row) => row.status === "SUBMITTED").length;

  return (
    <section
      aria-labelledby={`leave-${role}-title`}
      aria-busy={busy}
      className={styles.panel}
      data-leave-role={role}
      data-leave-state={snapshot.status}
    >
      <div className={styles.sectionHeading}>
        <p className={styles.kicker}>
          {role === "parent" ? "与机构同步安排" : "负责班级 · 逐项核对"}
        </p>
        <h2 id={`leave-${role}-title`}>{role === "parent" ? "申请与处理结果" : "请假审核列表"}</h2>
        <p>
          {role === "parent"
            ? "提交后等待老师审核，处理结果需要单独确认知悉。"
            : "仅查看负责范围内的申请，确认或退回由老师逐项决定。"}
        </p>
      </div>
      <div className={styles.toolbar}>
        <p className={styles.status} role="status" aria-live="polite">
          {snapshot.role ? `${snapshot.displayName} · ${snapshot.message}` : snapshot.message}
        </p>
        {snapshot.role ? (
          <>
            <button
              className={`${sharedStyles.secondaryButton} ${styles.actionButton}`}
              data-leave-refresh
              disabled={busy}
              onClick={() => void perform((client) => client.refresh(role === "staff" && history))}
              type="button"
            >
              {busy ? "正在更新…" : role === "parent" ? "刷新请假记录" : "刷新审核列表"}
            </button>
            <button
              className={`${sharedStyles.secondaryButton} ${styles.actionButton}`}
              data-leave-logout
              disabled={busy}
              onClick={() => void perform((client) => client.logout())}
              type="button"
            >
              退出登录
            </button>
          </>
        ) : null}
      </div>

      {snapshot.status === "DENIED" ? (
        <div className={styles.stateCard} role="alert">
          <h3>当前账号未获此项操作权限</h3>
          <p>登录状态有效时无需重复登录。请联系机构管理员核对角色、校区和负责班级。</p>
        </div>
      ) : snapshot.status === "ERROR" ? (
        <div className={styles.stateCard} role="alert">
          <h3>暂时无法查看请假记录</h3>
          {!snapshot.role && (
            <button className={sharedStyles.secondaryButton} type="button"
              onClick={() => void perform((client) => client.restore())}>
              重新读取
            </button>
          )}
        </div>
      ) : snapshot.role === null ? (
        <div className={styles.stateCard}>
          <h3>{busy ? "正在核对账号" : "使用账号进入服务"}</h3>
          <p>登录后，系统会核对当前账号的权限，再显示可以查看的请假记录。</p>
          {!busy ? (
            <a
              className={`${sharedStyles.primaryButton} ${styles.actionButton}`}
              data-leave-login-link
              href={`/web/login?next=${encodeURIComponent(role === "parent" ? "/web/parent/leave" : "/web/staff/leave")}`}
            >
              前往账号登录
            </a>
          ) : null}
        </div>
      ) : snapshot.status !== "READY" ? (
        <p className={styles.stateCard}>正在读取当前可查看的请假记录…</p>
      ) : role === "parent" && snapshot.bindings.length === 0 ? (
        <div className={styles.stateCard}>
          <h3>尚无已审核的孩子关系</h3>
          <p>关系审核通过后，才能提交请假申请并查看相关结果。</p>
          <a className={sharedStyles.backLink} href="/web/parent/binding">
            查看关系绑定与授权
          </a>
        </div>
      ) : (
        <>
          {role === "parent" ? (
            <form
              className={styles.recordCard}
              data-leave-form
              ref={formRef}
              onSubmit={(event) => {
                event.preventDefault();
                if (!selectedBinding || invalidTime) return;
                const fields = {
                  startDate: input.startDate,
                  endDate: timed ? input.startDate : input.endDate,
                  ...(timed ? {startTime:input.startTime!, endTime:input.endTime!} : {}),
                  reason: input.reason,
                  reasonNote: input.reasonNote ?? "",
                };
                void perform((client) =>
                  editing
                    ? client.resubmit(editing.id, editing.version, fields)
                    : client.apply({ ...fields, bindingId: selectedBinding.id }),
                );
              }}
            >
              <div className={styles.recordHeading}>
                <h3>{editing ? "修改退回的申请" : "提交请假申请"}</h3>
              </div>
              <p className={styles.recordMeta}>
                可填写 2026 至 2029 年内的日期，最多连续 31 天。
                {editing ? "本次修改不能更换孩子。" : "提交后由负责老师审核。"}
              </p>
              {snapshot.bindings.some(row => !row.selectable) && (
                <p role="alert">部分孩子的称呼和班级无法区分，请联系校区核对后再申请。</p>
              )}
              <div className={leaveStyles.fields}>
                <label>
                  孩子
                  <select
                    disabled={!!editing}
                    name="bindingId"
                    onChange={(event) => setInput({
                      ...initialInput, bindingId: event.currentTarget.value,
                    })}
                    required
                    value={selectedBinding?.id ?? ""}
                  >
                    {!selectedBinding && <option value="">请选择孩子</option>}
                    {snapshot.bindings.map((binding) => (
                      <option key={binding.id} value={binding.id} disabled={!binding.selectable}>
                        {binding.studentLabel} · {binding.classLabel}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  请假原因
                  <select
                    name="reason"
                    onChange={(event) =>
                      updateInput("reason", event.currentTarget.value as LeaveInput["reason"])
                    }
                    required
                    value={input.reason}
                  >
                    <option value="FAMILY_ARRANGEMENT">家庭安排</option>
                    <option value="TEMPORARY_MATTER">临时事务</option>
                  </select>
                </label>
                <label>
                  请假时段
                  <select name="period" value={timed ? "timed" : "day"} onChange={event => {
                    const { bindingId, startDate, reason } = input;
                    setInput({ bindingId, startDate, endDate:startDate, reason, reasonNote: input.reasonNote ?? "",
                      ...(event.currentTarget.value === "timed" ? {startTime:"", endTime:""} : {}) });
                  }}>
                    <option value="day">整天或连续多天</option>
                    <option value="timed">半天或指定时段</option>
                  </select>
                </label>
                <label>
                  {timed ? "请假日期" : "开始日期"}
                  <input
                    name="startDate"
                    min="2026-01-01" max="2029-12-31"
                    onChange={(event) => updateInput("startDate", event.currentTarget.value)}
                    required
                    type="date"
                    value={input.startDate}
                  />
                </label>
                {timed ? <>
                  <label>开始时间（北京时间）
                    <input type="time" name="startTime" required value={input.startTime}
                      onChange={event => updateInput("startTime",event.currentTarget.value)} />
                  </label>
                  <label>结束时间（北京时间）
                    <input type="time" name="endTime" required value={input.endTime}
                      aria-invalid={invalidTime} onChange={event => updateInput("endTime",event.currentTarget.value)} />
                  </label>
                </> : <label>
                  结束日期
                  <input
                    name="endDate"
                    min={input.startDate || "2026-01-01"} max="2029-12-31"
                    onChange={(event) => updateInput("endDate", event.currentTarget.value)}
                    required
                    type="date"
                    value={input.endDate}
                  />
                </label>}
                <label className={leaveStyles.reasonField}>
                  请假事由（选填）
                  <textarea
                    aria-label="请假事由（选填）"
                    name="reasonNote"
                    rows={3}
                    maxLength={200}
                    disabled={busy}
                    value={input.reasonNote ?? ""}
                    onChange={(event) => updateInput("reasonNote", event.currentTarget.value)}
                    placeholder="请简要说明安排，请勿填写病历、证件号或联系方式"
                  />
                  <small>{input.reasonNote?.length ?? 0}/200</small>
                </label>
              </div>
              {timed && <p role={invalidTime ? "alert" : undefined} className={styles.recordMeta}>
                {invalidTime ? "结束时间须晚于开始时间。" : "请填写同一天内的实际起止时间，按北京时间计算。"}
              </p>}
              <div className={leaveStyles.actions}>
                <button
                  className={`${sharedStyles.primaryButton} ${styles.actionButton}`}
                  disabled={busy || !selectedBinding || invalidTime}
                  type="submit"
                >
                  {editing ? "修改并重新提交" : "提交请假申请"}
                </button>
                {editing ? (
                  <button
                    className={`${sharedStyles.secondaryButton} ${styles.actionButton}`}
                    data-leave-action="cancel-edit"
                    onClick={() => {
                      setEditingId(null);
                      setInput(initialInput);
                    }}
                    type="button"
                  >
                    取消编辑
                  </button>
                ) : null}
              </div>
            </form>
          ) : (
            <p className={styles.stateCard}>{history ? "已批准请假：" + requests.length + " 项。" : "待审核：" + pending + " 项。仅待审核申请可确认或退回修改。"}</p>
          )}

          <section
            aria-label={role === "parent" ? "我的请假记录" : "班级请假记录"}
            className={styles.recordList}
          >
            {role === "staff" && <div className={styles.toolbar} aria-label="请假审核筛选">
              <button type="button" aria-pressed={!history} disabled={busy} onClick={() => { setHistory(false); void perform(client => client.refresh(false)); }}>待审核申请</button>
              <button type="button" data-staff-approved-leaves aria-pressed={history} disabled={busy} onClick={() => { setHistory(true); void perform(client => client.refresh(true)); }}>已批准请假记录</button>
            </div>}
            {role === "parent" && snapshot.requests.some(row => row.status === "WITHDRAWN") && (
              <button className={sharedStyles.secondaryButton} type="button" onClick={() => setHistory(!history)}>
                {history ? "收起撤回记录" : "查看撤回记录"}
              </button>
            )}
            {requests.length === 0 ? (
              <p className={styles.stateCard}>当前没有可查看的请假记录。</p>
            ) : (
              requests.map((row) => (
                <article
                  className={styles.recordCard}
                  data-leave-record
                  data-leave-status={row.status}
                  data-leave-acknowledged={row.acknowledged}
                  key={row.id}
                >
                  <div className={styles.recordHeading}>
                    <h3>{row.studentLabel}</h3>
                    <span className={styles.receipt}>{statusLabels[row.status]}</span>
                  </div>
                  <p className={styles.recordMeta}>
                    {row.classLabel} · 监护人：{row.guardianLabel}
                  </p>
                  <dl className={styles.details}>
                    <div className={styles.detailItem}>
                      <dt>请假日期</dt>
                      <dd>
                        <time dateTime={row.startDate}>{row.startDate}</time>{" "}
                        {row.startTime ? <span>{row.startTime} 至 {row.endTime}（北京时间）</span>
                          : <>至 <time dateTime={row.endDate}>{row.endDate}</time></>}
                      </dd>
                    </div>
                    <div className={styles.detailItem}>
                      <dt>请假原因</dt>
                      <dd>{reasonLabels[row.reason]}</dd>
                    </div>
                    {row.reasonNote && <div className={styles.detailItem}>
                      <dt>请假事由</dt>
                      <dd className={leaveStyles.reasonText}>{row.reasonNote}</dd>
                    </div>}
                  </dl>
                  {row.acknowledged ? (
                    <p className={styles.acknowledged}>家长已确认知悉</p>
                  ) : row.status === "CONFIRMED" || row.status === "RETURNED" ? (
                    <p className={styles.recordMeta}>等待家长确认知悉</p>
                  ) : null}
                  {role === "parent" && row.status === "RETURNED" && (
                    <p role="status">请向老师核实退回原因，再核对请假日期和原因后重新提交。</p>
                  )}
                  <div className={leaveStyles.actions}>
                    {role === "staff" && row.status === "SUBMITTED" ? (
                      <>
                        <button
                          className={`${sharedStyles.primaryButton} ${styles.actionButton}`}
                          data-leave-action="confirm"
                          disabled={busy}
                          onClick={() =>
                            void perform((client) => client.review(row.id, row.version, "confirm"))
                          }
                          type="button"
                        >
                          确认请假
                        </button>
                        <button
                          className={`${sharedStyles.secondaryButton} ${styles.actionButton}`}
                          data-leave-action="return"
                          disabled={busy}
                          onClick={() =>
                            void perform((client) => client.review(row.id, row.version, "return"))
                          }
                          type="button"
                        >
                          退回修改
                        </button>
                      </>
                    ) : null}
                    {role === "parent" && row.status === "RETURNED" ? (
                      <button
                        className={`${sharedStyles.primaryButton} ${styles.actionButton}`}
                        data-leave-action="edit"
                        disabled={busy || !snapshot.bindings.some(binding => binding.id === row.bindingId && binding.selectable)}
                        onClick={() => {
                          setEditingId(row.id);
                          setInput({
                            bindingId: row.bindingId,
                            startDate: row.startDate,
                            endDate: row.endDate,
                            ...(row.startTime && row.endTime ? {startTime:row.startTime, endTime:row.endTime} : {}),
                            reason: row.reason,
                            reasonNote: row.reasonNote ?? "",
                          });
                          const dateField = formRef.current?.querySelector<HTMLInputElement>('input[name="startDate"]');
                          dateField?.focus({ preventScroll: true });
                          dateField?.scrollIntoView({ block: "center", behavior: "instant" });
                        }}
                        type="button"
                      >
                        修改并重新提交
                      </button>
                    ) : null}
                    {role === "parent" &&
                    (row.status === "SUBMITTED" || row.status === "RETURNED") ? (
                      <button data-action-kind="danger"
                        className={`${sharedStyles.secondaryButton} ${styles.actionButton}`}
                        data-leave-action="withdraw"
                        disabled={busy}
                        onClick={() => {
                          if (clientRef.current?.busy) return;
                          if (
                            window.confirm(
                              `撤回${row.studentLabel}在${row.startDate}${row.startTime ? " " + row.startTime + "至" + row.endTime : "至" + row.endDate}的请假申请？撤回后可在撤回记录中查看。`,
                            )
                          )
                            void perform((client) => client.withdraw(row.id, row.version));
                        }}
                        type="button"
                      >
                        撤回申请
                      </button>
                    ) : null}
                    {role === "parent" &&
                    (row.status === "CONFIRMED" || row.status === "RETURNED") &&
                    !row.acknowledged ? (
                      <button
                        className={`${sharedStyles.secondaryButton} ${styles.actionButton}`}
                        data-leave-action="acknowledge"
                        disabled={busy}
                        onClick={() =>
                          void perform((client) => client.acknowledge(row.id, row.version))
                        }
                        type="button"
                      >
                        确认知悉
                      </button>
                    ) : null}
                  </div>
                </article>
              ))
            )}
          </section>
        </>
      )}
    </section>
  );
}
