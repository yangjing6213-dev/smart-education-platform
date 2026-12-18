"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  encodePickupCredentialQr,
  withPickupQrQuietZone,
} from "../../../../../../../packages/contracts/src/credential-qr";
import {
  ParentPickupClient,
  type ParentPickupAuthorization,
  type ParentPickupCredential,
  type ParentPickupInput,
  type ParentPickupSnapshot,
} from "../../../../local-synthetic/parent-pickup";
import sharedStyles from "../binding/parent-binding-panel.module.css";
import styles from "../home/parent-home.module.css";
import pickupStyles from "./parent-pickup.module.css";

const initialSnapshot: ParentPickupSnapshot = {
  status: "CONNECTING",
  bindings: [],
  authorizations: [],
  records: [],
  credential: null,
  historyFrom: "",
  historyTo: "",
  message: "正在读取邀请账号可查看的接送资料…",
};
const initialInput: ParentPickupInput = {
  bindingId: "",
  recipient: "guardian-self",
  type: "TEMPORARY",
  startDate: "",
  endDate: "",
  startTime: "",
  endTime: "",
};
const dateTimeFields = [
  ["startDate", "开始日期", "date"],
  ["endDate", "结束日期", "date"],
  ["startTime", "开始时间", "time"],
  ["endTime", "结束时间", "time"],
] as const;

function authorizationLabel(row: ParentPickupAuthorization): string {
  if (row.status === "DRAFT") return "待确认";
  if (row.status === "REVOKED") return "已撤销";
  if (row.status === "COMPLETED") return "已完成";
  return row.currentlyValid ? "已生效" : "当前不在有效时段";
}

function CredentialCard({ credential, row, onHide }: {
  credential: ParentPickupCredential;
  row: ParentPickupAuthorization;
  onHide: () => void;
}) {
  const card = useRef<HTMLElement>(null);
  const matrix = useMemo(
    () => withPickupQrQuietZone(encodePickupCredentialQr(credential.value)),
    [credential.value],
  );
  const path = useMemo(() => matrix.map((line, y) =>
    line.map((dark, x) => dark ? `M${x} ${y}h1v1h-1z` : "").join(""),
  ).join(""), [matrix]);
  const [now, setNow] = useState(Date.now);
  const seconds = Math.ceil((Date.parse(credential.expiresAt) - now) / 1000);
  useEffect(() => {
    card.current?.focus({ preventScroll: true });
    card.current?.scrollIntoView({ block: "center" });
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  if (seconds <= 0) return null;
  return (
    <aside
      ref={card}
      className={pickupStyles.credential}
      data-parent-pickup-credential
      aria-label="现场接送凭证"
      tabIndex={-1}
    >
      <svg
        aria-label="接送二维码"
        role="img"
        className={pickupStyles.qr}
        viewBox={`0 0 ${matrix.length} ${matrix.length}`}
        shapeRendering="crispEdges"
      >
        <rect width={matrix.length} height={matrix.length} fill="white" />
        <path d={path} fill="black" />
      </svg>
      <div className={pickupStyles.instructions}>
        <h3>{row.studentLabel} · {row.recipientLabel}</h3>
        <p>
          <strong role="timer">剩余 {seconds} 秒</strong> · 北京时间{" "}
          <time dateTime={credential.expiresAt}>
            {new Date(credential.expiresAt).toLocaleTimeString("zh-CN", {
              timeZone: "Asia/Shanghai", hourCycle: "h23",
            })}
          </time>{" "}
          到期
        </p>
        <p>
          {row.recipient === "delegate"
            ? "核对代接人姓名和关系后，仅通过私聊把短时码发给指定代接人，请勿发到群聊。"
            : "请本人当面向老师出示二维码，请勿转发。"}
          核验后此码失效。重新生成会使原码失效。
        </p>
        <details>
          <summary>老师使用网页或无法扫码时，查看手输码</summary>
          <code>{credential.value}</code>
        </details>
        <button
          className={`${sharedStyles.secondaryButton} ${styles.actionButton}`}
          data-parent-pickup-hide-credential
          onClick={onHide}
          type="button"
        >
          隐藏现场凭证
        </button>
      </div>
    </aside>
  );
}

export function ParentPickupPanel() {
  const clientRef = useRef<{ client: ParentPickupClient; busy: boolean } | null>(null);
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [input, setInput] = useState(initialInput);
  const [editing, setEditing] = useState(false);
  const delegate = input.recipient === "delegate";

  useEffect(() => {
    const createConnection = () => {
      const client = new ParentPickupClient({ baseUrl: window.location.origin });
      const current = { client, busy: false };
      client.setCredentialExpiryListener(() => {
        if (clientRef.current === current) setSnapshot({ ...client.snapshot, credential: null });
      });
      return current;
    };
    const current = createConnection();
    current.busy = true;
    clientRef.current = current;
    void current.client.connect().then(() => {
      if (clientRef.current !== current) return;
      current.busy = false;
      setSnapshot({ ...current.client.snapshot, credential: null });
    });

    const hide = () => {
      const previous = clientRef.current;
      if (!previous) return;
      clientRef.current = null;
      previous.client.setCredentialExpiryListener(null);
      previous.client.disconnect();
      clientRef.current = createConnection();
      setInput(initialInput);
      setEditing(false);
      setSnapshot({
        ...initialSnapshot,
        status: "IDLE",
        message: "接送资料与临时凭证已隐藏，请重新读取后查看。",
      });
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") hide();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", hide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", hide);
      const active = clientRef.current;
      clientRef.current = null;
      active?.client.setCredentialExpiryListener(null);
      active?.client.disconnect();
    };
  }, []);

  const perform = async (
    action: (client: ParentPickupClient) => Promise<void>,
    credentialFor?: string,
  ) => {
    const current = clientRef.current;
    if (!current || current.busy) return;
    current.busy = true;
    setSnapshot({ ...initialSnapshot, status: "BUSY", message: "正在更新接送安排…" });
    try {
      await action(current.client);
      if (clientRef.current === current) {
        const next = current.client.snapshot;
        if (next.status !== "READY" || next.credential) {
          setEditing(false);
          setInput((previous) => ({
            ...initialInput,
            bindingId: next.authorizations.find((row) => row.id === next.credential?.authorizationId)?.bindingId
              ?? previous.bindingId,
          }));
        }
        setSnapshot({
          ...next,
          credential:
            next.status === "READY" &&
            (credentialFor === "self" || next.credential?.authorizationId === credentialFor)
              ? next.credential
              : null,
        });
      }
    } catch {
      if (clientRef.current !== current) return;
      current.client.setCredentialExpiryListener(null);
      current.client.disconnect();
      current.client.setCredentialExpiryListener(() => {
        if (clientRef.current === current)
          setSnapshot({ ...current.client.snapshot, credential: null });
      });
      setSnapshot({
        ...initialSnapshot,
        status: "ERROR",
        message: "接送资料暂不可用，请检查邀请账号或稍后重试。",
      });
    } finally {
      if (clientRef.current === current) current.busy = false;
    }
  };

  const updateInput = <Field extends keyof ParentPickupInput>(
    field: Field,
    value: ParentPickupInput[Field],
  ) => setInput((current) => ({ ...current, [field]: value }));

  const filterHistory = (from: string, to: string) => {
    const current = clientRef.current;
    if (!current || current.busy || current.client.snapshot.status !== "READY") return;
    current.client.setHistoryFilter(from, to);
    setSnapshot({ ...current.client.snapshot, credential: null });
  };
  const busy = snapshot.status === "CONNECTING" || snapshot.status === "BUSY";
  const reconnect = snapshot.status === "ERROR" || snapshot.status === "IDLE";
  const binding = input.bindingId
    ? snapshot.bindings.find((entry) => entry.id === input.bindingId)
    : snapshot.bindings[0];
  const bindingId = binding?.id ?? "";
  const recipient = binding?.recipientLabel?.trim();
  const canUse = (row: ParentPickupAuthorization) =>
    (row.recipient === "guardian-self" || row.recipient === "delegate") &&
    snapshot.bindings.some((entry) => entry.id === row.bindingId && !!entry.recipientLabel?.trim());
  const authorizations = snapshot.authorizations.filter((row) => row.bindingId === bindingId);
  const issued = authorizations.find((row) => row.id === snapshot.credential?.authorizationId);
  const startSchedule = (recipient: "guardian-self" | "delegate") => {
    if (editing && input.recipient === recipient) {
      setEditing(false);
      setInput({ ...initialInput, bindingId });
      return;
    }
    setInput({
      ...initialInput,
      bindingId,
      recipient,
      startDate: new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10),
    });
    setEditing(true);
    if (snapshot.credential) void perform((client) => client.refresh());
  };
  const records = snapshot.records.filter(
    (record) =>
      (!snapshot.historyFrom || record.date >= snapshot.historyFrom) &&
      (!snapshot.historyTo || record.date <= snapshot.historyTo),
  );

  return (
    <section
      aria-labelledby="parent-pickup-title"
      aria-busy={busy}
      className={styles.panel}
      data-testid="parent-pickup-panel"
      data-parent-pickup-state={snapshot.status}
    >
      <div className={styles.sectionHeading}>
        <p className={styles.kicker}>邀请账号 · 已审核关系</p>
        <h2 id="parent-pickup-title">接送授权与记录</h2>
        <p>本人接送可直接出示接送码。委托他人时，请先设置代接人和接送时段。</p>
      </div>
      <div className={styles.toolbar}>
        <p className={styles.status} role="status" aria-live="polite">
          {snapshot.message}
        </p>
        <button
          className={`${sharedStyles.secondaryButton} ${styles.actionButton}`}
          data-parent-pickup-refresh
          disabled={busy}
          onClick={() =>
            void perform((client) =>
              client.snapshot.status === "READY" ? client.refresh() : client.connect(),
            )
          }
          type="button"
        >
          {busy ? "正在更新…" : reconnect ? "重新连接" : "刷新接送记录"}
        </button>
      </div>

      {snapshot.status === "ERROR" ? (
        <div className={styles.stateCard} role="alert">
          <h3>暂时无法查看接送资料</h3>
          <p>之前显示的安排、凭证和历史已清除。请重新读取当前账号可查看的内容。</p>
        </div>
      ) : snapshot.status === "IDLE" ? (
        <div className={styles.stateCard}>
          <h3>接送资料已隐藏</h3>
          <p>重新读取后可继续查看；如需现场凭证，请重新生成。</p>
        </div>
      ) : snapshot.status !== "READY" ? (
        <p className={styles.stateCard}>正在读取当前可查看的接送资料…</p>
      ) : snapshot.bindings.length === 0 ? (
        <div className={styles.stateCard}>
          <h3>尚无已审核的孩子关系</h3>
          <p>关系审核通过后，才能新增接送授权或查看接送历史。</p>
          <a className={sharedStyles.backLink} href="/web/parent/binding">
            查看关系绑定与授权
          </a>
        </div>
      ) : (
        <>
          <section className={styles.recordCard} aria-label="接送方式">
            <div className={pickupStyles.fields}>
              <label>
                孩子
                <select
                  name="bindingId"
                  onChange={(event) => {
                    setEditing(false);
                    setInput({ ...initialInput, bindingId: event.currentTarget.value });
                    if (snapshot.credential) void perform((client) => client.refresh());
                  }}
                  required
                  value={bindingId}
                >
                  {!bindingId && <option value="">请重新选择孩子</option>}
                  {snapshot.bindings.map((binding) => (
                    <option key={binding.id} value={binding.id}>
                      {binding.studentLabel} · {binding.classLabel}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                家长本人
                <input name="recipient" value={recipient ?? ""} readOnly placeholder="暂未核准" />
              </label>
              {!recipient && <p role="status">当前关系没有已核准的接送人，请联系校区核实。</p>}
            </div>
            <div className={pickupStyles.actions}>
              <button
                type="button"
                className={`${sharedStyles.primaryButton} ${styles.actionButton}`}
                data-parent-pickup-self
                disabled={busy || !recipient || !bindingId}
                onClick={() => void perform((client) => client.issueSelfCredential(bindingId), "self")}
              >
                本人接送，生成二维码
              </button>
              <button
                type="button"
                className={`${sharedStyles.secondaryButton} ${styles.actionButton}`}
                data-parent-pickup-delegate
                aria-expanded={editing && delegate}
                disabled={busy || !recipient || !bindingId}
                onClick={() => startSchedule("delegate")}
              >
                委托他人接送
              </button>
              <button
                type="button"
                className={`${sharedStyles.secondaryButton} ${styles.actionButton}`}
                data-parent-pickup-schedule
                aria-expanded={editing && !delegate}
                disabled={busy || !recipient || !bindingId}
                onClick={() => startSchedule("guardian-self")}
              >
                预先安排本人接送
              </button>
            </div>
          </section>

          {snapshot.credential && issued && (
            <CredentialCard
              credential={snapshot.credential}
              row={issued}
              onHide={() => void perform((client) => client.refresh())}
            />
          )}

          {editing && (
            <form
              className={`${styles.recordCard} ${pickupStyles.form}`}
              data-parent-pickup-form
              autoComplete="off"
              onSubmit={(event) => {
                event.preventDefault();
                if (!recipient || !bindingId || busy) return;
                void perform(async (client) => {
                  await client.create({
                    ...input, bindingId, endDate: delegate ? input.startDate : input.endDate,
                  });
                  if (clientRef.current?.client === client && client.snapshot.status === "READY" &&
                      client.snapshot.authorizations.some((row) => row.status === "DRAFT" &&
                        row.bindingId === bindingId && !authorizations.some((entry) => entry.id === row.id))) {
                    setEditing(false);
                    setInput({ ...initialInput, bindingId });
                  }
                });
              }}
            >
              <div className={styles.recordHeading}>
                <h3>{delegate ? "临时代接授权" : "新增接送安排"}</h3>
              </div>
              <p className={styles.recordMeta}>
                {delegate
                  ? "请选择今天或未来 90 天内的一天（北京时间）。保存后请在下方确认接送授权，到时再生成现场凭证。"
                  : "临时授权的开始和结束须在同一天，常用授权最长 90 天。跨日授权在起止时间之间连续有效，均为北京时间。"}
              </p>
              <div className={pickupStyles.fields}>
                {delegate ? (
                  <>
                    <label>
                      代接人姓名
                      <input
                        name="delegateName"
                        required
                        minLength={2}
                        maxLength={20}
                        onChange={(event) => updateInput("delegateName", event.currentTarget.value)}
                        value={input.delegateName ?? ""}
                      />
                    </label>
                    <label>
                      与孩子的关系
                      <input
                        name="delegateRelation"
                        required
                        minLength={2}
                        maxLength={10}
                        placeholder="例如外婆、舅舅"
                        onChange={(event) => updateInput("delegateRelation", event.currentTarget.value)}
                        value={input.delegateRelation ?? ""}
                      />
                    </label>
                  </>
                ) : (
                  <label>
                    授权类型
                    <select
                      name="type"
                      onChange={(event) =>
                        updateInput("type", event.currentTarget.value as ParentPickupInput["type"])
                      }
                      required
                      value={input.type}
                    >
                      <option value="TEMPORARY">临时授权</option>
                      <option value="REGULAR">常用授权</option>
                    </select>
                  </label>
                )}
                {dateTimeFields.map(([field, label, type]) => delegate && field === "endDate" ? null : (
                  <label key={field}>
                    {delegate && field === "startDate" ? "代接日期" : label}
                    <input
                      name={field}
                      onChange={(event) => updateInput(field, event.currentTarget.value)}
                      required
                      type={type}
                      value={input[field]}
                    />
                  </label>
                ))}
              </div>
              <div className={pickupStyles.actions}>
                <button
                  className={`${sharedStyles.primaryButton} ${styles.actionButton}`}
                  disabled={busy || !recipient || !bindingId}
                  type="submit"
                >
                  {delegate ? "保存临时授权" : "保存接送安排"}
                </button>
                <button
                  className={`${sharedStyles.secondaryButton} ${styles.actionButton}`}
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setInput({ ...initialInput, bindingId });
                  }}
                >
                  取消
                </button>
              </div>
            </form>
          )}

          <section aria-label="接送授权" className={styles.recordList}>
            {authorizations.length === 0 ? (
              <p className={styles.stateCard}>当前没有接送授权。</p>
            ) : (
              authorizations.map((row) => (
                <article
                  className={styles.recordCard}
                  data-parent-pickup-authorization
                  data-pickup-recipient={row.recipient}
                  data-pickup-status={row.status}
                  data-pickup-type={row.type}
                  data-pickup-valid={row.currentlyValid}
                  key={row.id}
                >
                  <div className={styles.recordHeading}>
                    <h3>
                      {row.studentLabel} · {row.recipientLabel}
                    </h3>
                    <span className={styles.receipt}>{authorizationLabel(row)}</span>
                  </div>
                  <p className={styles.recordMeta}>
                    {row.classLabel} · {row.type === "TEMPORARY" ? "临时授权" : "常用授权"}
                  </p>
                  <p className={styles.body}>
                    {row.startDate} {row.startTime} 至 {row.endDate} {row.endTime}（北京时间）
                    {row.startDate !== row.endDate && " · 起止时间之间连续有效"}
                  </p>
                  {row.recipient === "delegate" && row.status === "DRAFT" && (
                    <p className={styles.body}>请核对代接人姓名、与孩子的关系和时段，确认后授权才会生效。</p>
                  )}
                  {row.status === "DRAFT" && canUse(row) ? (
                    <button
                      className={`${sharedStyles.primaryButton} ${styles.actionButton}`}
                      data-parent-pickup-action="activate"
                      disabled={busy}
                      onClick={() => void perform((client) => client.activate(row.id, row.version))}
                      type="button"
                    >
                      确认接送授权
                    </button>
                  ) : row.status === "ACTIVE" ? (
                    <div className={pickupStyles.actions}>
                      {row.currentlyValid && canUse(row) ? (
                        <button
                          className={`${sharedStyles.primaryButton} ${styles.actionButton}`}
                          data-parent-pickup-action="credential"
                          disabled={busy}
                          onClick={() =>
                            void perform(
                              (client) => client.issueCredential(row.id, row.version),
                              row.id,
                            )
                          }
                          type="button"
                        >
                          生成现场凭证
                        </button>
                      ) : null}
                      <button data-action-kind="danger"
                        className={`${sharedStyles.secondaryButton} ${styles.actionButton}`}
                        data-parent-pickup-action="revoke"
                        disabled={busy}
                        onClick={() => {
                          if (clientRef.current?.busy) return;
                          if (
                            window.confirm(
                              `将撤销${row.studentLabel}由${row.recipientLabel}接送的授权，现场凭证会立即失效。确认撤销？`,
                            )
                          )
                            void perform((client) => client.revoke(row.id, row.version));
                        }}
                        type="button"
                      >
                        撤销授权
                      </button>
                    </div>
                  ) : null}
                </article>
              ))
            )}
          </section>

          <section
            aria-labelledby="parent-pickup-history-title"
            className={styles.recordCard}
            data-parent-pickup-history
          >
            <div className={styles.recordHeading}>
              <h3 id="parent-pickup-history-title">接送历史</h3>
            </div>
            <p className={styles.recordMeta}>仅查看当前已审核孩子的已完成记录，可按日期筛选。</p>
            <div className={pickupStyles.fields}>
              <label>
                开始日期
                <input
                  name="historyFrom"
                  onChange={(event) => filterHistory(event.currentTarget.value, snapshot.historyTo)}
                  type="date"
                  value={snapshot.historyFrom}
                />
              </label>
              <label>
                结束日期
                <input
                  name="historyTo"
                  onChange={(event) =>
                    filterHistory(snapshot.historyFrom, event.currentTarget.value)
                  }
                  type="date"
                  value={snapshot.historyTo}
                />
              </label>
            </div>
            {records.length === 0 ? (
              <p className={styles.summary}>暂无符合日期的接送记录。</p>
            ) : (
              <div className={styles.recordList}>
                {records.map((record) => (
                  <p className={styles.body} data-parent-pickup-record key={record.id}>
                    <strong>{record.studentLabel}</strong>
                    {` · ${record.date} ${record.time} · ${record.recipient} · 已完成`}
                  </p>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </section>
  );
}
