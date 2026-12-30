import { Button, Canvas, Input, Picker, Text, View } from "@tarojs/components";
import Taro, { useDidHide, useDidShow, useUnload } from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import { useOrganizationPageSession, type inviteSession } from "../../../auth/runtime-session";
import { hasRoleAccess } from "../../../auth/role-gate";
import {
  activateParentPickupAuthorization,
  createParentPickupAuthorization,
  isDelegateLabel,
  issueParentPickupCredential,
  issueSelfPickupCredential,
  PickupInputError,
  loadParentPickup,
  pickupExpiryTime,
  revokeParentPickupAuthorization,
  type ParentPickupProjection,
  type PickupAuthorization,
  type PickupBinding,
} from "../../../pickup/parent-pickup";
import { encodePickupCredentialQr, withPickupQrQuietZone } from "../../../pickup/credential-qr";
import "./index.css";

type PageStatus = "LOADING" | "READY" | "LOGIN" | "ERROR";
type Visit = { session: typeof inviteSession.snapshot | null; busy: boolean };
type AuthorizationType = "TEMPORARY" | "REGULAR";
type IssuedCredential = {
  readonly authorizationId: string;
  readonly delegate: boolean;
  readonly showManual?: boolean;
  readonly credential: string;
  readonly expiresAt: string;
  readonly deadline: number;
};

function elapsedTime() {
  return typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();
}
const typeLabels = ["临时接送", "常规接送"] as const;

function beijingTime(minutes = 0): string {
  return new Date(Date.now() + (480 + minutes) * 60_000).toISOString();
}

function defaultSchedule(delegate = false) {
  const now = beijingTime();
  const time = now.slice(11, 16);
  if (time >= (delegate ? "23:59" : "19:00"))
    return { date: beijingTime(1440).slice(0, 10), startTime: "15:00", endTime: "19:00" };
  return {
    date: now.slice(0, 10),
    startTime: delegate ? time : beijingTime(10).slice(11, 16),
    endTime: delegate && time >= "22:00" ? "23:59" : beijingTime(delegate ? 120 : 240).slice(11, 16),
  };
}

function errorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && "statusCode" in error) {
    const statusCode = Number(error.statusCode);
    if (statusCode === 401) return "登录已过期，请重新登录。";
    if (statusCode === 403) return "当前家长账号没有接送授权权限。";
    if (statusCode === 404) return "关联关系已变化，请重新进入页面后重试。";
    if (statusCode === 409) return "授权状态已变化或凭证已过期，请重新进入页面后重试。";
    if (statusCode === 503) return "机构服务暂未连接，请稍后重试。";
  }
  return "接送安排暂时无法处理，请稍后重试。";
}

function showDate(value: string): string {
  const [year, month, day] = value.split("-");
  return `${year}年${Number(month)}月${Number(day)}日`;
}

export default function ParentPickupPage() {
  const inviteSession = useOrganizationPageSession();
  const [status, setStatus] = useState<PageStatus>("LOADING");
  const [message, setMessage] = useState("正在读取已审核的学生关系…");
  const [projection, setProjection] = useState<ParentPickupProjection | null>(null);
  const [bindingId, setBindingId] = useState("");
  const [delegating, setDelegating] = useState(false);
  const [delegateName, setDelegateName] = useState("");
  const [delegateRelation, setDelegateRelation] = useState("");
  const [formError, setFormError] = useState("");
  const [remaining, setRemaining] = useState(0);
  const [authorizationType, setAuthorizationType] = useState<AuthorizationType>("TEMPORARY");
  const [startDate, setStartDate] = useState(() => defaultSchedule().date);
  const [endDate, setEndDate] = useState(() => defaultSchedule().date);
  const [startTime, setStartTime] = useState(() => defaultSchedule().startTime);
  const [endTime, setEndTime] = useState(() => defaultSchedule().endTime);
  const [busyId, setBusyId] = useState("");
  const [creating, setCreating] = useState(false);
  const [issuedCredential, setIssuedCredential] = useState<IssuedCredential | null>(null);
  const active = useRef(false);
  const visit = useRef<Visit | null>(null);
  const restoring = useRef<ReturnType<typeof inviteSession.restore> | null>(null);
  const displayed = visit.current;
  const signedIn = displayed?.session != null && displayed.session === inviteSession.snapshot;

  function resetForm(delegate: boolean) {
    const schedule = defaultSchedule(delegate);
    setDelegating(delegate);
    setDelegateName("");
    setDelegateRelation("");
    setFormError("");
    setAuthorizationType("TEMPORARY");
    setStartDate(schedule.date);
    setEndDate(schedule.date);
    setStartTime(schedule.startTime);
    setEndTime(schedule.endTime);
    setIssuedCredential(null);
  }

  function clearDetails() {
    setProjection(null);
    setBindingId("");
    resetForm(false);
    setBusyId("");
    setCreating(false);
  }

  function leave() {
    active.current = false;
    visit.current = null;
    clearDetails();
    setStatus("LOADING");
    setMessage("正在读取已审核的学生关系…");
  }

  useDidShow(() => {
    active.current = true;
    void refreshProjection();
  });
  useDidHide(leave);
  useUnload(leave);

  function current(owner: Visit) {
    if (visit.current !== owner) return false;
    if (
      owner.session &&
      owner.session === inviteSession.snapshot &&
      hasRoleAccess(owner.session, "PARENT")
    )
      return true;
    visit.current = null;
    clearDetails();
    setStatus("ERROR");
    setMessage("账号信息已变化，请重新读取接送安排。");
    return false;
  }

  function fail(owner: Visit, error: unknown) {
    if (visit.current !== owner) return;
    if (owner.session && inviteSession.snapshot.status !== "SIGNED_OUT" && !current(owner)) return;
    visit.current = null;
    clearDetails();
    const unauthenticated =
      typeof error === "object" &&
      error !== null &&
      "statusCode" in error &&
      error.statusCode === 401;
    setStatus(unauthenticated ? "LOGIN" : "ERROR");
    setMessage(errorMessage(error));
  }

  useEffect(() => {
    if (!issuedCredential) return undefined;
    const delay = issuedCredential.deadline - elapsedTime();
    if (delay <= 0) {
      setIssuedCredential(null);
      setMessage("接送二维码已过期，请重新生成。");
      return undefined;
    }
    let active = true;
    const tick = setInterval(() => {
      if (active && displayed && current(displayed))
        setRemaining(Math.max(0, Math.ceil((issuedCredential.deadline - elapsedTime()) / 1000)));
    }, 1000);
    const timer = setTimeout(() => {
      if (!active || !displayed || visit.current !== displayed) return;
      setIssuedCredential(null);
      setMessage("接送二维码已过期，请重新生成。");
    }, delay);
    return () => {
      active = false;
      clearTimeout(timer);
      clearInterval(tick);
    };
  }, [issuedCredential?.credential, issuedCredential?.expiresAt]);

  useEffect(() => {
    if (
      !issuedCredential ||
      !displayed ||
      !current(displayed) ||
      issuedCredential.deadline <= elapsedTime()
    )
      return;
    try {
      const matrix = withPickupQrQuietZone(encodePickupCredentialQr(issuedCredential.credential));
      const context = Taro.createCanvasContext("parent-pickup-credential-qr");
      const moduleSize = 6;
      const canvasSize = matrix.length * moduleSize;
      context.setFillStyle("#ffffff");
      context.fillRect(0, 0, canvasSize, canvasSize);
      context.setFillStyle("#294d32");
      matrix.forEach((row, y) =>
        row.forEach((dark, x) => {
          if (dark) context.fillRect(x * moduleSize, y * moduleSize, moduleSize, moduleSize);
        }),
      );
      context.draw(false);
    } catch {
      setIssuedCredential(null);
      setMessage("二维码暂时无法显示，请重新生成。");
    }
  }, [issuedCredential?.credential, issuedCredential?.expiresAt]);

  async function refreshProjection(resultMessage?: string) {
    if (!active.current) return;
    const previous = visit.current;
    const sessionToReuse = previous?.session === inviteSession.snapshot ? previous.session : null;
    const preferredBinding = sessionToReuse ? bindingId : "";
    const owner: Visit = { session: sessionToReuse, busy: true };
    visit.current = owner;
    clearDetails();
    setStatus("LOADING");
    try {
      let session = owner.session;
      if (!session) {
        if (restoring.current) {
          await restoring.current;
          if (visit.current !== owner) return;
        }
        const pending = inviteSession.restore();
        restoring.current = pending;
        try {
          session = await pending;
        } finally {
          if (restoring.current === pending) restoring.current = null;
        }
      }
      if (visit.current !== owner) return;
      if (session.status === "SIGNED_OUT") {
        fail(owner, { statusCode: 401 });
        void Taro.redirectTo({ url: "/pages/auth/login/index" });
        return;
      }
      if (session.status !== "READY") throw new Error("IDENTITY_UNAVAILABLE");
      if (!hasRoleAccess(session, "PARENT")) {
        fail(owner, { statusCode: 403 });
        return;
      }
      owner.session = session;
      if (!current(owner)) return;
      const result = await loadParentPickup((path) => inviteSession.getAuthenticated(path));
      if (!current(owner)) return;
      setProjection(result);
      setBindingId(
        result.bindings.some((item) => item.id === preferredBinding)
          ? preferredBinding
          : (result.bindings[0]?.id ?? ""),
      );
      setMessage(
        resultMessage ??
          (result.bindings.length
            ? "仅显示当前家长账号已审核关联的学生。"
            : "暂无已审核关联，请先完成家长关系审核。"),
      );
      setStatus("READY");
    } catch (error) {
      fail(owner, error);
    } finally {
      owner.busy = false;
    }
  }

  async function perform(id: string, operation: (owner: Visit) => Promise<void>) {
    const owner = displayed;
    if (!owner || owner.busy || status !== "READY" || !current(owner)) return;
    owner.busy = true;
    if (id) setBusyId(id);
    else setCreating(true);
    try {
      await operation(owner);
    } catch (error) {
      if (error instanceof PickupInputError && current(owner)) setFormError(error.message);
      else fail(owner, error);
    } finally {
      if (visit.current === owner) {
        owner.busy = false;
        setCreating(false);
        setBusyId("");
      }
    }
  }

  function createAuthorization() {
    if (!selectedBinding?.recipientLabel) return;
    return perform("", async (owner) => {
      setFormError("");
      await createParentPickupAuthorization(
        (path, body) => inviteSession.postAuthenticated(path, body),
        {
          bindingId: selectedBinding.id,
          ...(delegating
            ? { recipient: "delegate" as const, type: "TEMPORARY" as const, delegateName, delegateRelation }
            : { recipient: "guardian-self" as const, type: authorizationType }),
          startDate,
          endDate: authorizationType === "TEMPORARY" ? startDate : endDate,
          startTime,
          endTime,
        },
      );
      if (current(owner)) await refreshProjection("接送授权草稿已保存，请启用后生成接送二维码。");
    });
  }

  function isCurrentRecipient(item: PickupAuthorization) {
    return selectedBinding?.id === item.bindingId && selectedBinding.studentId === item.studentId &&
      !!selectedBinding.recipientLabel &&
      (item.recipient === "delegate"
        ? isDelegateLabel(item.recipientLabel)
        : item.recipient === "guardian-self" && selectedBinding.recipientLabel === item.recipientLabel);
  }

  function confirmAuthorization(item: PickupAuthorization, revoke: boolean) {
    if (!revoke && !isCurrentRecipient(item)) return;
    return perform(item.id, async (owner) => {
      const confirmation = await Taro.showModal({
        title: revoke ? "撤销接送授权" : "启用接送授权",
        content: revoke
          ? `撤销${item.studentLabel}的${item.recipientLabel}接送授权？未使用的二维码也会失效。`
          : `确认启用${item.studentLabel}的${item.recipientLabel}接送安排？${showDate(item.startDate)} ${item.startTime} 至 ${showDate(item.endDate)} ${item.endTime}（北京时间）`,
        confirmText: revoke ? "撤销授权" : "启用",
        cancelText: "再看看",
      });
      if (!current(owner) || !confirmation.confirm) return;
      setIssuedCredential(null);
      const change = revoke ? revokeParentPickupAuthorization : activateParentPickupAuthorization;
      await change(
        (path, body) => inviteSession.postAuthenticated(path, body),
        item.id,
        item.version,
      );
      if (current(owner)) await refreshProjection(revoke ? "接送授权已撤销。" : "接送授权已启用。");
    });
  }

  function issueCredential(item?: PickupAuthorization) {
    if (!selectedBinding?.recipientLabel || (item && (!item.currentlyValid || !isCurrentRecipient(item)))) return;
    const authorizationId = item?.id ?? "self";
    return perform(authorizationId, async (owner) => {
      setIssuedCredential(null);
      const post = (path: string, body: unknown) => inviteSession.postAuthenticated(path, body);
      const started = elapsedTime();
      const issued = item
        ? await issueParentPickupCredential(post, item.id, item.version)
        : await issueSelfPickupCredential(post, selectedBinding.id);
      if (!current(owner)) return;
      // The server determines validity. Count from before the request so a slow network
      // cannot prolong a code. Old servers are still capped at five minutes.
      const lifetime = Date.parse(issued.expiresAt) - (issued.serverTime ? Date.parse(issued.serverTime) : Date.now());
      const deadline = started + Math.min(300_000, lifetime);
      const seconds = Math.ceil((deadline - elapsedTime()) / 1000);
      if (seconds <= 0) {
        setMessage("接送二维码已过期，请重新生成。");
        return;
      }
      setRemaining(seconds);
      setIssuedCredential({ ...issued, deadline, authorizationId, delegate: item?.recipient === "delegate" });
      setMessage(item ? "重新生成同一授权的二维码后，原码失效。" : "本人旧码已失效。如需撤销，请重新进入本页查看接送授权记录。");
    });
  }

  const viewStatus = status === "READY" && !signedIn ? "ERROR" : status;
  const notice = status === "READY" && !signedIn ? "账号信息已变化，请重新读取接送安排。" : message;
  function refreshFromPage() {
    if (visit.current === displayed && !displayed?.busy) void refreshProjection();
  }
  const bindings = projection?.bindings ?? [];
  const selectedBinding: PickupBinding | undefined = bindings.find((item) => item.id === bindingId);
  const authorizations = projection?.authorizations.filter((item) => item.bindingId === bindingId) ?? [];
  const records = projection?.records.filter((item) => item.studentId === selectedBinding?.studentId) ?? [];
  const qrPanel = issuedCredential && signedIn ? (
    <View className="pickup-qr-panel">
      <Canvas
        canvasId="parent-pickup-credential-qr"
        width="222"
        height="222"
        className="pickup-qr-canvas"
      />
      <Text className="pickup-record-title">剩余 {remaining} 秒</Text>
      <Text className="pickup-qr-caption">北京时间 {pickupExpiryTime(issuedCredential.expiresAt)} 前有效</Text>
      <Text className="pickup-qr-caption">
        {issuedCredential.delegate
          ? "仅通过私聊把本次二维码发给指定代接人，请勿发到群里。撤销授权后立即失效。"
          : "请本人向老师出示，请勿转发或截图留存。"}
      </Text>
      <Button
        className="pickup-secondary-button"
        disabled={creating || !!busyId}
        onClick={() => {
          if (!displayed || displayed.busy || !current(displayed) || issuedCredential.deadline <= elapsedTime()) return;
          setIssuedCredential((value) => value === issuedCredential ? { ...value, showManual: !value.showManual } : value);
        }}
      >
        {issuedCredential.showManual ? "收起手输码" : "查看手输码"}
      </Button>
      {issuedCredential.showManual ? (
        <>
          <Text className="pickup-qr-caption">供老师手动输入，请区分大小写。</Text>
          <Text className="pickup-manual-code">{issuedCredential.credential}</Text>
        </>
      ) : null}
    </View>
  ) : null;

  return (
    <View className="pickup-page">
      <Button className="parent-return" onClick={() => void Taro.reLaunch({ url: "/pages/parent/home/index" })}>返回首页</Button>

      <View className="pickup-intro">
        <Text className="pickup-eyebrow">{inviteSession.brand.name} · 家长服务</Text>
        <Text className="pickup-title">接送授权</Text>
        <Text className="pickup-copy">
          本人接送可直接出码，委托他人请先办理临时授权。
        </Text>
      </View>

      <View className="pickup-status-line">
        <Text className="pickup-muted">{notice}</Text>
      </View>

      {viewStatus === "LOADING" ? (
        <View className="pickup-card">
          <Text className="pickup-card-title">正在读取</Text>
          <Text className="pickup-muted">正在查询当前账号已审核的关系和接送安排。</Text>
        </View>
      ) : null}

      {viewStatus === "LOGIN" || viewStatus === "ERROR" ? (
        <View className="pickup-card">
          <Text className="pickup-card-title">暂时无法读取</Text>
          <Text className="pickup-muted">{notice}</Text>
          <Button
            className={
              viewStatus === "LOGIN"
                ? "pickup-primary-button"
                : "pickup-primary-button mini-refresh-button"
            }
            disabled={creating}
            onClick={
              viewStatus === "LOGIN"
                ? () => void Taro.redirectTo({ url: "/pages/auth/login/index" })
                : refreshFromPage
            }
          >
            {viewStatus === "LOGIN" ? "重新登录" : "重新读取"}
          </Button>
        </View>
      ) : null}

      {viewStatus === "READY" ? (
        <>
          <View className="pickup-card">
            <Text className="pickup-card-title">选择孩子</Text>
            {bindings.length ? (
              <>
                <Picker
                  ariaLabel="选择接送学生"
                  mode="selector"
                  disabled={creating || !!busyId}
                  range={bindings.map((item) => `${item.studentLabel} · ${item.classLabel}`)}
                  value={Math.max(
                    0,
                    bindings.findIndex((item) => item.id === bindingId),
                  )}
                  onChange={(event) => {
                    if (!displayed || displayed.busy || !current(displayed)) return;
                    // Invalidate events queued on the previous child's buttons.
                    visit.current = { ...displayed };
                    resetForm(false);
                    setBindingId(bindings[Number(event.detail.value)]?.id ?? "");
                    setMessage("仅显示当前孩子的接送授权。");
                  }}
                >
                  <View className="pickup-picker-value">
                    {selectedBinding ? `${selectedBinding.studentLabel} · ${selectedBinding.classLabel}` : "选择已审核关联的学生"}
                  </View>
                </Picker>
                <Text className="pickup-muted">
                  {selectedBinding?.recipientLabel
                    ? selectedBinding.recipientLabel + "（已审核监护人本人）"
                    : "暂未核实接送人，请联系校区。"}
                </Text>
                <Button
                  className="pickup-primary-button"
                  disabled={creating || !!busyId || !selectedBinding?.recipientLabel}
                  loading={busyId === "self"}
                  onClick={() => void issueCredential()}
                >
                  {issuedCredential?.authorizationId === "self" ? "重新生成本人二维码" : "本人接送，生成二维码"}
                </Button>
                {issuedCredential?.authorizationId === "self" ? qrPanel : null}
                <Button
                  className="pickup-secondary-button"
                  disabled={creating || !!busyId || !selectedBinding?.recipientLabel}
                  onClick={() => resetForm(!delegating)}
                >
                  {delegating ? "取消填写" : "委托他人接送"}
                </Button>
                {delegating ? (
                  <>
                    <Text className="pickup-form-title">临时代接</Text>
                    <Text className="pickup-muted">只限所选日期和时段。保存后，请在下方启用授权。</Text>
                    <Text className="pickup-field-label">代接人姓名</Text>
                    <Input
                      className="pickup-picker-value pickup-input"
                      placeholder="请填写代接人姓名"
                      value={delegateName}
                      maxlength={20}
                      disabled={creating || !!busyId}
                      onInput={(event) => setDelegateName(event.detail.value)}
                    />
                    <Text className="pickup-field-label">与孩子的关系</Text>
                    <Input
                      className="pickup-picker-value pickup-input"
                      placeholder="例如外婆、叔叔"
                      value={delegateRelation}
                      maxlength={10}
                      disabled={creating || !!busyId}
                      onInput={(event) => setDelegateRelation(event.detail.value)}
                    />
                  </>
                ) : (
                  <>
                    <Text className="pickup-form-title">预约本人接送</Text>
                    <Text className="pickup-field-label">授权类型</Text>
                    <Picker
                      ariaLabel="选择授权类型"
                      mode="selector"
                      range={[...typeLabels]}
                      value={authorizationType === "TEMPORARY" ? 0 : 1}
                      onChange={(event) => {
                        const selected = Number(event.detail.value) === 0 ? "TEMPORARY" : "REGULAR";
                        setAuthorizationType(selected);
                        if (selected === "TEMPORARY") setEndDate(startDate);
                      }}
                    >
                      <View className="pickup-picker-value">
                        {authorizationType === "TEMPORARY" ? typeLabels[0] : typeLabels[1]}
                      </View>
                    </Picker>
                  </>
                )}
                <Text className="pickup-muted">
                  {authorizationType === "TEMPORARY" ? "当天有效，使用北京时间。" : "起止时间之间连续有效，使用北京时间。"}
                </Text>
                <Text className="pickup-field-label">{delegating ? "代接日期" : "开始日期"}</Text>
                <Picker
                  ariaLabel="选择开始日期"
                  mode="date"
                  start={delegating ? beijingTime().slice(0, 10) : undefined}
                  end={delegating ? beijingTime(90 * 1440).slice(0, 10) : undefined}
                  value={startDate}
                  onChange={(event) => {
                    const value = String(event.detail.value);
                    setStartDate(value);
                    if (authorizationType === "TEMPORARY") setEndDate(value);
                  }}
                >
                  <View className="pickup-picker-value">{showDate(startDate)}</View>
                </Picker>
                {authorizationType === "REGULAR" ? (
                  <>
                    <Text className="pickup-field-label">结束日期</Text>
                    <Picker
                      ariaLabel="选择结束日期"
                      mode="date"
                      value={endDate}
                      start={startDate}
                      onChange={(event) => setEndDate(String(event.detail.value))}
                    >
                      <View className="pickup-picker-value">{showDate(endDate)}</View>
                    </Picker>
                  </>
                ) : null}
                <View className="pickup-time-row">
                  <View className="pickup-time-column">
                    <Text className="pickup-field-label">开始时间</Text>
                    <Picker
                      ariaLabel="选择开始时间"
                      mode="time"
                      value={startTime}
                      onChange={(event) => setStartTime(String(event.detail.value))}
                    >
                      <View className="pickup-picker-value">{startTime}</View>
                    </Picker>
                  </View>
                  <View className="pickup-time-column">
                    <Text className="pickup-field-label">结束时间</Text>
                    <Picker
                      ariaLabel="选择结束时间"
                      mode="time"
                      value={endTime}
                      onChange={(event) => setEndTime(String(event.detail.value))}
                    >
                      <View className="pickup-picker-value">{endTime}</View>
                    </Picker>
                  </View>
                </View>
                {formError ? <Text className="pickup-form-error">{formError}</Text> : null}
                <Button
                  className="pickup-primary-button"
                  disabled={creating || !!busyId || !selectedBinding?.recipientLabel}
                  loading={creating}
                  onClick={() => void createAuthorization()}
                >
                  {delegating ? "保存临时授权" : "保存接送安排"}
                </Button>
              </>
            ) : (
              <>
                <Text className="pickup-muted">审核完成后，可在这里为孩子添加接送安排。</Text>
                <Button
                  className="pickup-secondary-button"
                  onClick={() => void Taro.navigateTo({ url: "/pages/parent/binding/index" })}
                >
                  查看关系审核
                </Button>
              </>
            )}
          </View>

          <View className="pickup-section-heading">
            <Text className="pickup-card-title">接送授权记录</Text>
            <Text className="pickup-muted">{authorizations.length} 条</Text>
          </View>

          {authorizations.length ? (
            authorizations.map((item) => (
              <View className="pickup-card" key={item.id}>
                <Text className="pickup-record-title">
                  {item.studentLabel} · {item.recipientLabel}
                </Text>
                <Text className="pickup-muted">
                  {item.type === "TEMPORARY" ? "临时接送" : "常规接送"} {showDate(item.startDate)} {item.startTime} 至 {showDate(item.endDate)} {item.endTime}（北京时间）
                </Text>
                <Text className="pickup-muted">
                  {item.startDate !== item.endDate && "起止时间之间连续有效 · "}
                  {item.status !== "REVOKED" && !isCurrentRecipient(item)
                    ? "接送人需重新核实，请联系校区"
                    : item.status === "DRAFT"
                    ? "待启用"
                    : item.status === "ACTIVE"
                      ? item.currentlyValid
                        ? "有效"
                        : "已启用，进入授权时段后请重新打开本页出码"
                      : "已撤销"}
                </Text>
                <View className="pickup-action-row">
                  {item.status === "DRAFT" && isCurrentRecipient(item) ? (
                    <Button
                      className="pickup-primary-button pickup-action-button"
                      disabled={!!busyId}
                      loading={busyId === item.id}
                      onClick={() => void confirmAuthorization(item, false)}
                    >
                      启用授权
                    </Button>
                  ) : null}
                  {item.status === "ACTIVE" ? (
                    <>
                      <Button
                        className="pickup-primary-button pickup-action-button"
                        disabled={!!busyId || !item.currentlyValid || !isCurrentRecipient(item)}
                        loading={busyId === item.id}
                        onClick={() => void issueCredential(item)}
                      >
                        生成接送二维码
                      </Button>
                      <Button
                        className="pickup-secondary-button pickup-action-button mini-danger"
                        disabled={!!busyId}
                        onClick={() => void confirmAuthorization(item, true)}
                      >
                        撤销授权
                      </Button>
                    </>
                  ) : null}
                </View>
                {issuedCredential?.authorizationId === item.id && item.currentlyValid && isCurrentRecipient(item) ? qrPanel : null}
              </View>
            ))
          ) : (
            <View className="pickup-card pickup-empty-card">
              <Text className="pickup-muted">暂无接送安排。本人可直接出码，代接请先填写临时授权。</Text>
            </View>
          )}

          <View className="pickup-section-heading">
            <Text className="pickup-card-title">接送记录</Text>
          </View>
          {records.length ? (
            records.slice(0, 10).map((record) => (
              <View className="pickup-record-row" key={record.id}>
                <Text className="pickup-record-title">
                  {record.studentLabel} · {record.recipient}
                </Text>
                <Text className="pickup-muted">
                  {showDate(record.date)} {record.time} · 已完成
                </Text>
              </View>
            ))
          ) : (
            <Text className="pickup-muted pickup-empty-records">暂无接送记录。</Text>
          )}
        </>
      ) : null}

      <Text className="pickup-footnote">
        系统会验证授权。老师现场核对孩子和接送人后，再确认离校。
      </Text>
    </View>
  );
}
