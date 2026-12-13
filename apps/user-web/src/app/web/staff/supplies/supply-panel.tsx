"use client";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import {
  SUPPLY_CATALOG_LABELS,
  SUPPLY_PURPOSE_LABELS,
  SUPPLY_STATUS_LABELS,
  SUPPLY_ACTION_LABELS,
  parseSupplyProjection,
  parseSupplyDraft,
  supplyItemLabel,
  type SupplyAction,
  type SupplyDraft,
  type SupplyProjection,
  type SupplyView,
} from "../../../../../../../packages/contracts/src/supply-workflow";
import styles from "./supply-panel.module.css";

const blank: SupplyDraft = {
  classRef: "",
  catalog: "STATIONERY_SET",
  quantity: 1,
  purpose: "CLASS_ACTIVITY",
};
export function WebsiteSupplyPanel({ admin = false }: { admin?: boolean }) {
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
          setDraft({ ...blank, classRef: value.classes[0] ?? "" });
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
        setDraft({ ...blank, classRef: value.classes[0] ?? "" });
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
    expected: { id?: string; version: number; status: SupplyView["status"] },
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
        (expected.id && row.id !== expected.id)
      )
        throw new Error("保存回执不匹配，请刷新核对。");
      if (!alive.current) return;
      const value = await request();
      if (!alive.current) return;
      setData(value);
      setDraft({ ...blank, classRef: value.classes[0] ?? "" });
      setEditing(null);
      setChecks({});
      setSaveChecked(false);
      setMessage("操作已保存，列表已更新。");
    } catch (error) {
      if (alive.current) {
        setData(null);
        setChecks({});
        setSaveChecked(false);
        setMessage(error instanceof Error ? error.message : "操作未完成，请刷新确认。");
      }
    } finally {
      inFlight.current = false;
      if (alive.current) setBusy(false);
    }
  }
  function save(event: FormEvent) {
    event.preventDefault();
    if (!saveChecked || !data?.canCreate || !draft.classRef || busy) return;
    const input = parseSupplyDraft(draft.catalog === "CUSTOM" ? { ...draft, customName: draft.customName.trim() } : draft);
    if (!input) return;
    void mutate(
      editing ? "/" + editing.id + "/edit" : "",
      editing
        ? {
            version: editing.version,
            catalog: input.catalog,
            ...(input.catalog === "CUSTOM" ? { customName: input.customName } : {}),
            quantity: input.quantity,
            purpose: input.purpose,
          }
        : input,
      {
        ...(editing ? { id: editing.id } : {}),
        version: editing ? editing.version + 1 : 1,
        status: "DRAFT",
      },
    );
  }
  function command(row: SupplyView, action: SupplyAction) {
    if (!checks[row.id] || busy) return;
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
            ? "查看当前校区申请，核对后人工确认、退回或标记缺货。"
            : "为负责班级申请物资，审核通过后由申请老师确认领取。"}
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
          <fieldset className={styles.fields} disabled={busy || !data.classes.length}>
            <legend className={styles.legend}>申请内容</legend>
            <label>
              <span id={id + "-class"}>班级</span>
              <select
                aria-labelledby={id + "-class"}
                value={draft.classRef}
                disabled={!!editing || busy}
                onChange={(e) => {
                  setDraft({ ...draft, classRef: e.target.value });
                  setSaveChecked(false);
                }}
              >
                <option value="">请选择班级</option>
                {data.classes.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span id={id + "-catalog"}>物资</span>
              <select
                aria-labelledby={id + "-catalog"}
                value={draft.catalog}
                onChange={(e) => {
                  const catalog = e.target.value as SupplyDraft["catalog"],
                    common = { classRef: draft.classRef, quantity: draft.quantity, purpose: draft.purpose };
                  setDraft(catalog === "CUSTOM" ? { ...common, catalog, customName: "" } : { ...common, catalog });
                  setSaveChecked(false);
                }}
              >
                {Object.entries(SUPPLY_CATALOG_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {draft.catalog === "CUSTOM" ? (
              <label>
                <span>自定义物资名称（1至80字）</span>
                <input aria-label="自定义物资名称" maxLength={80} required value={draft.customName}
                  onChange={(e) => { setDraft({ ...draft, customName: e.target.value }); setSaveChecked(false); }} />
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
            <label>
              <span id={id + "-purpose"}>用途</span>
              <select
                aria-labelledby={id + "-purpose"}
                value={draft.purpose}
                onChange={(e) => {
                  setDraft({ ...draft, purpose: e.target.value as SupplyDraft["purpose"] });
                  setSaveChecked(false);
                }}
              >
                {Object.entries(SUPPLY_PURPOSE_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </fieldset>
          {!data.classes.length ? <p>暂未分派有效班级，请联系机构管理员。</p> : null}
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={saveChecked}
              disabled={busy}
              onChange={(e) => setSaveChecked(e.target.checked)}
            />
            我已核对申请内容
          </label>
          <div className={styles.actions}>
            <button
              type="submit"
              disabled={
                busy ||
                !saveChecked ||
                !draft.classRef ||
                !data.classes.length ||
                !Number.isSafeInteger(draft.quantity) ||
                draft.quantity < 1 ||
                draft.quantity > 20 ||
                !parseSupplyDraft(draft.catalog === "CUSTOM" ? { ...draft, customName: draft.customName.trim() } : draft)
              }
            >
              {editing ? "保存修改" : "保存草稿"}
            </button>
            {editing ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setEditing(null);
                  setDraft({ ...blank, classRef: data.classes[0] ?? "" });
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
                  {row.classRef} · {row.quantity} 份 · {SUPPLY_PURPOSE_LABELS[row.purpose]}
                </p>
                <p>
                  申请老师：{row.authorLabel} · 版本 {row.version}
                </p>
                {row.reviewerLabel ? <p>审核人：{row.reviewerLabel}</p> : null}
                {row.claimerLabel ? <p>领取人：{row.claimerLabel}</p> : null}
                {!admin && ["DRAFT", "RETURNED"].includes(row.status) ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setEditing(row);
                      const item = row.catalog === "CUSTOM" ? { catalog: row.catalog, customName: row.customName } : { catalog: row.catalog };
                      setDraft({
                        classRef: row.classRef,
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
                        disabled={busy}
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
                          disabled={busy || !checks[row.id]}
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
