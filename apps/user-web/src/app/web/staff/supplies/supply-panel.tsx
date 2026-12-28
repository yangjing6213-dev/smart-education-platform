"use client";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import {
  MAX_SUPPLY_PURCHASE_CENTS,
  purchaseCents, sameSupplyDraft, supplyCostLabel,
  SHARED_SUPPLY_LABEL,
  SUPPLY_PURPOSE_LABELS,
  SUPPLY_STATUS_LABELS,
  SUPPLY_ACTION_LABELS,
  parseSupplyProjection,
  parseSupplyDraft,
  validSupplyOption,
  supplyItemLabel,
  type SupplyAction,
  type SupplyDraft,
  type SupplyProjection,
  type SupplyView,
} from "../../../../../../../packages/contracts/src/supply-workflow";
import { SupplyChoices } from "./supply-choices";
import styles from "./supply-panel.module.css";

const blank: SupplyDraft = {
  classRef: "",
  catalog: "STATIONERY_SET",
  quantity: 1,
  purpose: "CLASS_ACTIVITY",
};
function initialDraft(data: SupplyProjection): SupplyDraft {
  return data.classes.length ? { ...blank, classRef: data.classes[0]! }
    : { ...blank, campusShared: true, classRef: SHARED_SUPPLY_LABEL };
}
export function WebsiteSupplyPanel({ admin = false }: { admin?: boolean }) {
  const [amount, setAmount] = useState("");
  const cents = purchaseCents(amount);
  const validAmount = !amount.trim() || cents !== undefined;
  const [scope, setScope] = useState("");
  const [history, setHistory] = useState(false);
  const [data, setData] = useState<SupplyProjection | null>(null),
    [message, setMessage] = useState("正在读取物资申请…"),
    [busy, setBusy] = useState(false),
    [login, setLogin] = useState(false);
  const [draft, setDraft] = useState<SupplyDraft>(blank),
    [editing, setEditing] = useState<SupplyView | null>(null),
    [checks, setChecks] = useState<Record<string, boolean>>({}),
    [saveChecked, setSaveChecked] = useState(false);
  const alive = useRef(false),
    inFlight = useRef(false),
    id = useId(),
    base = admin ? "/api/admin/supply-requests" : "/api-local/staff/supply-requests";
  const request = useCallback(
    async (path = "", body?: unknown, signal?: AbortSignal): Promise<SupplyProjection> => {
      const response = await fetch(base + path, {
        method: body ? "POST" : "GET",
        cache: "no-store",
        credentials: "same-origin",
        ...(signal ? { signal } : {}),
        ...(body
          ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }
          : {}),
      });
      if (!response.ok) {
        if (alive.current) setLogin(response.status === 401);
        if (alive.current && (response.status === 401 || response.status === 403)) setData(null);
        throw new Error(
          response.status === 401
            ? "登录已过期，请重新登录。"
            : response.status === 403
              ? "当前账号没有物资操作权限。"
              : response.status === 409
                ? "申请已更新或已有相同待办，请刷新后核对。"
                : "物资申请暂时无法处理，请稍后重试。",
        );
      }
      const value: unknown = await response.json();
      const payload =
        typeof value === "object" && value !== null && "data" in value ? value.data : undefined;
      const parsed = parseSupplyProjection(
        body ? { records: [payload], classes: [], canCreate: !admin, canReview: admin } : payload,
      );
      if (!parsed || parsed.canCreate === admin || parsed.canReview !== admin)
        throw new Error("物资记录无法核对，请刷新后重试。");
      if (!body && !admin && alive.current && !signal?.aborted)
        setScope(response.headers.get("x-supply-preferences") ?? "");
      return parsed;
    },
    [base, admin],
  );
  useEffect(() => {
    alive.current = true;
    const abort = new AbortController();
    void request("", undefined, abort.signal)
      .then((value) => {
        if (alive.current) {
          setData(value);
          setMessage("");
          setDraft(initialDraft(value));
          setAmount("");
        }
      })
      .catch((error) => {
        if (!abort.signal.aborted && alive.current)
          setMessage(error instanceof Error ? error.message : "暂时无法读取。");
      });
    return () => {
      alive.current = false;
      abort.abort();
    };
  }, [request]);
  async function refresh() {
    if (inFlight.current) return;
    if (editing && !window.confirm("重新读取会放弃未保存的修改，继续吗？")) return;
    inFlight.current = true;
    setBusy(true);
    setData(null);
    setChecks({});
    setEditing(null);
    setSaveChecked(false);
    try {
      const value = await request();
      if (alive.current) {
        setData(value);
        setDraft(initialDraft(value));
          setAmount("");
        setMessage("");
      }
    } catch (error) {
      if (alive.current) setMessage(error instanceof Error ? error.message : "暂时无法读取。");
    } finally {
      inFlight.current = false;
      if (alive.current) setBusy(false);
    }
  }
  async function mutate(
    path: string,
    body: unknown,
    expected: { id?: string; version: number; status: SupplyView["status"]; draft?: SupplyDraft; send?: boolean },
  ) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const result = await request(path, body),
        row = result.records[0];
      if (
        !row ||
        row.version !== expected.version ||
        row.status !== expected.status ||
        (expected.id && row.id !== expected.id) || (expected.draft && !sameSupplyDraft(row, expected.draft))
      )
        throw new Error("保存回执不匹配，请刷新核对。");
      if (!alive.current) return;
      if (expected.send) {
        setEditing(row);
        setData(current => current && { ...current, records: current.records.map(old => old.id === row.id ? row : old) });
        const submitted = (await request("/" + row.id + "/command", { version: row.version, action: "SUBMIT" })).records[0];
        if (!submitted || submitted.id !== row.id || submitted.version !== row.version + 1 ||
            submitted.status !== "SUBMITTED" || !sameSupplyDraft(row, submitted))
          throw new Error("送审回执不匹配，请刷新核对。");
      }
      const value = await request();
      if (!alive.current) return;
      setData(value);
      setDraft(initialDraft(value));
          setAmount("");
      setEditing(null);
      setChecks({});
      setSaveChecked(false);
      setMessage("操作已保存，列表已更新。");
    } catch (error) {
      if (alive.current) {
        if (!expected.draft) setData(null);
        setChecks({});
        setSaveChecked(false);
        setMessage(error instanceof Error ? error.message : "操作未完成，请刷新确认。");
      }
    } finally {
      inFlight.current = false;
      if (alive.current) setBusy(false);
    }
  }
  const input = validAmount ? parseSupplyDraft({
    ...draft, ...(draft.catalog === "CUSTOM" ? { customName: draft.customName.trim() } : {}),
    ...(cents !== undefined ? { purchaseAmountCents: cents } : {}),
  }) : null;
  const canSave = !busy && saveChecked && !!input;
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave || !data?.canCreate || !input || inFlight.current) return;
    const send = !!editing && (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "send";
    if (send && !window.confirm(["确认保存并送审以下申请？", input.classRef, supplyItemLabel(input) + " · " + input.quantity + " 份",
      "采购金额：" + supplyCostLabel(cents), "用途：" + (input.customPurpose || SUPPLY_PURPOSE_LABELS[input.purpose])].join("\n"))) return;
    void mutate(
      editing ? "/" + editing.id + "/edit" : "",
      editing
        ? {
            version: editing.version,
            catalog: input.catalog,
            ...(input.catalog === "CUSTOM" ? { customName: input.customName } : {}),
            purchaseAmountCents: cents ?? null,
            quantity: input.quantity,
            purpose: input.purpose,
            ...(input.customPurpose && { customPurpose: input.customPurpose }),
          }
        : input,
      {
        ...(editing ? { id: editing.id } : {}),
        version: editing ? editing.version + 1 : 1,
        status: "DRAFT", draft: input, send,
      },
    );
  }
  function command(row: SupplyView, action: SupplyAction) {
    if (editing || !checks[row.id] || busy) return;
    const statuses = {
      SUBMIT: "SUBMITTED",
      CANCEL: "CANCELLED",
      CLAIM: "CLAIMED",
      CONFIRM: "READY",
      RETURN: "RETURNED",
      OUT_OF_STOCK: "OUT_OF_STOCK",
    } as const;
    void mutate(
      "/" + row.id + (admin ? "/review" : "/command"),
      { version: row.version, action },
      { id: row.id, version: row.version + 1, status: statuses[action] },
    );
  }
  return (
    <section className={styles.panel} aria-labelledby={id + "-title"} data-supply-panel>
      <header className={styles.heading} data-page-hero>
        <h1 id={id + "-title"}>{admin ? "物资申请审核" : "物资申请"}</h1>
        <p>
          {admin
            ? "核对当前校区申请，选择通过、不通过或退回修改。"
            : "为负责班级或校区申请物资，审核通过后由申请老师确认领取。"}
        </p>
      </header>
      <div className={styles.toolbar}>
        <button type="button" disabled={busy} onClick={() => void refresh()}>
          刷新物资申请
        </button>
      </div>
      <p className={styles.message} role="status" aria-live="polite">
        {message}
      </p>
      {login ? <a className="workspace-button" href="/web/login">登录</a> : null}
      {data?.canCreate ? (
        <form className={styles.card} onSubmit={save}>
          <h2>{editing ? "修改物资申请" : "新增物资申请"}</h2>
          <fieldset className={styles.fields} aria-label="物资申请明细" disabled={busy}>
            <label>
              <span id={id + "-class"}>班级</span>
              <select
                aria-labelledby={id + "-class"}
                value={draft.campusShared ? "" : draft.classRef}
                disabled={!!editing || busy}
                onChange={(event) => {
                  const classRef = event.target.value;
                  const next = { ...draft, classRef: classRef || SHARED_SUPPLY_LABEL };
                  if (classRef) delete next.campusShared;
                  else next.campusShared = true;
                  setDraft(next);
                  setSaveChecked(false);
                }}
              >
                {data.classes.map((name) => (
                  <option key={name} value={name}>
                    {name === SHARED_SUPPLY_LABEL ? name + "（班级）" : name}
                  </option>
                ))}
                <option value="" data-choice-valid="true">{SHARED_SUPPLY_LABEL}</option>
              </select>
            </label>
            <SupplyChoices key={scope + "-catalog"} kind="catalog" scope={scope} disabled={busy}
              value={draft.catalog} selectedName={draft.catalog === "CUSTOM" ? draft.customName : ""}
              onChange={(catalog, name) => {
                const common = { classRef: draft.classRef, quantity: draft.quantity, purpose: draft.purpose,
                  ...(draft.campusShared && { campusShared: true as const }),
                  ...(draft.customPurpose && { customPurpose: draft.customPurpose }) };
                setDraft(catalog === "CUSTOM" ? { ...common, catalog, customName: name ?? "" } : { ...common, catalog });
                setSaveChecked(false);
              }} />
            {draft.catalog === "CUSTOM" ? (
              <label>
                <span>自定义物资名称（1至80字）</span>
                <input aria-label="自定义物资名称" maxLength={80} required value={draft.customName}
                  onChange={(e) => { setDraft({ ...draft, customName: e.target.value }); setSaveChecked(false); }} />
                {draft.customName && !validSupplyOption(draft.customName.trim(), "catalog") &&
                  <small role="alert">请输入有效名称，不能与内置选项重名。</small>}
              </label>
            ) : null}
            <label>
              <span>数量（份）</span>
              <input
                type="number"
                min={1}
                max={20}
                step={1}
                required
                value={draft.quantity}
                onChange={(e) => {
                  setDraft({ ...draft, quantity: e.target.valueAsNumber });
                  setSaveChecked(false);
                }}
              />
            </label>
            <label>采购金额（元） · 选填，留空待核价
              <input name="purchaseAmount" type="text" inputMode="decimal" placeholder="最多两位小数，0 表示免费" value={amount}
                aria-invalid={!validAmount} aria-describedby={id + "-cost"}
                onChange={e => { setAmount(e.currentTarget.value); setSaveChecked(false); }} />
            </label>
            <SupplyChoices key={scope + "-purpose"} kind="purpose" scope={scope} disabled={busy}
              value={draft.purpose} selectedName={draft.customPurpose ?? ""}
              onChange={(purpose, name) => {
                const next = { ...draft, purpose };
                if (name) next.customPurpose = name;
                else delete next.customPurpose;
                setDraft(next);
                setSaveChecked(false);
              }} />
          </fieldset>
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={saveChecked}
              disabled={busy}
              onChange={(e) => setSaveChecked(e.target.checked)}
            />
            我已核对申请内容
          </label>
          <p id={id + "-cost"} role="status">{validAmount ? "采购金额：" + supplyCostLabel(cents)
            : "请输入 0 至 " + (MAX_SUPPLY_PURCHASE_CENTS / 100).toFixed(2) + " 元，最多两位小数。"}</p>
          <div className={styles.actions}>
            {editing && <button type="submit" value="send" disabled={!canSave}>保存并送审</button>}
            <button type="submit" disabled={!canSave}>
              {editing ? "保存修改" : "保存草稿"}
            </button>
            {editing ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setEditing(null);
                  setDraft(initialDraft(data));
                  setAmount("");
                  setSaveChecked(false);
                }}
              >
                取消修改
              </button>
            ) : null}
          </div>
        </form>
      ) : null}
      {data ? (
        <div className={styles.records}>
          {!data.records.length ? (
            <p className={styles.card}>当前校区暂无{admin ? "待处理及历史" : "本人"}物资申请。</p>
          ) : null}
          {!admin && data.records.some(row => row.status === "CANCELLED") && (
            <button type="button" onClick={() => setHistory(!history)}>{history ? "收起取消记录" : "查看取消记录"}</button>
          )}
          {data.records.filter(row => admin || history || row.status !== "CANCELLED").map((row) => {
            const actions: SupplyAction[] = admin
              ? row.status === "SUBMITTED"
                ? ["CONFIRM", "RETURN", "OUT_OF_STOCK"]
                : []
              : row.status === "DRAFT"
                ? ["SUBMIT", "CANCEL"]
                : row.status === "RETURNED" || row.status === "SUBMITTED"
                  ? ["CANCEL"]
                  : row.status === "READY"
                    ? ["CLAIM"]
                    : [];
            return (
              <article className={styles.card} key={row.id} data-supply-request={row.id}>
                <div className={styles.rowHeading}>
                  <h2>{supplyItemLabel(row)}</h2>
                  <strong>{SUPPLY_STATUS_LABELS[row.status]}</strong>
                </div>
                <p>
                  {row.classRef === SHARED_SUPPLY_LABEL && !row.campusShared ? row.classRef + "（班级）" : row.classRef} · {row.quantity} 份 · {row.customPurpose ? row.customPurpose + "（" + SUPPLY_PURPOSE_LABELS[row.purpose] + "）" : SUPPLY_PURPOSE_LABELS[row.purpose]}
                </p>
                <p>
                  申请老师：{row.authorLabel} · 采购金额：{row.purchaseAmountCents != null && "¥"}{supplyCostLabel(row.purchaseAmountCents)}
                </p>
                {row.reviewerLabel ? <p>审核人：{row.reviewerLabel}</p> : null}
                {row.claimerLabel ? <p>领取人：{row.claimerLabel}</p> : null}
                {!admin && ["DRAFT", "RETURNED"].includes(row.status) ? (
                  <button
                    type="button"
                    disabled={busy || !!editing}
                    onClick={() => {
                      setEditing(row);
                      setChecks({});
                      document.querySelector("[data-supply-panel] form")?.scrollIntoView({ block: "start" });
                      const item = row.catalog === "CUSTOM" ? { catalog: row.catalog, customName: row.customName } : { catalog: row.catalog };
                      setAmount(typeof row.purchaseAmountCents === "number" ? (row.purchaseAmountCents / 100).toFixed(2) : "");
                      setDraft({
                        classRef: row.classRef,
                        ...(row.campusShared && { campusShared: true }),
                        ...(row.customPurpose && { customPurpose: row.customPurpose }),
                        ...item,
                        quantity: row.quantity,
                        purpose: row.purpose,
                      });
                      setSaveChecked(false);
                    }}
                  >
                    修改申请
                  </button>
                ) : null}
                {actions.length ? (
                  <>
                    <label className={styles.check}>
                      <input
                        type="checkbox"
                        checked={checks[row.id] ?? false}
                      disabled={busy || !!editing}
                        onChange={(e) => setChecks({ ...checks, [row.id]: e.target.checked })}
                      />
                      我已核对此申请及所选操作
                    </label>
                    <div className={styles.actions}>
                      {actions.map((action) => (
                        <button data-action-kind={action === "CANCEL" ? "danger" :
                            ["SUBMIT", "CONFIRM", "CLAIM"].includes(action) ? "primary" : "secondary"}
                          type="button"
                          key={action}
                        disabled={busy || !!editing || !checks[row.id]}
                          onClick={() => command(row, action)}
                        >
                          {action === "CANCEL" && row.status === "DRAFT" ? "删除草稿" : SUPPLY_ACTION_LABELS[action]}
                        </button>
                      ))}
                    </div>
                  </>
                ) : null}
              </article>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
