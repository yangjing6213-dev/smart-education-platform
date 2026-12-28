"use client";

import { schoolMonth } from "../../../../../../../packages/contracts/src/monthly-feedback.ts";

import { ReportChoice } from "../../../select-tools";
import { ReportNoteField } from "../report-note-field";
import { DiscardDraftButton } from "../discard-draft-button";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  InviteStaffMonthlyClient,
  type InviteStaffMonthlyRecord,
  type InviteStaffMonthlySnapshot,
  type MonthlyMutationOutcome,
  type MonthlySupplements,
} from "../../../../local-synthetic/invite-staff-monthly-client";
import styles from "../daily/staff-daily.module.css";

const labels = {
  learningParticipation: "学习参与：",
  dailyHabits: "日常习惯",
  activityParticipation: "活动参与",
  familySchoolCollaboration: "家校协作",
} as const;
const fields = Object.keys(labels) as (keyof typeof labels)[];
const options = {
  KEEP_WATCHING: "保持关注",
  PROGRESSING: "已有进步",
  FOLLOW_UP: "需要跟进",
  EXCELLENT: "优秀肯定",
  CUSTOM: "自定义（见补充说明）",
} as const;
const statuses = {
  DRAFT: "草稿",
  SUBMITTED: "待负责人审核",
  RETURNED: "已退回修改",
  CONFIRMED: "已确认，待内部发布",
  PUBLISHED: "已内部发布",
  REVIEW_REQUIRED: "来源已变化，需要重新审核",
} as const;
const initialValues: MonthlySupplements = {
  learningParticipation: "KEEP_WATCHING",
  dailyHabits: "KEEP_WATCHING",
  activityParticipation: "KEEP_WATCHING",
  familySchoolCollaboration: "KEEP_WATCHING",
};
const initialSnapshot: InviteStaffMonthlySnapshot = {
  status: "CONNECTING",
  records: [],
  canCreate: false,
  message: "正在核对老师身份…",
  error: null,
  requiresLogin: false,
};

export function StaffMonthlyPanel() {
  const clientRef = useRef<InviteStaffMonthlyClient | null>(null);
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [choice, setChoice] = useState("");
  const scope = useRef<string | undefined>(undefined);
  const [month, setMonth] = useState(() => schoolMonth());
  const [values, setValues] = useState<MonthlySupplements>(initialValues);
  const [editor, setEditor] = useState<{ id: string; version: number } | null>(null);
  const busy = snapshot.status === "CONNECTING" || snapshot.status === "BUSY";
  useEffect(() => {
    const client = new InviteStaffMonthlyClient({ baseUrl: window.location.origin });
    clientRef.current = client;
    const connecting = client.restore();
    setSnapshot(client.snapshot);
    void connecting.then(() => {
      if (clientRef.current === client) receive(client.snapshot);
    });
    return () => {
      client.disconnect();
      if (clientRef.current === client) clientRef.current = null;
    };
  }, []);

  function receive(next: InviteStaffMonthlySnapshot) {
    if (next.denied || next.status === "READY") {
      if (next.denied || scope.current !== next.writer?.scope) {
        clearEdit();
        setMonth(schoolMonth());
        setChoice("");
      }
      scope.current = next.writer?.scope;
    }
    setSnapshot(next);
  }
  function allowSwitch() {
    return !dirty || window.confirm("切换后会放弃当前未保存的内容，继续吗？选择取消可以先保存草稿。");
  }
  function changeMonth(next: string) {
    if (busy || editor || next === month || !allowSwitch()) return;
    clearEdit();
    setMonth(next);
  }
  function clearEdit(): void {
    setEditor(null);
    setValues(initialValues);
  }
  async function run(
    operation: (client: InviteStaffMonthlyClient) => Promise<void | MonthlyMutationOutcome>,
  ): Promise<void | MonthlyMutationOutcome> {
    const client = clientRef.current;
    if (!client) return;
    const pending = operation(client);
    setSnapshot(client.snapshot);
    const outcome = await pending;
    if (clientRef.current !== client) return;
    receive(client.snapshot);
    return outcome;
  }
  function edit(row: InviteStaffMonthlyRecord): void {
    if (editor || !allowSwitch()) return;
    setChoice(row.classRef);
    setEditor({ id: row.id, version: row.version });
    setMonth(row.month);
    setValues({ ...row.supplements });
  }
  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!showForm || stale || busy) return;
    const outcome = await run((client) =>
      editor ? client.edit(editor.id, editor.version, values) : client.create(month, values, selection),
    );
    if (outcome === "saved") clearEdit();
  }
  async function submit(row: InviteStaffMonthlyRecord): Promise<void> {
    if (editor || dirty) return;
    const outcome = await run((client) => client.submit(row.id, row.version));
    if (outcome === "saved") clearEdit();
  }
  function refresh(): void {
    void run((client) => client.refresh());
  }
  const editingRow = editor
    ? snapshot.records.find((row) => row.id === editor.id && row.actions.includes("edit"))
    : undefined;
  const classes = snapshot.writer?.classes ?? [];
  const labelFor = (ref: string) => snapshot.writer?.labels?.[classes.indexOf(ref)] ?? ref;
  const selection = classes.length === 1 ? classes[0] : choice;
  const ready = !snapshot.writer || (!!selection && classes.includes(selection));
  const monthExists = snapshot.records.some(row => row.month === month && (!snapshot.writer || row.classRef === selection));
  const original = editingRow?.supplements ?? initialValues;
  const dirty = fields.some(key => values[key] !== original[key]) ||
    (values.reportNote ?? "") !== (original.reportNote ?? "");
  const stale = editor ? editingRow?.version !== editor.version : monthExists;
  const showForm = snapshot.status === "READY" && ready &&
    (!!editor || (snapshot.canCreate && (!monthExists || dirty)));
  return (
    <section
      className={styles.panel}
      data-staff-monthly-panel
      data-staff-monthly-state={snapshot.status}
      aria-labelledby="staff-monthly-title"
      aria-busy={busy}
    >
      <div className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>老师内部流程</p>
          <h2 id="staff-monthly-title">班级月度总结</h2>
          <p>汇总班级工作，审核后仅供内部查看，不作为孩子个人月报发送给家长。</p>
        </div>
        <button
          className={styles.secondaryButton}
          type="button"
          disabled={busy}
          onClick={refresh}
          data-staff-monthly-refresh
        >
          {snapshot.status === "ERROR" ? "重新连接" : "刷新"}
        </button>
      </div>
      <p
        className={snapshot.error ? styles.error : styles.message}
        role={snapshot.error ? "alert" : "status"}
        aria-live="polite"
      >
        {snapshot.error ?? snapshot.message}
      </p>
      {snapshot.requiresLogin ? (
        <a
          className={styles.secondaryButton}
          href="/web/login?next=%2Fweb%2Fstaff%2Fmonthly"
          data-staff-monthly-login
        >
          重新登录
        </a>
      ) : null}
      {snapshot.status === "READY" && classes.length > 0 && (
        <label className={styles.field}>负责班级
          <select name="classRef" value={selection ?? ""} disabled={busy || !!editor || classes.length === 1}
            onChange={event => {
              if (editor || busy || !allowSwitch()) return;
              clearEdit();
              setChoice(event.target.value);
            }}>
            <option value="" disabled>请选择班级</option>
            {classes.map(name => <option key={name} value={name}>{labelFor(name)}</option>)}
          </select>
        </label>
      )}
      {showForm && stale && <p role="alert">该班级本月的记录已变化。请保留所需文字，核对下方记录后重新编辑。
        <button type="button" onClick={clearEdit}>放弃未保存的修改</button>
      </p>}
      {showForm ? (
        <form
          className={styles.form}
          onSubmit={(event) => void save(event)}
          data-staff-monthly-form
        >
          <h3>{editor ? "编辑班级月度总结" : "填写班级月度总结"}</h3>
          {editingRow && ["RETURNED", "REVIEW_REQUIRED"].includes(editingRow.status) ? (
            <p className={styles.notice}>核对来源后保存草稿，再单独提交审核。</p>
          ) : null}
          <label className={styles.field}>
            月份
            <input
              name="month"
              type="month"
              value={month}
              min="1900-01"
              max="2199-12"
              required
              disabled={busy || Boolean(editor)}
              onChange={(event) => changeMonth(event.target.value)}
            />
          </label>
          <div className={styles.fields}>
            {fields.map((field) => (
              <ReportChoice key={field} name={field} label={labels[field]} value={values[field]} note={values.reportNote ?? ""}
                className={styles.field} disabled={busy} options={Object.entries(options)}
                onChange={(choice, reportNote) => setValues(previous => ({ ...previous, [field]: choice, reportNote }))} />
            ))}
          </div>
          <ReportNoteField
            label="补充说明"
            value={values.reportNote}
            required={fields.some((field) => values[field] === "CUSTOM")}
            disabled={busy}
            onChange={(reportNote) => setValues((previous) => ({ ...previous, reportNote }))}
          />
          <div className={styles.actions}>
            <button
              className={styles.primaryButton}
              type="submit"
              disabled={busy || stale}
              data-staff-monthly-save
            >
              {editor ? "保存草稿" : "保存总结草稿"}
            </button>
            {editor ? (
              <button
                className={styles.secondaryButton}
                type="button"
                disabled={busy}
                onClick={clearEdit}
              >
                取消编辑
              </button>
            ) : null}
          </div>
        </form>
      ) : snapshot.status === "READY" && snapshot.canCreate && monthExists && !editor ? (
        <div className={styles.form}>
          <p className={styles.notice}>该月份已有班级总结，请打开下方记录继续编辑或查看状态。</p>
          <label className={styles.field}>
            选择其他月份
            <input
              name="month"
              type="month"
              value={month}
              min="1900-01"
              max="2199-12"
              onChange={(event) => changeMonth(event.target.value)}
            />
          </label>
        </div>
      ) : null}
      <div className={styles.listHeading}>
        <h3>班级总结记录</h3>
        <span>{snapshot.records.length} 份</span>
      </div>
      {snapshot.records.length ? (
        <div className={styles.list}>
          {snapshot.records.map((row, index) => (
            <article className={styles.card} key={row.id} data-staff-monthly-row={index}>
              <div className={styles.cardHeading}>
                <h4>
                  {row.month} · {labelFor(row.classRef)}
                </h4>
                <span className={styles.badge} data-staff-monthly-status={row.status}>
                  {statuses[row.status]}
                </span>
              </div>
              <dl className={styles.details}>
                {fields.map((field) => (
                  <div key={field}>
                    <dt>{labels[field]}</dt>
                    <dd>{options[row.supplements[field]]}</dd>
                  </div>
                ))}
                {row.supplements.reportNote ? (
                  <div style={{ gridColumn: "1 / -1", minWidth: 0 }}>
                    <dt>补充说明</dt>
                    <dd style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                      {row.supplements.reportNote}
                    </dd>
                  </div>
                ) : null}
              </dl>
              <p className={styles.note}>
                来源数量：成长记录 {row.sourceCounts.GROWTH_RECORD} · 考勤概览{" "}
                {row.sourceCounts.ATTENDANCE_OVERVIEW} · 工作日报 {row.sourceCounts.STAFF_DAILY}
                。
              </p>
              {row.actions.includes("edit") || row.actions.includes("submit") ? (
                <div className={styles.actions}>
                  {row.actions.includes("edit") ? (
                    <button
                      className={styles.secondaryButton}
                      type="button"
                      disabled={busy || !!editor}
                      onClick={() => edit(row)}
                      data-staff-monthly-edit={index}
                    >
                      {row.status === "DRAFT" ? "编辑草稿" : "核对并修改"}
                    </button>
                  ) : null}
                  {(row.status === "DRAFT" || row.status === "RETURNED") && (row.actions.includes("edit")) && (
                    <DiscardDraftButton
                      kind="monthly-feedback" id={row.id} version={row.version} disabled={busy || !!editor || dirty}
                      className={styles.secondaryButton} onDiscarded={() => refresh()}
                    />
                  )}
                  {row.actions.includes("submit") ? (
                    <button
                      className={styles.primaryButton}
                      type="button"
                      disabled={busy || Boolean(editor)}
                      onClick={() => void submit(row)}
                      data-staff-monthly-submit={index}
                    >
                      提交审核
                    </button>
                  ) : null}
                </div>
              ) : null}
              {editor?.id === row.id ? (
                <p className={styles.notice}>请先保存草稿或取消编辑，再提交审核。</p>
              ) : null}
            </article>
          ))}
        </div>
      ) : snapshot.status === "READY" ? (
        <p className={styles.notice}>当前没有可查看的班级月度总结。</p>
      ) : null}
      <p className={styles.footnote}>
        此处不展示学生姓名、来源记录编号或个人学习明细；负责人审核和内部发布在管理网页完成。
      </p>
    </section>
  );
}
