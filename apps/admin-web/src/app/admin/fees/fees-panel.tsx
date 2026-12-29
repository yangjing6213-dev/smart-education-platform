"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { FeeAccessError, FeesAdminClient, type FeeStudent, type FeeDocument, type FeeAdminSnapshot, type FeeCollectionOptions } from "./fees-client";
import { FEE_COLLECTION_LIMIT, feePageCount, type FeeView, FEE_QR_IMAGE_BYTES, parseFeeCode, parseFeeRegistration } from "../../../../../../packages/contracts/src/fee-collections";
import styles from "./fees-panel.module.css";

const EMPTY: FeeAdminSnapshot = { students: [], documents: [] };
const STATUS: Record<string, string> = {
  AVAILABLE: "家长可查看",
  PAID: "已结清",
  VOIDED: "已作废",
  EXPIRED: "已过期",
  REVOKED: "已撤回",
};

type SelectedStudent = FeeStudent & { ref: string };
const initialView: FeeView = { name: "", classroom: "", documents: 1, rows: 1 };
const when = (time: string) => new Intl.DateTimeFormat("zh-CN", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Shanghai",
}).format(new Date(time));

export function FeesPanel() {
  const client = useRef<FeesAdminClient | null>(null);
  const generation = useRef(0);
  const writing = useRef(false);
  const [snapshot, setSnapshot] = useState(EMPTY);
  const [collections, setCollections] = useState<FeeCollectionOptions | null>(null);
  const [group, setGroup] = useState(false);
  const lastIssue = useRef<{ input: string; id: string } | null>(null);
  const [state, setState] = useState<"LOADING" | "READY" | "AUTH" | "DENIED" | "ERROR">("LOADING");
  const [message, setMessage] = useState("正在读取当前校区的费用记录…");
  const [busy, setBusy] = useState(false);
  const [documentType, setDocumentType] = useState<"FEE_ITEM" | "BILL" | "AGREEMENT">("FEE_ITEM");

  const [query, setQuery] = useState(initialView);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  // A same-page read may be superseded by a save. Never reuse the selection during a page or filter change.
  const [read, setRead] = useState<"navigate" | "refresh" | null>(null);
  const loading = read !== null;
  const changingView = read === "navigate";
  const [recipients, setRecipients] = useState<SelectedStudent[]>([]);
  const [groups, setGroups] = useState<string[]>([]);
  const [single, setSingle] = useState<FeeStudent>();
  const paging = snapshot.paging;
  const canIssue = !paging || !!collections;
  const activeClasses = collections?.classes.filter(cls => groups.includes(cls.ref)) ?? [];
  const targetCount = group ? activeClasses.reduce((n, c) => n + c.count, 0) +
    recipients.filter(student => !groups.includes(student.ref)).length : single ? 1 : 0;
  function resetSelection() {
    setSingle(undefined);
    setRecipients([]);
    setGroups([]);
  }
  function resetScope() {
    resetSelection();
    setGroup(false);
    setFilter("");
    setSearch("");
    setQuery(initialView);
    lastIssue.current = null;
  }

  function clearAccess(error: FeeAccessError) {
    resetScope();
    setSnapshot(EMPTY);
    setCollections(null);
    setGroup(false);
    lastIssue.current = null;
    setDocumentType("FEE_ITEM");
    setState(error.status === 401 ? "AUTH" : "DENIED");
    setMessage(error.message);
  }

  const reload = async (messageOnSuccess = "费用资料已读取。", params: FeeView = query): Promise<void> => {
    const current = client.current;
    if (!current) return;
    const request = ++generation.current;
    setRead(params === query && state === "READY" ? "refresh" : "navigate");
    try {
      const [value, options] = await Promise.all([current.list(params), current.collections()]);
      if (request !== generation.current) return;
      const campus = value.paging?.campus ?? options?.campus_id;
      if (value.paging && options && options.campus_id !== campus) throw new Error("校区已切换。");
      if (paging && paging.campus !== campus) {
        resetScope();
        if (params !== initialView) return reload("已切换校区，请重新选择学生。", initialView);
      }
      if (value.paging && !writing.current && paging?.campus === campus) {
        const visible = new Map(value.students.map((student, index) => [student.id,
          { ...student, ref: value.paging?.classes[index]?.ref }]));
        const changed = (student: FeeStudent) => {
          const now = visible.get(student.id);
          return now && (student.label !== now.label || ("ref" in student && now.ref !== student.ref));
        };
        if ((single && changed(single)) || recipients.some(changed) || groups.some(ref => {
          const oldGroup = collections?.classes.find(item => item.ref === ref);
          const currentGroup = options?.classes.find(item => item.ref === ref);
          return !currentGroup || !oldGroup || oldGroup.count !== currentGroup.count || oldGroup.label !== currentGroup.label;
        })) {
          resetSelection();
          messageOnSuccess = "名单或班级已变化，请重新选择并核对收费对象。";
        }
      }
      setQuery({ ...params, documents: value.paging?.documentsPage ?? 1, rows: value.paging?.studentsPage ?? 1 });
      setSnapshot(value);
      setCollections(options);
      if (!options) setGroup(false);
      setState("READY");
      setMessage(messageOnSuccess);
    } catch (error) {
      if (request !== generation.current) return;
      if (error instanceof FeeAccessError) return clearAccess(error);
      resetScope();
      setSnapshot(EMPTY);
      setState("ERROR");
      setCollections(null);
      setMessage("费用资料暂时无法读取，请稍后重试。");
    } finally {
      if (request === generation.current) setRead(null);
    }
  };

  async function save(
    action: (current: FeesAdminClient) => Promise<void>,
    successMessage: string | (() => string),
    onSuccess?: () => void,
  ) {
    const current = client.current;
    if (!current || changingView || writing.current || state !== "READY") return;
    writing.current = true;
    ++generation.current;
    setRead(null);
    setBusy(true);
    try {
      await action(current);
      if (client.current !== current) return;
      onSuccess?.();
      await reload(typeof successMessage === "string" ? successMessage : successMessage());
    } catch (error) {
      if (client.current !== current) return;
      if (error instanceof FeeAccessError) clearAccess(error);
      else setMessage(error instanceof Error ? error.message : "操作未完成，请刷新后重试。");
    } finally {
      if (client.current === current) {
        writing.current = false;
        setBusy(false);
      }
    }
  }

  useEffect(() => {
    client.current = new FeesAdminClient();
    void reload();
    return () => {
      ++generation.current;
      client.current = null;
    };
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (changingView || !canIssue || writing.current || state !== "READY") return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const selectedType = String(form.get("document_type")) as "FEE_ITEM" | "BILL" | "AGREEMENT";
    const amount = selectedType === "AGREEMENT" ? null : Number(form.get("amount"));
    const period = String(form.get("period") ?? "");
    const value = {
      student_id: String(form.get("student_id") ?? ""),
      document_type: selectedType,
      title: String(form.get("title") ?? "").trim(),
      period,
      amount_minor: amount === null ? null : Math.round(amount * 100),
      valid_from: String(form.get("valid_from") ?? ""),
      valid_to: String(form.get("valid_to") ?? ""),
      summary: String(form.get("summary") ?? "").trim(),
    };
    if (
      amount !== null &&
      (!Number.isFinite(amount) || amount < 0 || Math.abs(value.amount_minor! / 100 - amount) > 0.000001)
    ) {
      setMessage("金额最多填写到分，请检查后再保存。");
      return;
    }
    const { student_id, ...details } = value;
    const studentIds = group ? recipients.map(s => s.id) : student_id ? [student_id] : [];
    const classRefs = group ? groups : [];
    if (targetCount > FEE_COLLECTION_LIMIT) return setMessage("一次最多发给 200 名学生，请分批选择。");
    if (!studentIds.length && !classRefs.length) {
      setMessage("请至少选择一个班级或一位学生。");
      return;
    }
    const image = form.get("qr_image");
    let count = 1;
    await save(
      async (current) => {
        if (!collections) return current.create(value);
        let qr = null;
        if (image instanceof File && image.size) {
          if (image.size > FEE_QR_IMAGE_BYTES) throw new Error("收款码图片需小于或等于 64 KB。");
          const bytes = new Uint8Array(await image.arrayBuffer());
          qr = parseFeeCode({ mime: image.type, base64: btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join("")) });
          if (!qr) throw new Error("请选择 PNG 或 JPG 收款码图片。");
        }
        const issue = { ...details, student_ids: studentIds, class_refs: classRefs, campus_id: collections.campus_id,
          qr_image: qr, ...(paging ? { expected_count: targetCount } : {}) };
        const input = JSON.stringify(issue);
        if (lastIssue.current?.input !== input) lastIssue.current = { input, id: crypto.randomUUID() };
        count = await current.issue({ ...issue, request_id: lastIssue.current.id });
      },
      () => `已为 ${count} 名学生保存费用资料。已绑定的家长可以查看。`,
      () => {
        lastIssue.current = null;
        formElement.reset();
        resetSelection();
        setGroup(false);
        setDocumentType("FEE_ITEM");
      },
    );
  };

  const revoke = (id: string, version: number) =>
    save((current) => current.revoke(id, version), "费用资料已撤回；家长端将不再显示金额和正文。");

  const reports = new Map(paging?.reports.map(row => [row.id, row]));
  const confirmed = new Map(paging ? paging.reports.flatMap(row => row.confirmedAt ? [[row.id, row.confirmedAt] as const] : [])
    : collections?.confirmations.map(row => [row.id, row.confirmed_at] as const));
  function register(doc: FeeDocument, recheck = false) {
    const settle = doc.status === "AVAILABLE";
    const action = recheck ? "RECHECK" : settle ? "SETTLE" : "CORRECT";
    const label = `${doc.studentLabel}，${doc.period}，${doc.title}，¥${((doc.amountMinor ?? 0) / 100).toFixed(2)}`;
    let reason: string | undefined;
    if (action !== "SETTLE") {
      const prompt = recheck ? "账单已过期。请根据家长原反馈核实全款已到账，填写重新结清原因。"
        : "更正结清登记后，本笔恢复为待核对。不会发起退款。请填写更正原因。";
      const answer = window.prompt(`${prompt}\n${label}\n最多 120 字，勿填联系方式`);
      if (answer === null) return;
      reason = answer.trim();
      if (!parseFeeRegistration({ action, expected_version: doc.version, reason })) {
        setMessage("请填写 1 至 120 字的核对原因。");
        return;
      }
    }
    if (settle && !window.confirm(`${label}\n请核实线下已收到全款，再登记结清。确认已核实？`)) return;
    void save(current => current.register(doc.id, { expected_version: doc.version, action, ...(reason ? { reason } : {}) }),
      recheck ? "已根据原反馈和线下复核重新登记结清。" :
        settle ? "已登记全额结清。" : "已更正登记，原记录已保留。仅在账单有效期内，家长可以重新反馈付款。");
  }
  function pager(key: "documents" | "rows") {
    if (!paging) return null;
    const total = key === "documents" ? paging.documentsTotal : paging.studentsTotal;
    const page = query[key], pages = feePageCount(total);
    const label = key === "documents" ? "费用记录" : "学生";
    return <div className={styles.pages}>
      <span>{label}共 {total} 条{pages > 1 ? ` · 第 ${page} / ${pages} 页` : ""}</span>
      {pages > 1 ? <>
        <button className={styles.secondaryButton} type="button" disabled={busy || loading || page === 1}
          onClick={() => void reload(undefined, { ...query, [key]: page - 1 })}>{label}上一页</button>
        <button className={styles.secondaryButton} type="button" disabled={busy || loading || page === pages}
          onClick={() => void reload(undefined, { ...query, [key]: page + 1 })}>{label}下一页</button>
      </> : null}
    </div>;
  }
  return (
    <section className={styles.page} aria-labelledby="fees-title" data-fees-state={state}>
      <header className={styles.header} data-page-hero>
        <div>

          <h1 id="fees-title">费用管理</h1>
          <p>发布当前校区的费用和收款码，查看家长提交的付款确认。</p>
        </div>
        <button className={styles.secondaryButton} disabled={busy || loading} onClick={() => { if (!writing.current) void reload(); }} type="button">
          刷新列表
        </button>
      </header>

      <p className={styles.notice} role="status" aria-live="polite">{message}</p>

      {state === "READY" ? (
        <>
          <section className={styles.card} aria-labelledby="fee-create-title">
            <h2 id="fee-create-title">新增费用资料</h2>
            {canIssue ? <p>可以向一名学生录入费用，也可以按班级和学生批量发布。</p>
            : <p role="alert">收款信息暂时无法读取，已暂停发布。请刷新列表后重试。</p>}
            {paging ? <form className={styles.form} role="search" onSubmit={event => {
              event.preventDefault();
              if (!busy && !loading) void reload("已筛选学生。", { ...query, rows: 1, name: search.trim(), classroom: filter });
            }}>
              <label>查找学生<input type="search" placeholder="输入学生姓名" value={search} maxLength={80}
                onChange={event => setSearch(event.target.value)} /></label>
              <label>筛选班级<select value={filter} onChange={event => setFilter(event.target.value)}>
                <option value="">全部班级</option>
                {collections?.classes.map(cls => <option key={cls.ref} value={cls.ref}>{cls.label}</option>)}
              </select></label>
              <div className={styles.pages}>
                <button type="submit" disabled={busy || loading} className={styles.secondaryButton}>查找</button>
                <button type="button" disabled={busy || loading} className={styles.secondaryButton}
                  onClick={() => { setFilter(""); setSearch(""); void reload(undefined, { ...initialView, documents: query.documents }); }}>清除筛选</button>
              </div>
              {pager("rows")}
            </form> : null}
            <form className={styles.form} key={paging?.campus} onSubmit={(event) => void submit(event)}>

              {collections ? <label className={styles.fullWidth}>
                发布范围
                <select value={group ? "GROUP" : "SINGLE"} onChange={event => {
                  const multiple = event.target.value === "GROUP";
                  resetSelection();
                  setGroup(multiple);
                  if (multiple && documentType === "AGREEMENT") setDocumentType("BILL");
                }}>
                  <option value="SINGLE">单名学生</option>
                  <option value="GROUP">群收费</option>
                </select>
              </label> : null}
              {group ? <>
                <fieldset className={styles.recipientChoices}>
                  <legend>按班级选择</legend>
                  {collections?.classes.length ? collections.classes.map(cls =>
                    <label key={cls.ref}><input type="checkbox" name="class_refs" value={cls.ref} checked={groups.includes(cls.ref)}
                      onChange={event => setGroups(event.target.checked ? [...groups, cls.ref] : groups.filter(ref => ref !== cls.ref))} />{cls.label}（{cls.count} 人）</label>
                  ) : <p>当前校区没有可选班级。</p>}
                </fieldset>
                <fieldset className={styles.recipientChoices}>
                  <legend>按学生选择</legend>
                  {snapshot.students.map(student =>
                    <label key={student.id}><input type="checkbox" name="student_ids" value={student.id} checked={recipients.some(r => r.id === student.id)}
                      onChange={event => setRecipients(event.target.checked ? [...recipients, { ...student,
                        ref: paging?.classes.find(r => r.id === student.id)?.ref ?? "" }] : recipients.filter(r => r.id !== student.id))} />{student.label}</label>
                  )}
                </fieldset>
              </> : <label>
                学生
                <select name="student_id" required value={single?.id ?? ""}
                  onChange={event => setSingle(snapshot.students.find(student => student.id === event.target.value))}>
                  {single && !snapshot.students.some(student => student.id === single.id)
                    ? <option value={single.id}>{single.label}（已选）</option> : null}
                  <option value="">请选择</option>
                  {snapshot.students.map((student) => (
                    <option key={student.id} value={student.id}>{student.label}</option>
                  ))}
                </select>
              </label>}
              <label>
                资料类型
                <select
                  name="document_type"
                  required
                  value={documentType}
                  onChange={(event) =>
                    setDocumentType(event.target.value as "FEE_ITEM" | "BILL" | "AGREEMENT")
                  }
                >
                  <option value="FEE_ITEM">收费项目</option>
                  <option value="BILL">账单</option>
                  {group ? null : <option value="AGREEMENT">协议资料</option>}
                </select>
              </label>
              <label>
                标题
                <input name="title" maxLength={120} required />
              </label>
              <label>
                所属月份
                <input name="period" type="month" required />
              </label>
              <label>
                {documentType === "AGREEMENT" ? "金额（协议不单列）" : "金额（元）"}
                <input
                  name="amount"
                  type="number"
                  min="0"
                  step="0.01"
                  required={documentType !== "AGREEMENT"}
                  disabled={documentType === "AGREEMENT"}
                />
              </label>
              <label>
                开始日期
                <input name="valid_from" type="date" required />
              </label>
              <label>
                结束日期
                <input name="valid_to" type="date" required />
              </label>
              <label className={styles.fullWidth}>
                给家长看的说明
                <textarea name="summary" maxLength={500} required rows={3} />
              </label>
              {collections && documentType !== "AGREEMENT" ? <label className={styles.fullWidth}>
                校区收款码（选填）
                <input name="qr_image" type="file" accept="image/png,image/jpeg" />
                <span>PNG 或 JPG，最大 64 KB。请使用本校区正式收款码并核对收款方。</span>
              </label> : null}
              <div className={styles.fullWidth} aria-live="polite">
                {group ? <>
                  已选 {groups.length} 个班、{recipients.length} 名学生，去重后共 {targetCount} 人。
                  {groups.length || recipients.length ? <button type="button" onClick={resetSelection} className={styles.secondaryButton}>清空已选</button> : null}
                  <p>{activeClasses.map(c => c.label).join("、")}</p>
                  {recipients.map(student => <button type="button" key={student.id} className={styles.secondaryButton}
                    onClick={() => setRecipients(recipients.filter(r => r.id !== student.id))}>{student.label} · 移除单选</button>)}
                </> : single ? <strong>请核对学生 · {single.label}</strong> : null}
                {targetCount > FEE_COLLECTION_LIMIT ? <p>一次最多发给 200 名学生，请分批选择。</p> : null}
              </div>
              <button className={styles.primaryButton} disabled={busy || changingView || !canIssue || targetCount === 0 || targetCount > FEE_COLLECTION_LIMIT} type="submit">
                {busy ? "正在保存…" : "保存并供家长查看"}
              </button>
            </form>
          </section>

          <section className={styles.card} aria-labelledby="fee-list-title">
            <h2 id="fee-list-title">当前校区记录</h2>
            {pager("documents")}
            {snapshot.documents.length === 0 ? (
              <p>还没有费用资料。</p>
            ) : (
              <div className={styles.list}>
                {snapshot.documents.map((document) => (
                  <article className={styles.row} key={document.id} data-fee-document>
                    <div>
                      <h3>{document.title}</h3>
                      <p>{document.studentLabel} · {document.period} · {reports.get(document.id)?.priorConfirmedAt ? "已过期，待复核" : STATUS[document.status] ?? "状态未知"}</p>
                      <p>{document.amountMinor === null ? "未单列金额" : `¥${(document.amountMinor / 100).toFixed(2)}`}</p>
                      {document.status === "AVAILABLE" && confirmed.has(document.id) ? <p className={styles.confirmed}>
                        家长已确认，待机构核对 · <time dateTime={confirmed.get(document.id)}>{new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Shanghai" }).format(new Date(confirmed.get(document.id)!))}</time>
                      </p> : null}
                      <p>有效期 {document.validFrom} 至 {document.validTo}</p>
                      {reports.get(document.id)?.history.map(event => <p key={event.version}>
                        {event.action === "SETTLED" ? event.reason ? "复核后重新结清" : "已核对结清" : "更正登记"} · {when(event.at)} · {event.actor}
                        {event.reason ? ` · ${event.reason}` : ""}
                      </p>)}
                      {paging && document.status === "AVAILABLE" && confirmed.has(document.id)
                        ? <button type="button" disabled={busy || loading} className={styles.primaryButton}
                            onClick={() => register(document)}>核实并登记结清</button> : null}
                      {reports.get(document.id)?.priorConfirmedAt ? <>
                        <p>已过期 · 家长原反馈 {when(reports.get(document.id)!.priorConfirmedAt!)}。请线下核对，家长无需再次付款。</p>
                        <button type="button" disabled={busy || loading} className={styles.primaryButton}
                          onClick={() => register(document, true)}>复核并重新登记结清</button>
                      </> : null}
                      {document.status === "PAID" && reports.get(document.id)?.history.at(-1)?.action === "SETTLED"
                        ? <button type="button" disabled={busy || loading} className={styles.secondaryButton}
                            onClick={() => register(document)}>更正结清登记</button> : null}
                    </div>
                    {document.status === "AVAILABLE" ? (
                      <button data-action-kind="danger"
                        className={styles.secondaryButton}
                        disabled={busy || changingView}
                        onClick={() => void revoke(document.id, document.version)}
                        type="button"
                      >
                        撤回
                      </button>
                    ) : null}
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      ) : state === "AUTH" ? (
        <section className={styles.card} role="alert">
          <h2>请重新登录后管理费用</h2>
          <a href="/admin/login?next=%2Fadmin%2Ffees">使用机构账号登录</a>
        </section>
      ) : state === "DENIED" ? (
        <section className={styles.card} role="alert"><h2>暂不能管理费用</h2><p>{message}</p></section>
      ) : (
        <section className={styles.card} role={state === "ERROR" ? "alert" : undefined}>
          <h2>{state === "LOADING" ? "正在读取" : "费用服务暂不可用"}</h2>
          <p>{message}</p>
        </section>
      )}
    </section>
  );
}
