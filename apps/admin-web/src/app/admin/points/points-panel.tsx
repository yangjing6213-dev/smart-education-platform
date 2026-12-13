"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { parseDirectoryPayload, directoryClassLabel, type DirectoryPayload } from "../../../../../../packages/contracts/src/campus-directory";
import {
  POINT_LABELS, parseCampusPointCommand, parseCampusPointState, pointBarPercentage,
  type CampusPointState, type PointOption,
} from "../../../../../../packages/contracts/src/campus-points";
import styles from "./points-panel.module.css";

const endpoint = "/api/admin/directory/points";
const errorMessage = (status: number) => status === 401 ? "登录已失效，请重新登录。"
  : status === 403 ? "当前账号没有该校区的积分管理权限。"
    : status === 409 ? "积分不足或资料已更新，请核对余额、校区和规则。"
      : "暂时无法读取或保存积分资料，请刷新重试。";

export function PointsPanel() {
  const [state, setState] = useState<CampusPointState>();
  const [directory, setDirectory] = useState<DirectoryPayload>();
  const [editor, setEditor] = useState<PointOption>();
  const [recordEditor, setRecordEditor] = useState<CampusPointState["history"][number]>();
  const [optionId, setOptionId] = useState("");
  const [entryPoints, setEntryPoints] = useState("");
  const [classRef, setClassRef] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const operation = useRef<AbortController | undefined>(undefined);
  const lastSubmission = useRef<{ key: string; id: string } | undefined>(undefined);

  async function request(path: string, signal: AbortSignal, body?: unknown) {
    const response = await fetch(path, {
      method: body ? "POST" : "GET", cache: "no-store", signal,
      ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) { setState(undefined); setDirectory(undefined); }
      throw new Error(errorMessage(response.status));
    }
    return (await response.json()).data as unknown;
  }

  async function refresh() {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setBusy(true);
    setMessage("");
    try {
      const [points, people] = await Promise.all([
        request(endpoint, controller.signal),
        request("/api/admin/directory", controller.signal),
      ]);
      const snapshot = parseCampusPointState(points), roster = parseDirectoryPayload(people);
      if (!snapshot || !roster || snapshot.campus_id !== roster.campus.id) throw new Error("校区信息有变化，请刷新。");
      if (!controller.signal.aborted) {
        setState(snapshot);
        setDirectory(roster);
        setEditor(undefined);
        setRecordEditor(undefined);
        setOptionId("");
        setEntryPoints("");
        setClassRef("");
      }
    } catch (error) {
      if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : errorMessage(503));
    } finally {
      if (operation.current === controller) { operation.current = undefined; setBusy(false); }
    }
  }

  useEffect(() => {
    void refresh();
    return () => { operation.current?.abort(); operation.current = undefined; };
  }, []);

  async function save(fields: Record<string, unknown>, form: HTMLFormElement | null, success: string) {
    if (!state || operation.current) return;
    const key = JSON.stringify([state.campus_id, fields]);
    const submission = lastSubmission.current?.key === key ? lastSubmission.current : { key, id: crypto.randomUUID() };
    lastSubmission.current = submission;
    const body = parseCampusPointCommand({ id: submission.id, campus_id: state.campus_id, ...fields });
    if (!body) { setMessage("请核对项目名称、分值和学生。"); return; }
    const controller = new AbortController();
    operation.current = controller;
    setBusy(true);
    setMessage("");
    try {
      const data = parseCampusPointState(await request(endpoint, controller.signal, body));
      if (!data || data.campus_id !== state.campus_id) throw new Error("保存结果暂时无法核对，请刷新。");
      if (controller.signal.aborted) return;
      setState(data);
      setEditor(undefined);
      setRecordEditor(undefined);
      form?.reset();
      setMessage(success);
      lastSubmission.current = undefined;
    } catch (error) {
      if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : errorMessage(503));
    } finally {
      if (operation.current === controller) { operation.current = undefined; setBusy(false); }
    }
  }

  function saveOption(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget, fields = new FormData(form);
    void save({
      action: "SAVE_OPTION", ...(editor ? { id: editor.id } : {}),
      version: editor?.version ?? 0,
      kind: editor?.kind ?? fields.get("kind"), label: String(fields.get("label") ?? "").trim(),
      points: Number(fields.get("points")), active: fields.get("active") === "on",
    }, form, "积分项目已保存。");
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget, fields = new FormData(form);
    const option = state?.options.find((item) => item.id === fields.get("option") && item.active);
    if (!option) return;
    void save({ action: "APPLY", option_id: option.id, option_version: option.version,
      student_id: fields.get("student"), points: Number(fields.get("entry-points")) },
      form, option.kind === "REDEEM" ? "已记录兑换。" : "积分已更新。");
  }

  function editRecord(event: FormEvent<HTMLFormElement>, row: CampusPointState["history"][number]) {
    event.preventDefault();
    const points = Number(new FormData(event.currentTarget).get("record-points"));
    void save({ action: "EDIT_RECORD", record_id: row.id, revision: row.revision, points }, null, "积分记录已更正。");
  }

  function deleteRecord(row: CampusPointState["history"][number]) {
    if (window.confirm("删除「" + row.label + "」的积分记录？排行榜和可用余额会重新计算。"))
      void save({ action: "DELETE_RECORD", record_id: row.id, revision: row.revision }, null, "积分记录已删除。");
  }

  const names = new Map(directory?.students.map((student) => [student.id, student.name]));
  const ranking = state?.ranking.filter((row) => !classRef || row.class_ref === classRef)
    .sort((a, b) => b.score - a.score) ?? [];
  const options = state?.options.filter((option) => option.active) ?? [];
  const classLabel = (ref: string) => directory ? directoryClassLabel(directory, ref) : ref;
  return (
    <>
      <header data-page-hero><h1>积分管理</h1><p>按校区管理奖扣积分、排行榜和奖品兑换。</p></header>
      <p role="status" aria-live="polite">{message || (busy ? "正在处理…" : "")}</p>
      <section className="workspace-card" aria-labelledby="points-ranking">
        <div className="workspace-card-heading"><h2 id="points-ranking">积分排行榜</h2>
          <button type="button" disabled={busy} onClick={() => void refresh()}>刷新积分</button>
        </div>
        {state && directory && <>
          <p>按累计奖扣分排名。横线的半格对应 100 分。兑换从可用余额中扣除。</p>
          <label>班级 <select value={classRef} onChange={event => setClassRef(event.target.value)}>
            <option value="">校区全部班级</option>
            {directory.classes.map((item) => <option key={item.name} value={item.name}>{classLabel(item.name)}</option>)}
          </select></label>
          {!ranking.length ? <p>当前范围内没有在园学生。</p> : <ol className={styles.ranking}>
            {ranking.map((row, rank) => <li key={row.student_id}>
              <strong>{rank + 1}. {names.get(row.student_id) ?? "学生"}</strong>
              <meter min={0} max={100} value={pointBarPercentage(row.score)}
                aria-label={(names.get(row.student_id) ?? "学生") + "累计积分"} aria-valuetext={row.score + " 分"} />
              <span>{row.score} 分 · 可用 {row.balance} 分</span>
            </li>)}
          </ol>}
        </>}
      </section>
      {state && directory && <>
        <section className="workspace-card class-directory" aria-labelledby="points-apply">
          <h2 id="points-apply">奖扣与兑换</h2>
          <div className="class-create"><form onSubmit={apply} onReset={() => { setOptionId(""); setEntryPoints(""); }}>
            <label>学生 <select name="student" required disabled={busy}>
              <option value="">请选择学生</option>
              {state.ranking.map((row) => <option key={row.student_id} value={row.student_id}>{names.get(row.student_id) ?? "学生"} · {classLabel(row.class_ref)}</option>)}
            </select></label>
            <div className={styles.entryFields}>
              <label>积分项目 <select name="option" value={optionId} required disabled={busy} onChange={event => {
                const id = event.currentTarget.value;
                const option = options.find(item => item.id === id);
                setOptionId(id);
                setEntryPoints(option ? String(option.points) : "");
              }}>
                <option value="">请选择项目</option>
                {options.map((option) => <option key={option.id} value={option.id}>{POINT_LABELS[option.kind]} · {option.label}</option>)}
              </select></label>
              <label>本次积分 <input name="entry-points" type="number" min={1} max={1000} required
                value={entryPoints} disabled={busy || !optionId}
                onChange={event => setEntryPoints(event.currentTarget.value)} /></label>
            </div>
            <div><button data-action-kind="confirm" disabled={busy || !optionId || options.length === 0 || state.ranking.length === 0}>确认登记</button></div>
          </form></div>
        </section>
        <section className="workspace-card workspace-compact" aria-labelledby="points-history">
          <details className="workspace-disclosure">
            <summary><strong id="points-history">积分记录</strong><span>{state.history.length} 条</span></summary>
            {!state.history.length ? <p>暂无积分记录。</p> : <ul className="manager-queue-list">
              {state.history.map((row) => <li key={row.id}>
                <span>{names.get(row.student_id) ?? "学生"} · {row.label} · {POINT_LABELS[row.kind]}</span>
                <span>{row.delta > 0 ? "+" : ""}{row.delta} 分 · {new Date(row.at).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false })}</span>
                <div className="workspace-actions">
                  <button type="button" disabled={busy} onClick={() => setRecordEditor(row)}>编辑记录</button>
                  <button data-action-kind="danger" type="button" disabled={busy} onClick={() => deleteRecord(row)}>删除记录</button>
                </div>
                {recordEditor?.id === row.id && (
                  <form className="workspace-edit-form" onSubmit={event => editRecord(event, row)}>
                    <label>更正积分 <input name="record-points" type="number" min={1} max={1000}
                      defaultValue={Math.abs(row.delta)} required disabled={busy} /></label>
                    <div className="workspace-actions">
                      <button type="submit" disabled={busy}>保存更正</button>
                      <button type="button" disabled={busy} onClick={() => setRecordEditor(undefined)}>取消</button>
                    </div>
                  </form>
                )}
              </li>)}
            </ul>}
          </details>
        </section>
        <section className="workspace-card workspace-compact class-directory" aria-labelledby="points-options">
          <details className="workspace-disclosure">
            <summary><strong id="points-options">积分规则与奖品</strong><span>{state.options.length} 项</span></summary>
          {editor && <button type="button" disabled={busy} onClick={() => setEditor(undefined)}>新增项目</button>}
          <ul className="manager-queue-list">{state.options.map((option) => <li key={option.id}>
            <span>{option.label} · {POINT_LABELS[option.kind]} · {option.points} 分{option.active ? "" : " · 已停用"}</span>
            <div className="workspace-actions">
              <button type="button" disabled={busy} onClick={() => setEditor(option)}>编辑</button>
              <button data-action-kind="danger" type="button" disabled={busy} onClick={() => {
                if (window.confirm("删除「" + option.label + "」？已有积分记录仍可查看。"))
                  void save({ action: "DELETE_OPTION", option_id: option.id, option_version: option.version }, null, "积分项目已删除。");
              }}>删除</button>
            </div>
          </li>)}</ul>
          <div className="class-create"><form onSubmit={saveOption} key={editor?.id ?? "new"}>
            <h3>{editor ? "编辑项目" : "新增项目"}</h3>
            <label>类型 <select name="kind" defaultValue={editor?.kind ?? "AWARD"} disabled={busy || !!editor}>
              {Object.entries(POINT_LABELS).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
            </select></label>
            <label>项目名称 <input name="label" required maxLength={80} defaultValue={editor?.label ?? ""} disabled={busy} /></label>
            <label>积分 <input name="points" type="number" min={1} max={1000} required defaultValue={editor?.points ?? 1} disabled={busy} /></label>
            <label><input name="active" type="checkbox" defaultChecked={editor?.active ?? true} disabled={busy} /> 启用项目</label>
            <div><button type="submit" disabled={busy}>保存</button></div>
          </form></div>
          </details>
        </section>
      </>}
    </>
  );
}
