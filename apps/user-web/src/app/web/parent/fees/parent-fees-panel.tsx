"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { feePageCount, parseFeeCode, parseParentFeeCollections, type ParentFeeCollection } from "../../../../../../../packages/contracts/src/fee-collections";
import {
  ParentFeesInviteClient,
  type ParentFeesInviteSnapshot,
} from "../../../../local-synthetic/parent-fees-invite-client";
import sharedStyles from "../binding/parent-binding-panel.module.css";
import styles from "../home/parent-home.module.css";

const initialSnapshot: ParentFeesInviteSnapshot = {
  status: "CONNECTING",
  bindingStatus: "NONE",
  documents: [],
  ledger: null,
  message: "正在读取学园缴费…",
};

const documentLabels = {
  FEE_ITEM: "收费项目",
  BILL: "账单",
  RECEIPT: "收据",
  AGREEMENT: "服务协议",
} as const;
const statusLabels = {
  AVAILABLE: "可查看",
  PAID: "已结清",
  VOIDED: "已作废",
  EXPIRED: "已过期",
  REVOKED: "已撤回",
} as const;
const ledgerLabels = { CHARGE: "收费记录", PAYMENT: "入账记录", REFUND: "退款记录" } as const;
const totalLabels = [
  ["chargeMinor", "收费"],
  ["paymentMinor", "入账"],
  ["refundMinor", "退款记录"],
  ["balanceDueMinor", "待核对差额"],
] as const;

export function ParentFeesPanel() {
  const clientRef = useRef<{ client: ParentFeesInviteClient; busy: boolean } | null>(null);
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [collections, setCollections] = useState<ParentFeeCollection[]>([]);
  const [paymentMessage, setPaymentMessage] = useState("");
  const [activeCode, setActiveCode] = useState<{ id: string; src: string } | null>(null);
  const [selected, setSelected] = useState<string>();
  const paymentScope = useRef<AbortController | null>(null);
  const paymentBusy = useRef(false);

  useEffect(() => {
    setCollections([]);
    setActiveCode(null);
    setSelected(undefined);
    setPaymentMessage("");
    paymentBusy.current = false;
    if (snapshot.status !== "READY" || snapshot.bindingStatus !== "APPROVED") return;
    const scope = new AbortController();
    paymentScope.current = scope;
    if (snapshot.paging) setCollections(snapshot.paging.collections);
    else void fetch("/api-local/parent/fees/collections", { signal: scope.signal, cache: "no-store" })
      .then(async response => {
        if (response.status === 404) return;
        if (!response.ok) throw new Error();
        const parsed = parseParentFeeCollections((await response.json()).data);
        if (!parsed) throw new Error();
        if (!scope.signal.aborted) setCollections(parsed);
      }).catch(() => {
        if (!scope.signal.aborted) setPaymentMessage("收款码与付款确认暂时无法读取。");
      });
    return () => {
      scope.abort();
      paymentScope.current = null;
    };
  }, [snapshot]);

  async function paymentAction(row: ParentFeeCollection, action: "collection-code" | "confirm") {
    const scope = paymentScope.current;
    if (!scope || scope.signal.aborted || paymentBusy.current) return;
    if (action === "confirm" && !window.confirm("确认已完成付款？提交后由机构核对。")) return;
    if (snapshot.refreshBy !== undefined && Date.now() >= snapshot.refreshBy) {
      scope.abort();
      setActiveCode(null);
      setCollections([]);
      await refresh(snapshot.paging?.documentsPage, snapshot.paging?.ledgerPage);
      return;
    }
    paymentBusy.current = true;
    setSelected(row.id);
    setPaymentMessage("");
    try {
      const response = await fetch(`/api-local/parent/fees/${row.id}/${action}`, {
        cache: "no-store",
        signal: scope.signal,
        ...(action === "confirm" ? { method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ expected_version: row.version }) } : {}),
      });
      if (!response.ok) throw new Error();
      const { data } = await response.json();
      if (scope.signal.aborted) return;
      if (action === "collection-code") {
        const image = parseFeeCode(data);
        if (!image) throw new Error();
        setActiveCode({ id: row.id, src: `data:${image.mime};base64,${image.base64}` });
      } else {
        if (data?.confirmed !== true) throw new Error();
        setCollections(rows => rows.map(item => item.id === row.id ? { ...item, confirmed: true } : item));
        setActiveCode(null);
        setPaymentMessage("付款确认已提交，等待机构核对。");
        if (snapshot.paging) await refresh(snapshot.paging.documentsPage, snapshot.paging.ledgerPage);
      }
    } catch {
      if (!scope.signal.aborted) {
        setActiveCode(null);
        setPaymentMessage("费用操作未完成，请刷新费用后重试。");
      }
    } finally {
      if (!scope.signal.aborted) {
        paymentBusy.current = false;
        setSelected(undefined);
      }
    }
  }

  useEffect(() => {
    const client = new ParentFeesInviteClient({ baseUrl: window.location.origin });
    const current = { client, busy: true };
    clientRef.current = current;
    void client.connect().then(() => {
      if (clientRef.current !== current) return;
      current.busy = false;
      setSnapshot(client.snapshot);
    });
    return () => {
      if (clientRef.current === current) clientRef.current = null;
      client.disconnect();
    };
  }, []);

  const refresh = useCallback(async (documents = 1, ledger = 1) => {
    const current = clientRef.current;
    if (!current || current.busy) return;
    current.busy = true;
    setSnapshot({ ...initialSnapshot, status: "BUSY", message: "正在更新学园缴费…" });
    try {
      if (current.client.snapshot.status === "READY") await current.client.refresh(documents, ledger);
      else await current.client.connect();
      if (clientRef.current === current) setSnapshot(current.client.snapshot);
    } catch {
      if (clientRef.current !== current) return;
      current.client.disconnect();
      setSnapshot({
        ...initialSnapshot,
        status: "ERROR",
        message: "学园缴费暂不可用，请检查登录状态或稍后重试。",
      });
    } finally {
      if (clientRef.current === current) current.busy = false;
    }
  }, []);

  const paging = snapshot.paging;
  useEffect(() => {
    if (!paging || snapshot.refreshBy === undefined) return;
    const deadline = snapshot.refreshBy;
    const expire = () => {
      paymentScope.current?.abort();
      setActiveCode(null);
      setCollections([]);
      void refresh(paging.documentsPage, paging.ledgerPage);
    };
    const onVisible = () => {
      if (!document.hidden && Date.now() >= deadline) expire();
    };
    const timer = setTimeout(expire, Math.max(0, deadline - Date.now()));
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [paging, snapshot.refreshBy, refresh]);
  const money = (value: number) => "¥" + (value / 100).toFixed(2);
  function pager(documents: boolean) {
    if (!paging) return null;
    const page = documents ? paging.documentsPage : paging.ledgerPage;
    const pages = feePageCount(documents ? paging.documentsTotal : paging.ledgerTotal);
    if (pages < 2) return null;
    const go = (delta: number) => void refresh(documents ? page + delta : paging.documentsPage,
      documents ? paging.ledgerPage : page + delta);
    return <div className={styles.toolbar}>
      <button type="button" className={sharedStyles.secondaryButton} disabled={page === 1 || !!selected} onClick={() => go(-1)}>上一页</button>
      <span>{documents ? "资料" : "流水"} · 第 {page} / {pages} 页</span>
      <button type="button" className={sharedStyles.secondaryButton} disabled={page === pages || !!selected} onClick={() => go(1)}>下一页</button>
    </div>;
  }
  const busy = snapshot.status === "CONNECTING" || snapshot.status === "BUSY";

  return (
    <section
      aria-labelledby="parent-fees-title"
      aria-busy={busy}
      className={styles.panel}
      data-testid="parent-fees-panel"
      data-parent-fees-state={snapshot.status}
    >
      <div className={styles.sectionHeading}>
        <p className={styles.kicker}>清楚了解每一项记录</p>
        <h2 id="parent-fees-title">费用与流水</h2>
        <p>仅显示当前已审核关系内的资料，失效资料只显示不可查看的原因。</p>
      </div>
      <div className={styles.toolbar}>
        <p className={styles.status} role="status" aria-live="polite">
          {snapshot.message}
        </p>
        {snapshot.status === "SIGNED_OUT" ? (
          <a className={sharedStyles.backLink} href="/web/login?next=/web/parent/fees">
            前往账号登录
          </a>
        ) : (
          <button
            className={`${sharedStyles.secondaryButton} ${styles.actionButton}`}
            data-parent-fees-refresh
            disabled={busy}
            onClick={() => void refresh()}
            type="button"
          >
            {busy
              ? "正在更新…"
              : snapshot.status === "ERROR"
                ? "重新连接"
                : snapshot.status === "DENIED"
                  ? "重新读取"
                  : "刷新费用"}
          </button>
        )}
      </div>

      {snapshot.status === "SIGNED_OUT" || snapshot.status === "ERROR" || snapshot.status === "DENIED" ? (
        <div className={styles.stateCard} role="alert">
          <h3>暂时无法查看学园缴费</h3>
          <p>{snapshot.message}</p>
        </div>
      ) : snapshot.status !== "READY" ? (
        <p className={styles.stateCard}>正在读取学园缴费与流水…</p>
      ) : snapshot.bindingStatus !== "APPROVED" ? (
        <div className={styles.stateCard}>
          <h3>
            {snapshot.bindingStatus === "PENDING" ? "监护关系正在审核" : "当前没有已审核的监护关系"}
          </h3>
          <p>关系审核通过后，才能查看对应学园缴费。</p>
          <a className={sharedStyles.backLink} href="/web/parent/binding">
            查看关系绑定与授权
          </a>
        </div>
      ) : (
        <>

          {paymentMessage ? <p className={styles.status} role="status">{paymentMessage}</p> : null}
          {paging ? <section className={styles.recordCard} aria-label="费用总计">
            <h3>当前可付 {money(paging.payable)}</h3>
            <dl className={styles.details}>
              <div className={styles.detailItem}><dt>尚未开始</dt><dd>{money(paging.future)}</dd></div>
              <div className={styles.detailItem}><dt>待机构核对</dt><dd>{money(paging.pending)}</dd></div>
              <div className={styles.detailItem}><dt>过期待核对</dt><dd>{money(paging.overdue)}</dd></div>
              <div className={styles.detailItem}><dt>全部待结余额</dt><dd>{money(paging.total.balanceDueMinor)}</dd></div>
            </dl>
            <p className={styles.recordMeta}>已反馈付款请勿重复支付。过期后请联系机构核对及安排补缴。</p>
          </section> : null}
          {pager(true)}
          <section aria-label="学园缴费" className={styles.recordList}>
            {snapshot.documents.length === 0 ? (
              <p className={styles.stateCard}>当前关系内暂无可查看学园缴费。</p>
            ) : (
              snapshot.documents.map((document) => {
                const payment = collections.find(row => row.id === document.id);
                return <article
                  className={styles.recordCard}
                  data-parent-fee-document
                  data-document-status={document.status}
                  key={document.id}
                >
                  <div className={styles.recordHeading}>
                    <h3>{document.title}</h3>
                    <span className={styles.receipt}>{paging && document.status === "AVAILABLE" && document.validFrom > paging.asOf ? "尚未开始" : statusLabels[document.status]}</span>
                  </div>
                  <p className={styles.recordMeta}>{document.studentLabel} · {documentLabels[document.documentType]}</p>
                  {document.available ? (
                    <>
                      <dl className={styles.details}>
                        <div className={styles.detailItem}>
                          <dt>所属期间</dt>
                          <dd>{document.period}</dd>
                        </div>
                        <div className={styles.detailItem}>
                          <dt>金额</dt>
                          <dd>
                            {document.amount === null || document.currency === null
                              ? "未单列金额"
                              : `¥${document.amount.toFixed(2)}`}
                          </dd>
                        </div>
                      </dl>
                      <p className={styles.recordMeta}>有效期 {document.validFrom} 至 {document.validTo}</p>
                      <p className={styles.body}>{document.summary}</p>
                      {payment ? <div className={styles.recordList}>
                        {payment.confirmed ? <p className={styles.receipt}>已提交付款确认，待机构核对</p> : <>
                          <div className={styles.toolbar}>
                            {payment.has_qr ? <button type="button" className={sharedStyles.secondaryButton} disabled={selected !== undefined}
                              onClick={() => activeCode?.id === document.id ? setActiveCode(null) : void paymentAction(payment, "collection-code")}>
                              {activeCode?.id === document.id ? "收起收款码" : "查看收款码"}
                            </button> : null}
                            <button type="button" className={sharedStyles.secondaryButton} disabled={selected !== undefined}
                              onClick={() => void paymentAction(payment, "confirm")}>确认已付款</button>
                          </div>
                          {activeCode?.id === document.id ? <div>
                            <img alt="校区收款二维码" src={activeCode.src} width={240} height={240} style={{ maxWidth: "100%", objectFit: "contain" }} />
                            <p className={styles.recordMeta}>请核对收款方及金额后付款。</p>
                          </div> : null}
                        </>}
                      </div> : null}
                    </>
                  ) : (
                    <p className={styles.body}>{document.status === "EXPIRED" ? "该缴费已过期。请联系机构核对余额和补缴安排。" : document.unavailableReason ?? "当前不可查看。"}</p>
                  )}
                </article>;
              })
            )}
          </section>

          {snapshot.ledger ? (
            <section
              aria-labelledby="parent-fee-ledger-title"
              className={styles.recordCard}
              data-parent-fee-ledger
            >
              <div className={styles.recordHeading}>
                <h3 id="parent-fee-ledger-title">费用流水</h3>
                <span className={styles.receipt}>只读记录</span>
              </div>
              <dl className={styles.details} data-parent-fee-totals>
                {totalLabels.map(([field, label]) => (
                  <div className={styles.detailItem} key={field}>
                    <dt>{label}</dt>
                    <dd>¥{(snapshot.ledger!.reconciliation[field] / 100).toFixed(2)}</dd>
                  </div>
                ))}
              </dl>
              {paging ? <p className={styles.recordMeta}>流水共 {paging.ledgerTotal} 笔。上方为全部合计。
                本页小计 · 收费 {money(paging.subtotal.chargeMinor)} · 入账 {money(paging.subtotal.paymentMinor)} · 退款 {money(paging.subtotal.refundMinor)}</p> : null}
              {pager(false)}
              {snapshot.ledger.entries.length === 0 ? (
                <p className={styles.summary}>暂无流水记录。</p>
              ) : (
                <div className={styles.recordList}>
                  {snapshot.ledger.entries.map((entry) => (
                    <p className={styles.body} data-parent-fee-ledger-entry key={entry.id}>
                      <time dateTime={entry.occurredOn}>{entry.occurredOn}</time>
                      {` · ${entry.studentLabel} · ${entry.period} · ${ledgerLabels[entry.type]} · ¥${(entry.amountMinor / 100).toFixed(2)}`}
                    </p>
                  ))}
                </div>
              )}
              <p className={styles.recordMeta}>付款确认提交后，由机构按实际收款核对流水。</p>
            </section>
          ) : null}
        </>
      )}
    </section>
  );
}
