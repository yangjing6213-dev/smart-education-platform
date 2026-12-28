import { Button, Image, Text, View } from "@tarojs/components";
import { feePageCount, parseFeeCode, parseParentFeeCollections, type ParentFeeCollection } from "../../../../../../packages/contracts/src/fee-collections";
import Taro, { useDidHide, useDidShow, useUnload } from "@tarojs/taro";
import { useRef, useState } from "react";
import { useOrganizationPageSession } from "../../../auth/runtime-session";
import { hasRoleAccess } from "../../../auth/role-gate";
import {
  buildParentFeesPageModel,
  loadParentFees,
  type ParentFeesPageModel,
} from "../../../fees/parent-fees";
import "./index.css";

type PageStatus = "LOADING" | "READY" | "ERROR" | "LOGIN";
const loadingMessage = "正在读取家长费用信息…";
const changedMessage = "账号信息已变化，请重新读取费用信息。";
const deniedMessage = "当前账号没有查看费用信息的权限。";

export default function ParentFeesPage() {
  const inviteSession = useOrganizationPageSession();
  const [status, setStatus] = useState<PageStatus>("LOADING");
  const [message, setMessage] = useState(loadingMessage);
  const [model, setModel] = useState<ParentFeesPageModel | null>(null);
  const [collections, setCollections] = useState<ParentFeeCollection[]>([]);
  const [activeCode, setActiveCode] = useState<{ id: string; src: string } | null>(null);
  const [paying, setPaying] = useState(false);
  const context = useRef({ active: false, generation: 0, busy: false, paymentBusy: false, qrFile: "" });
  const dayTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restoring = useRef<ReturnType<typeof inviteSession.restore> | null>(null);
  const displaySession = useRef<typeof inviteSession.snapshot | null>(null);

  function clearCode() {
    const path = context.current.qrFile;
    if (path) {
      context.current.qrFile = "";
      try { Taro.getFileSystemManager().unlinkSync(path); } catch { /* The platform may have removed it. */ }
    }
    setActiveCode(null);
  }

  function clearView(next: PageStatus, text: string) {
    if (dayTimer.current !== null) clearTimeout(dayTimer.current);
    dayTimer.current = null;
    clearCode();
    setCollections([]);
    context.current.paymentBusy = false;
    setPaying(false);
    displaySession.current = null;
    setModel(null);
    setStatus(next);
    setMessage(text);
  }

  function clearPage() {
    context.current.active = false;
    context.current.generation += 1;
    context.current.busy = false;
    clearView("LOADING", loadingMessage);
  }

  useDidShow(() => {
    context.current.active = true;
    void refresh();
  });
  useDidHide(clearPage);
  useUnload(clearPage);

  async function refresh(documents = 1, ledger = 1) {
    const state = context.current;
    if (!state.active || state.busy || state.paymentBusy) return;
    state.busy = true;
    const generation = ++state.generation;
    const isCurrent = () => state.active && state.generation === generation;
    clearView("LOADING", loadingMessage);
    let session: typeof inviteSession.snapshot | undefined;
    const checkSession = () => {
      if (!isCurrent()) return false;
      const current = inviteSession.snapshot;
      if (current.status === "SIGNED_OUT") {
        clearView("LOGIN", "请重新登录后查看费用信息。");
        return false;
      }
      if (session !== current) {
        clearView("ERROR", changedMessage);
        return false;
      }
      if (session.status !== "READY") {
        clearView("ERROR", "登录状态暂时无法读取，请稍后重试。");
        return false;
      }
      if (!hasRoleAccess(session, "PARENT")) {
        clearView("ERROR", deniedMessage);
        return false;
      }
      return true;
    };
    try {
      // A new page visit must verify the currently stored account, even if an older visit is still checking.
      if (restoring.current) {
        await restoring.current;
        if (!isCurrent()) return;
      }
      const pending = inviteSession.restore();
      restoring.current = pending;
      try {
        session = await pending;
      } finally {
        if (restoring.current === pending) restoring.current = null;
      }
      if (!checkSession()) return;
      const requestedAt = Date.now();
      const projection = await loadParentFees((path) => inviteSession.getAuthenticated(path), documents, ledger);
      if (!checkSession()) return;
      let rows: ParentFeeCollection[] = [];
      let collectionsUnavailable = false;
      if (projection.paging) {
        const { documentsPage, ledgerPage, collections, refreshAfterMs } = projection.paging;
        const elapsed = Date.now() - requestedAt;
        if (elapsed < 0 || elapsed >= refreshAfterMs) throw new Error();
        dayTimer.current = setTimeout(() => {
          if (!checkSession()) return;
          state.paymentBusy = false;
          void refresh(documentsPage, ledgerPage);
        }, refreshAfterMs - elapsed);
        rows = collections;
      } else try {
        const parsed = parseParentFeeCollections(await inviteSession.getAuthenticated("/parent/fees/collections"));
        if (!parsed) throw new Error();
        rows = parsed;
      } catch (error) {
        const missing = typeof error === "object" && error !== null && "statusCode" in error && error.statusCode === 404;
        collectionsUnavailable = !missing;
      }
      if (!checkSession()) return;
      setCollections(rows);
      displaySession.current = session;
      setModel(buildParentFeesPageModel(projection));
      setMessage(collectionsUnavailable ? "费用资料已更新。收款码和付款确认暂时无法读取。" : "仅显示当前家长账号可查看的费用资料。");
      setStatus("READY");
    } catch (error) {
      if (!isCurrent() || (session && !checkSession())) return;
      const code =
        typeof error === "object" && error !== null && "statusCode" in error
          ? error.statusCode
          : undefined;
      if (code === 401) clearView("LOGIN", "请重新登录后查看费用信息。");
      else if (code === 403) clearView("ERROR", deniedMessage);
      else if (code === 503) clearView("ERROR", "机构服务暂未连接，请稍后再试。");
      else clearView("ERROR", "费用信息暂时无法读取，请稍后重试。");
    } finally {
      if (isCurrent()) state.busy = false;
    }
  }

  async function paymentAction(row: ParentFeeCollection, action: "code" | "confirm") {
    const state = context.current;
    const session = displaySession.current;
    const generation = state.generation;
    const current = () => state.active && generation === state.generation && session === inviteSession.snapshot;
    if (!current() || !session || state.busy || state.paymentBusy) return;
    if (action === "code" && activeCode?.id === row.id) {
      clearCode();
      return;
    }
    state.paymentBusy = true;
    setPaying(true);
    try {
      if (action === "confirm") {
        const answer = await Taro.showModal({ title: "确认已付款", content: "请在完成付款后提交，机构将核对收款。", confirmText: "确认提交" });
        if (!answer.confirm || !current()) return;
        const receipt = await inviteSession.postAuthenticated(`/parent/fees/${row.id}/confirm`, { expected_version: row.version });
        if (!current()) return;
        if (typeof receipt !== "object" || receipt === null || !("confirmed" in receipt) || receipt.confirmed !== true) throw new Error();
        setCollections(items => items.map(item => item.id === row.id ? { ...item, confirmed: true } : item));
        clearCode();
        setMessage("付款确认已提交，等待机构核对。");
        if (model?.paging) {
          state.paymentBusy = false;
          await refresh(model.paging.documentsPage, model.paging.ledgerPage);
        }
      } else {
        const image = parseFeeCode(await inviteSession.getAuthenticated(`/parent/fees/${row.id}/collection-code`));
        if (!current()) return;
        if (!image) throw new Error();
        clearCode();
        const src = `${Taro.env.USER_DATA_PATH}/tongxin-fee-collection.${image.mime === "image/png" ? "png" : "jpg"}`;
        Taro.getFileSystemManager().writeFileSync(src, image.base64, "base64");
        state.qrFile = src;
        setActiveCode({ id: row.id, src });
      }
    } catch {
      if (current()) {
        clearCode();
        setMessage("费用操作未完成，请返回首页后重新进入费用信息核对。");
      }
    } finally {
      if (generation === state.generation) {
        state.paymentBusy = false;
        setPaying(false);
        if (state.active && inviteSession.snapshot.status === "SIGNED_OUT") clearView("LOGIN", "请重新登录后查看费用信息。");
      }
    }
  }

  function returnToParentHome() {
    clearPage();
    void Taro.reLaunch({ url: "/pages/parent/home/index" });
  }

  const paging = model?.paging;
  const money = (value: number) => "¥" + (value / 100).toFixed(2);
  const [expanded, setExpanded] = useState(false);
  const accountChanged = status === "READY" && displaySession.current !== inviteSession.snapshot;
  return (
    <View className="parent-fees-page">
      <Button className="parent-return" onClick={returnToParentHome}>返回首页</Button>

      <View className="parent-fees-intro">
        <Text className="parent-fees-eyebrow">{inviteSession.brand.name} · 家长服务</Text>
        <Text className="parent-fees-title">费用信息</Text>
        <Text className="parent-fees-copy">
          查看已发布的费用资料、收款码和付款确认进度。
        </Text>
      </View>

      <View className="parent-fees-state" aria-live="polite">
        <Text className="parent-fees-message">{accountChanged ? changedMessage : message}</Text>
        {status === "ERROR" || accountChanged ? (
          <Button className="parent-fees-button mini-refresh-button" disabled={paying} onClick={() => void refresh()}>
            重新读取
          </Button>
        ) : null}
        {status === "LOGIN" ? (
          <Button
            className="parent-fees-button"
            onClick={() => {
              clearPage();
              void Taro.redirectTo({ url: "/pages/auth/login/index" });
            }}
          >
            重新登录
          </Button>
        ) : null}
      </View>

      {status === "READY" && !accountChanged && model ? (
        <>
          <View className="parent-fees-balance">
            <Text className="parent-fees-eyebrow">只读汇总</Text>
            <Text className="parent-fees-balance-label">待结余额</Text>
            <Text className="parent-fees-balance-value">{model.balanceText}</Text>
            {paging ? <View className="parent-fees-list">
              <Text className="parent-fees-card-title">当前可付 {money(paging.payable)}</Text>
              <Text className="parent-fees-muted">尚未开始 {money(paging.future)} · 待机构核对 {money(paging.pending)}</Text>
              <Text className="parent-fees-muted">过期待核对 {money(paging.overdue)}</Text>
              <Text className="parent-fees-muted">已反馈付款请勿重复支付。过期后请联系机构核对和安排补缴。</Text>
            </View> : null}
            <Text className="parent-fees-muted">金额以机构正式发布资料为准。</Text>
          </View>

          {paging && feePageCount(paging.documentsTotal) > 1 ? <View className="parent-fees-card">
            <Text className="parent-fees-muted">费用资料 · 第 {paging.documentsPage} / {feePageCount(paging.documentsTotal)} 页</Text>
            <View className="parent-fees-payment-actions">
              <Button className="parent-fees-button" disabled={paying || paging.documentsPage === 1}
                onClick={() => void refresh(paging.documentsPage - 1, paging.ledgerPage)}>上一页</Button>
              <Button className="parent-fees-button" disabled={paying || paging.documentsPage >= feePageCount(paging.documentsTotal)}
                onClick={() => void refresh(paging.documentsPage + 1, paging.ledgerPage)}>下一页</Button>
            </View>
          </View> : null}
          {model.empty ? (
            <View className="parent-fees-empty">
              <Text className="parent-fees-card-title">
                {paging && paging.overdue > 0 ? "仍有过期账单待核对" : "本页暂无可查看的费用资料"}
              </Text>
              <Text className="parent-fees-muted">
                {paging && paging.overdue > 0
                  ? "请在下方查看费用流水，并联系机构核对余额。过期账单不能直接付款。"
                  : "如需了解费用安排，请联系机构工作人员。"}
              </Text>
            </View>
          ) : (
            <View className="parent-fees-list">
              <Text className="parent-fees-section-title">已发布资料</Text>
              {model.documents.map((document) => {
                const payment = collections.find(row => row.id === document.key);
                return <View className="parent-fees-card" key={document.key}>
                  <View className="parent-fees-card-heading">
                    <Text className="parent-fees-card-title">{document.title}</Text>
                    <Text className="parent-fees-status">{document.statusText}</Text>
                  </View>
                  <Text className="parent-fees-student">{document.studentLabel}</Text>
                  <Text className="parent-fees-muted">费用周期：{document.period}</Text>
                  <Text className="parent-fees-amount">{document.amountText}</Text>
                  <Text className="parent-fees-muted">{document.validityText}</Text>
                  <Text className="parent-fees-summary">{document.summary}</Text>
                  {payment ? <View className="parent-fees-payment">
                    {payment.confirmed ? <Text className="parent-fees-status">已提交付款确认，待机构核对</Text> : <>
                      <View className="parent-fees-payment-actions">
                        {payment.has_qr ? <Button className="parent-fees-button" disabled={paying} onClick={() => void paymentAction(payment, "code")}>
                          {activeCode?.id === document.key ? "收起收款码" : "查看收款码"}
                        </Button> : null}
                        <Button className="parent-fees-button" disabled={paying} onClick={() => void paymentAction(payment, "confirm")}>确认已付款</Button>
                      </View>
                      {activeCode?.id === document.key ? <>
                        <Image className="parent-fees-qr" src={activeCode.src} mode="widthFix" ariaLabel="校区收款二维码" />
                        <Text className="parent-fees-muted">请核对收款方及金额后付款。</Text>
                      </> : null}
                    </>}
                  </View> : null}
                </View>;
              })}
            </View>
          )}
          {paging && paging.ledgerTotal > 0 ? <View className="parent-fees-card">
            <Text className="parent-fees-card-title">费用流水 · 共 {paging.ledgerTotal} 笔</Text>
            <Text className="parent-fees-muted">全部合计 · 收费 {money(paging.total.chargeMinor)} · 入账 {money(paging.total.paymentMinor)} · 退款 {money(paging.total.refundMinor)}</Text>
            <Text className="parent-fees-muted">本页小计 · 收费 {money(paging.subtotal.chargeMinor)} · 入账 {money(paging.subtotal.paymentMinor)} · 退款 {money(paging.subtotal.refundMinor)}</Text>
            <Button className="parent-fees-button" onClick={() => setExpanded(!expanded)}>{expanded ? "收起明细" : "查看明细"}</Button>
            {expanded ? <>
              {feePageCount(paging.ledgerTotal) > 1 ? <View className="parent-fees-payment-actions">
                <Button className="parent-fees-button" disabled={paying || paging.ledgerPage === 1}
                  onClick={() => void refresh(paging.documentsPage, paging.ledgerPage - 1)}>上一页</Button>
                <Text>{paging.ledgerPage} / {feePageCount(paging.ledgerTotal)}</Text>
                <Button className="parent-fees-button" disabled={paying || paging.ledgerPage >= feePageCount(paging.ledgerTotal)}
                  onClick={() => void refresh(paging.documentsPage, paging.ledgerPage + 1)}>下一页</Button>
              </View> : null}
              {model.lines?.map((line, i) => <View key={i} className="parent-fees-card-heading">
                <Text className="parent-fees-muted">{line.label}</Text><Text>{line.amount}</Text>
              </View>)}
            </> : null}
          </View> : null}
        </>
      ) : null}
      <Text className="parent-fees-footnote">
        付款确认提交后，由机构核对实际收款。
      </Text>
    </View>
  );
}
