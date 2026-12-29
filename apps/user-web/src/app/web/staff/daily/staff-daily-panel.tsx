"use client";

import { sameDailyValues } from "../../../../../../../packages/contracts/src/workbench-draft.ts";
import { beijingDate } from "../business-date";
import { ReportChoice } from "../../../select-tools";
import { ReportNoteField } from "../report-note-field";
import { DiscardDraftButton } from "../discard-draft-button";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { DAILY_REPORT_OPTIONS as STAFF_DAILY_OPTIONS } from "../../../../../../../packages/contracts/src/report-fields.ts";
import type { StaffDailyValues } from "../../../../local-synthetic/staff-daily";
import {
  InviteStaffDailyClient,
  type InviteStaffDailyRecord,
  type InviteStaffDailySnapshot,
} from "../../../../local-synthetic/invite-staff-daily-client";
import styles from "./staff-daily.module.css";

const fields = ["arrival", "homework", "activity", "classroom", "followUp"] as const;
type Field = (typeof fields)[number];
const labels: Record<Field, string> = {
  arrival: "到校状态",
  homework: "作业批改",
  activity: "活动参与",
  classroom: "班级秩序",
  followUp: "后续安排",
};
const statuses = {
  DRAFT: "草稿",
  SUBMITTED: "待负责人审核",
  RETURNED: "已退回修改",
  CONFIRMED: "已确认",
} as const;
const emptyValues: StaffDailyValues = {
  arrival: "ARRIVED_AS_PLANNED",
  homework: "COMPLETED",
  activity: "PARTICIPATED",
  classroom: "ROUTINE",
  followUp: "NONE",
};
const initialSnapshot: InviteStaffDailySnapshot = {
  status: "CONNECTING",
  records: [],
  canCreate: false,
  message: "正在核对老师身份…",
  error: null,
};

function optionLabel(field: Field, code: string): string {
  return STAFF_DAILY_OPTIONS[field].find(([value]) => value === code)?.[1] ?? "";
}

function sourceLabel(row: InviteStaffDailyRecord): string {
  const count = row.sourceCounts;
  return `来源分类：任务 ${count.TASK} · 考勤 ${count.ATTENDANCE} · 托管记录 ${count.CARE_RECORD} · 接送 ${count.PICKUP} · 异常 ${count.PICKUP_EXCEPTION}`;
}

function learningLabel(row: InviteStaffDailyRecord): string | null {
  const summary = row.learningSummary;
  if (!summary) return null;
  return `学习摘要仅供内部教学参考：2 人及以上完成练习；${summary.usedGuidance ? "使用过分步提示" : "未使用分步提示"}；${summary.needsTeacherFollowUp ? "有教师跟进提示" : "暂无教师跟进提示"}。`;
}

export function StaffDailyPanel() {
  const clientRef = useRef<InviteStaffDailyClient | null>(null);
  const mounted = useRef(false);
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [date, setDate] = useState(() => beijingDate());
  const [values, setValues] = useState<StaffDailyValues>(emptyValues);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingVersion, setEditingVersion] = useState<number | null>(null);
  const [editingReturned, setEditingReturned] = useState(false);
  const busy = snapshot.status === "CONNECTING" || snapshot.status === "BUSY";

  useEffect(() => {
    mounted.current = true;
    const origin = window.location.origin;
    const client = new InviteStaffDailyClient({ baseUrl: origin });
    clientRef.current = client;
    const connecting = client.restore();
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

  function run(operation: (client: InviteStaffDailyClient) => Promise<void>): void {
    const client = clientRef.current;
    if (!client) return;
    const pending = operation(client);
    setSnapshot(client.snapshot);
    void pending.finally(() => {
      if (mounted.current) setSnapshot(client.snapshot);
    });
  }

  function beginEdit(row: InviteStaffDailyRecord): void {
    if (editingId || (!sameDailyValues(values, emptyValues) &&
      !window.confirm("打开这份草稿将放弃当前未保存的填写，继续吗？"))) return;
    setEditingId(row.id);
    setEditingVersion(row.version);
    setEditingReturned(row.status === "RETURNED");
    setDate(row.date);
    setValues({ ...row.values });
  }

  function clearEdit(): void {
    setEditingId(null);
    setEditingVersion(null);
    setEditingReturned(false);
    setDate(beijingDate());
    setValues(emptyValues);
  }

  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const client = clientRef.current;
    if (!client || !showForm || busy || staleEdit || client.snapshot.status !== "READY") return;
    const send = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "send";
    if ((send || editingReturned) && !window.confirm([
      "确认按当前负责的全部班级保存并提交 " + date + " 的工作日报？",
      ...fields.map(field => labels[field] + "：" + optionLabel(field, values[field])),
      "补充说明：" + (values.reportNote?.trim() || "无"),
    ].join("\n"))) return;
    const pending =
      editingId && editingVersion !== null
        ? editingReturned
          ? client.resubmit(editingId, editingVersion, values)
          : client.edit(editingId, editingVersion, values, send)
        : client.create(date, values);
    setSnapshot(client.snapshot);
    await pending;
    if (!mounted.current) return;
    setSnapshot(client.snapshot);
    if (client.snapshot.status === "READY") clearEdit();
  }

  function connect(): void {
    run((client) => client.restore());
  }

  const selectedReport = snapshot.records.find((row) => row.date === date);
  const editingRow = editingId ? snapshot.records.find((row) => row.id === editingId) : null;
  const [expandedDates, setExpandedDates] = useState(false);
  const priorDraft = snapshot.unavailable?.find(row => row.date === date);
  useEffect(() => {
    if (snapshot.status === "READY" && (priorDraft || (editingId && !editingRow))) {
      setEditingId(null);
      setEditingVersion(null);
      setEditingReturned(false);
      setValues(emptyValues);
    }
  }, [snapshot.status, editingId, editingRow, priorDraft]);
  const staleEdit = editingId && (!editingRow || editingVersion !== editingRow.version ||
    !editingRow.actions.some(action => action === "edit" || action === "resubmit"));
  function changeDate(next: string) {
    if (busy || next === date) return;
    const dirty = !sameDailyValues(values, editingRow?.values ?? emptyValues);
    if (dirty && !window.confirm("切换日期会放弃当前未保存的修改，继续吗？")) return;
    clearEdit();
    setDate(next);
  }

  const showForm =
    snapshot.status === "READY" &&
    snapshot.canCreate && !priorDraft &&
    (Boolean(editingId) || (Boolean(date) && !selectedReport));

  return (
    <div>
      <header data-page-hero>
        <p className={styles.eyebrow}>老师任务 · 账号</p>
        <div className={styles.heading}>
          <h1>老师工作日报</h1>
          {snapshot.status === "ERROR" ? (
            <button
              className={styles.secondaryButton}
              type="button"
              onClick={connect}
              data-staff-daily-reconnect
            >
              重新连接
            </button>
          ) : (
            <button
              className={styles.secondaryButton}
              type="button"
              disabled={busy || snapshot.status !== "READY"}
              onClick={() => run((client) => client.refresh())}
              data-staff-daily-refresh
            >
              刷新
            </button>
          )}
        </div>
        <p className={styles.notice}>每人每天一份日报，覆盖本人负责的班级。新接班级后，请编辑并重新保存草稿，再提交审核。</p>
      </header>
    <section
      className={styles.panel}
      data-staff-daily-panel
      data-staff-daily-state={snapshot.status}
      aria-labelledby="staff-daily-title"
    >
      <div className={styles.heading}>
        <div>
          <h2 id="staff-daily-title">日报内容</h2>
          <p>仅供内部查看</p>
        </div>
      </div>

      <p
        className={snapshot.error ? styles.error : styles.message}
        role={snapshot.error ? "alert" : "status"}
      >
        {snapshot.error ?? snapshot.message}
      </p>

      {(snapshot.status === "READY" || snapshot.status === "BUSY") && (
        <div className={styles.dateBar}>
          <label className={styles.field}>
            日报日期（北京时间）
            <input
              name="date"
              type="date"
              value={date}
              required
              disabled={busy}
              onChange={(event) => changeDate(event.currentTarget.value)}
            />
          </label>
          <button type="button" className={styles.secondaryButton}
            disabled={busy}
            onClick={() => changeDate(beijingDate())}>回到今天</button>
        </div>
      )}

      {snapshot.status === "READY" && snapshot.unavailable?.length ? (
        <div className={styles.notice}>
          {priorDraft ? <>
            <p>{priorDraft.date} 有一份调班前的旧稿。当前无法查看旧内容，放弃后可按现有班级重新填写。</p>
            <DiscardDraftButton key={priorDraft.id} kind="daily-reports" id={priorDraft.id} version={priorDraft.version}
              unavailableDate={priorDraft.date} disabled={busy} className={styles.secondaryButton}
              onUnavailable={() => run(client => client.refresh())} onDiscarded={() => run(client => client.refresh())} />
          </> : <>
            <p>以下日期有调班前的旧稿，选择日期后可处理。</p>
            {snapshot.unavailable.slice(0, expandedDates ? undefined : 3).map(item => <button type="button" key={item.id}
              className={styles.secondaryButton} onClick={() => changeDate(item.date)}>{item.date}</button>)}
            {snapshot.unavailable.length > 3 && <button type="button" className={styles.secondaryButton}
              onClick={() => setExpandedDates(current => !current)}>{expandedDates ? "收起日期" : "展开全部旧稿日期"}</button>}
          </>}
        </div>
      ) : null}
      {showForm ? (
        <form className={styles.form} onSubmit={(event) => void save(event)} data-staff-daily-form>
          <h3>
            {editingReturned ? "修改并重新提交" : editingId ? "编辑日报草稿" : "填写工作日报"}
          </h3>
          <div className={styles.fields}>
            {fields.map((field) => (
              <ReportChoice key={field} name={field} label={labels[field]} value={values[field]} note={values.reportNote ?? ""}
                className={styles.field} disabled={busy} options={STAFF_DAILY_OPTIONS[field]}
                onChange={(choice, reportNote) => setValues(previous => ({ ...previous, [field]: choice, reportNote }))} />
            ))}
          </div>
          <ReportNoteField
            label="补充说明"
            value={values.reportNote}
            required={fields.some(
              (field) => values[field] === "CUSTOM" || values[field] === "SEE_NOTE",
            )}
            disabled={busy}
            onChange={(reportNote) => setValues((previous) => ({ ...previous, reportNote }))}
          />
          {staleEdit && <p role="alert">这份日报已变化，不能覆盖新版。请保留需要的文字，取消编辑后重新核对。</p>}
          <div className={styles.actions}>
            {editingId && !editingReturned && (
              <button className={styles.primaryButton} type="submit" value="send"
                disabled={busy || !!staleEdit} data-staff-daily-send>保存并提交审核</button>
            )}
            <button
              className={editingId && !editingReturned ? styles.secondaryButton : styles.primaryButton}
              type="submit"
              disabled={busy || !!staleEdit}
              data-staff-daily-save
            >
              {editingReturned ? "保存修改并重新提交" : editingId ? "保存草稿" : "保存日报草稿"}
            </button>
            {editingId ? (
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
      ) : snapshot.status === "READY" && selectedReport && !editingId ? (
        <p className={styles.notice}>所选日期已有日报 · {statuses[selectedReport.status]}。请在下方查看。</p>
      ) : null}

      <div className={styles.listHeading}>
        <h3>我的日报</h3>
        <span>{snapshot.records.length} 份</span>
      </div>
      {snapshot.records.length ? (
        <div className={styles.list}>
          {snapshot.records.map((row, index) => (
            <article
              className={styles.card}
              key={row.id}
              data-staff-daily-row={index}
            >
              <div className={styles.cardHeading}>
                <h4>工作日报 · {row.date}</h4>
                <span className={styles.badge} data-staff-daily-status={row.status}>
                  {statuses[row.status]}
                </span>
              </div>
              <dl className={styles.details}>
                {fields.map((field) => (
                  <div key={field}>
                    <dt>{labels[field]}</dt>
                    <dd>{optionLabel(field, row.values[field])}</dd>
                  </div>
                ))}
                {row.values.reportNote ? (
                  <div style={{ gridColumn: "1 / -1", minWidth: 0 }}>
                    <dt>补充说明</dt>
                    <dd style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                      {row.values.reportNote}
                    </dd>
                  </div>
                ) : null}
              </dl>
              <p className={styles.note}>{sourceLabel(row)}</p>
              {learningLabel(row) ? <p className={styles.note}>{learningLabel(row)}</p> : null}
              {row.actions.length > 0 ? (
                <div className={styles.actions}>
                  {row.actions.includes("edit") || row.actions.includes("resubmit") ? (
                    <button
                      className={styles.secondaryButton}
                      type="button"
                      disabled={busy || !!editingId}
                      onClick={() => beginEdit(row)}
                      data-staff-daily-edit={index}
                    >
                      {row.status === "RETURNED" ? "修改并重新提交" : "编辑草稿"}
                    </button>
                  ) : null}
                  {(row.status === "DRAFT" || row.status === "RETURNED") && (row.actions.includes("edit") || row.actions.includes("resubmit")) && (
                    <DiscardDraftButton
                      kind="daily-reports" id={row.id} version={row.version} disabled={busy || !!editingId}
                      className={styles.secondaryButton} onUnavailable={() => run(client => client.refresh())} onDiscarded={() => { if (editingId === row.id) clearEdit(); run(client => client.refresh()); }}
                    />
                  )}
                  {row.actions.includes("submit") ? (
                    <button
                      className={styles.primaryButton}
                      type="button"
                      disabled={busy || !!editingId}
                      onClick={() => { if (!editingId) run((client) => client.submit(row.id, row.version)); }}
                      data-staff-daily-submit={index}
                    >
                      提交审核
                    </button>
                  ) : null}
                </div>
              ) : null}
            </article>
          ))}
        </div>
      ) : snapshot.status === "READY" && !snapshot.unavailable?.length ? (
        <p className={styles.notice}>当前没有工作日报。填写上方表单后可保存草稿。</p>
      ) : null}
      <p className={styles.footnote}>
        页面只展示本人可处理的日报摘要，不展示学生姓名、来源记录编号或练习明细。
      </p>
    </section>
    </div>
  );
}
