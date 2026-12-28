import { Button, Image, Checkbox, CheckboxGroup, Picker, Text, View } from "@tarojs/components";
import Taro, { useDidShow, useDidHide } from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import { useOrganizationPageSession } from "../../../auth/runtime-session";
import { hasRoleAccess } from "../../../auth/role-gate";
import {
  loadParentBindingApplications,
  loadParentBindingOptions,
  loadParentGuardianRelationships,
  canSubmitParentBinding,
  releaseParentGuardianRelationship,
  submitParentBinding,
  toggleParentBindingConsent,
  type ParentBindingApplication,
  type ParentBindingOption,
  type ParentBindingReceipt,
  type ParentGuardianRelationship,
} from "../../../binding/parent-binding";
import "./index.css";

type PageStatus = "LOADING" | "READY" | "ERROR";

function errorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && "statusCode" in error) {
    const statusCode = Number(error.statusCode);
    if (statusCode === 401) return "登录状态已过期，请重新登录后提交。";
    if (statusCode === 403) return "当前账号没有管理关系的权限。";
    if (statusCode === 409) return "关系状态已变化，请重新读取后再试。";
    if (statusCode === 503) return "机构服务暂未连接，请稍后再试。";
  }
  return "关系操作暂时无法完成，请稍后重试。";
}

export default function ParentBindingPage() {
  const inviteSession = useOrganizationPageSession();
  const [status, setStatus] = useState<PageStatus>("LOADING");
  const [message, setMessage] = useState("正在读取监护关系和申请记录…");
  const [options, setOptions] = useState<ParentBindingOption[]>([]);
  const [applications, setApplications] = useState<ParentBindingApplication[]>([]);
  const [relationships, setRelationships] = useState<ParentGuardianRelationship[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [submitted, setReceipt] = useState<ParentBindingReceipt | null>(null);
  const receiptOwner = useRef<object | null>(null);
  const identity = () => inviteSession.preferenceScope?.() ?? inviteSession.snapshot;
  const receipt = status !== "LOADING" && hasRoleAccess(inviteSession.snapshot, "PARENT") &&
    identity() === receiptOwner.current ? submitted : null;
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const mounted = useRef(false);
  const generation = useRef(0);
  const operationInFlight = useRef(false);
  const owner = useRef<typeof inviteSession.snapshot | null>(null);
  const hidden = useRef(false);
  const refreshOnReturn = useRef(false);

  useEffect(() => {
    mounted.current = true;
    void loadOptions();
    return () => { mounted.current = false; generation.current++; };
  }, []);

  useDidHide(() => {
    hidden.current = true;
    generation.current++;
    refreshOnReturn.current = true;
    owner.current = null;
    setOptions([]);
    setApplications([]);
    setRelationships([]);
    setSelectedId("");
    setConsent(false);
    setStatus("LOADING");
  });
  useDidShow(() => {
    hidden.current = false;
    if (refreshOnReturn.current) void loadOptions();
  });

  function sameVisit(epoch: number) {
    return mounted.current && !hidden.current && generation.current === epoch;
  }
  function finish(changed = false) {
    operationInFlight.current = false;
    if (!mounted.current) return;
    setBusy(false);
    if (!hidden.current && (changed || refreshOnReturn.current)) void loadOptions();
  }
  function actionGuard() {
    const epoch = generation.current;
    const session = owner.current;
    return () => sameVisit(epoch) && !!session && inviteSession.snapshot === session && hasRoleAccess(session, "PARENT");
  }

  async function loadOptions() {
    if (operationInFlight.current || hidden.current) return;
    const epoch = ++generation.current;
    refreshOnReturn.current = false;
    owner.current = null;
    operationInFlight.current = true;
    setBusy(true);
    setStatus("LOADING");
    try {
      const session = await inviteSession.restore();
      if (!sameVisit(epoch)) return;
      if (!hasRoleAccess(session, "PARENT")) {
        void Taro.redirectTo({ url: "/pages/auth/login/index" });
        return;
      }
      const get = (path: string) => inviteSession.getAuthenticated(path);
      const [next, existing, existingRelationships] = await Promise.all([
        loadParentBindingOptions(get),
        loadParentBindingApplications(get),
        loadParentGuardianRelationships(get, true),
      ]);
      if (!sameVisit(epoch)) return;
      if (session !== inviteSession.snapshot) throw new Error("账号已变化，请重新进入。");
      owner.current = session;
      const active = new Set<string>();
      for (const link of existingRelationships) {
        const source = existing.find((item) => item.id === link.sourceApplicationId);
        if (source?.studentId !== link.studentId || source.status !== "APPROVED")
          throw new Error("监护关系与申请记录不一致。");
        if (link.status !== "ACTIVE") continue;
        if (active.has(link.studentId)) throw new Error("监护关系重复。");
        active.add(link.studentId);
      }
      setOptions(next);
      setApplications(existing);
      setRelationships(existingRelationships);
      setReceipt(null);
      setConsent(false);
      setSelectedId((current) =>
        next.some((option) => option.id === current)
          ? current
          : next.find((option) => canSubmitParentBinding(option.id, existing, existingRelationships))?.id ??
            next[0]?.id ?? "",
      );
      setMessage(
        active.size && !next.some((option) => !active.has(option.id))
          ? "已绑定的孩子无需重复申请。"
          : next.length
            ? "请选择需要申请关联的学生。"
            : "当前账号暂无新的关联邀请。",
      );
      setStatus("READY");
    } catch (error) {
      if (!sameVisit(epoch)) return;
      setOptions([]);
      setApplications([]);
      setRelationships([]);
      setSelectedId("");
      setConsent(false);
      setMessage(errorMessage(error));
      setStatus("ERROR");
    } finally {
      finish();
    }
  }

  async function submit() {
    if (operationInFlight.current || busy || receipt || status !== "READY" || !consent || !canSubmit) return;
    if (!hasRoleAccess(inviteSession.snapshot, "PARENT")) {
      void Taro.redirectTo({ url: "/pages/auth/login/index" });
      return;
    }
    const canApply = actionGuard();
    if (!canApply()) return void loadOptions();
    operationInFlight.current = true;
    setBusy(true);
    try {
      const next = await submitParentBinding(
        (path, body) => inviteSession.postAuthenticated(path, body),
        selectedId,
        consent,
      );
      if (!canApply()) return;
      receiptOwner.current = identity();
      setReceipt(next);
      setApplications((current) => [
        ...current,
        {
          id: next.id,
          studentId: selectedId,
          status: "PENDING",
          version: next.version,
          submittedAt: next.submittedAt,
          reviewedAt: null,
        },
      ]);
      setMessage("申请已提交，等待机构审核。审核完成后可在家长首页查看结果。");
    } catch (error) {
      if (!canApply()) return;
      setMessage(errorMessage(error));
    } finally {
      finish(!canApply());
    }
  }

  async function withdraw(application: ParentBindingApplication) {
    if (busy || operationInFlight.current || application.status !== "PENDING") return;
    const canApply = actionGuard();
    if (!canApply()) return void loadOptions();
    operationInFlight.current = true;
    setBusy(true);
    try {
      const choice = await Taro.showModal({ title: "撤回绑定申请", content: "撤回后可重新发起申请。" });
      if (!choice.confirm || !canApply()) return;
      await inviteSession.postAuthenticated("/guardian-binding/applications/" + application.id + "/withdraw", { version: application.version });
      if (!canApply()) return;
      const rows = await loadParentBindingApplications(path => inviteSession.getAuthenticated(path));
      if (!rows.some(row => row.id === application.id && row.status === "WITHDRAWN" && row.version === application.version + 1))
        throw new Error("暂时无法确认撤回状态，请重新进入页面核对。");
      if (canApply()) {
        setApplications(rows);
        setReceipt(null);
        setMessage("绑定申请已撤回。");
      }
    } catch (error) {
      if (canApply()) setMessage(errorMessage(error));
    } finally {
      finish(!canApply());
    }
  }

  async function releaseRelationship(relationship: ParentGuardianRelationship) {
    if (operationInFlight.current || busy || relationship.status !== "ACTIVE") return;
    if (!hasRoleAccess(inviteSession.snapshot, "PARENT")) {
      void Taro.redirectTo({ url: "/pages/auth/login/index" });
      return;
    }
    const canApply = actionGuard();
    if (!canApply()) return void loadOptions();
    operationInFlight.current = true;
    setBusy(true);
    try {
      const confirmation = await Taro.showModal({
        title: "解除监护关系",
        content: options.some((option) => option.id === relationship.studentId)
          ? "解除后可重新提交关系申请，新申请需要再次经过机构审核。确认继续吗？"
          : "解除后如需重新绑定，请联系校区获取邀请。确认继续吗？",
        confirmText: "确认解除",
        confirmColor: "#82B435",
        cancelText: "再想一想",
      });
      if (!confirmation.confirm || !canApply()) return;
      const updated = await releaseParentGuardianRelationship(
        (path) => inviteSession.getAuthenticated(path),
        (path, body) => inviteSession.postAuthenticated(path, body),
        relationship.id,
        relationship.version,
        true,
      );
      if (!canApply()) return;
      setRelationships((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
      setMessage("监护关系已解除，并已核对最新状态。");
    } catch (error) {
      if (canApply()) setMessage(errorMessage(error));
    } finally {
      finish(!canApply());
    }
  }

  function returnToParent() {
    void Taro.reLaunch({ url: "/pages/parent/home/index" });
  }

  const selectedLabel = options.find((option) => option.id === selectedId)?.label ?? "请选择学生";
  const selectedApplication = applications
    .filter((item) => item.studentId === selectedId)
    .sort((left, right) => left.submittedAt.localeCompare(right.submittedAt))
    .slice(-1)[0];
  const selectedRelationship = relationships.find(
    (item) => item.sourceApplicationId === selectedApplication?.id,
  );
  const canSubmit = options.some((option) => option.id === selectedId) &&
    canSubmitParentBinding(selectedId, applications, relationships);
  const studentLabels = new Map(options.map((option) => [option.id, option.label]));
  for (const link of relationships) {
    if (link.status === "ACTIVE" && link.studentLabel)
      studentLabels.set(link.studentId, [link.studentLabel, link.classLabel].filter(Boolean).join(" · "));
  }
  const isReapplication =
    canSubmit &&
    selectedApplication?.status === "APPROVED" &&
    selectedRelationship?.status === "RELEASED";
  const applicationStatus: Record<ParentBindingApplication["status"], string> = {
    PENDING: "等待机构审核",
    APPROVED: "审核已通过",
    REJECTED: "审核未通过",
    WITHDRAWN: "已撤回",
  };
  const relationshipStatus: Record<ParentGuardianRelationship["status"], string> = {
    ACTIVE: "监护关系已建立",
    RELEASED: "监护关系已结束",
  };

  return (
    <View className="parent-binding-page">
      <Button className="parent-return" onClick={returnToParent}>
        返回首页
      </Button>
      <View className="binding-brand">
        {inviteSession.brand.logo ? <Image className="binding-brand-logo" src={inviteSession.brand.logo} mode="aspectFit" ariaLabel={inviteSession.brand.name} /> : <Text>{inviteSession.brand.name}</Text>}
      </View>

      <View className="binding-intro">
        <Text className="binding-eyebrow">家长服务</Text>
        <Text className="binding-title">家长关系绑定</Text>
        <Text className="binding-copy">
          查看已绑定的孩子和申请进度。关联其他孩子时，请先联系校区获取邀请。
        </Text>
      </View>

      <View className="binding-card binding-relationships">
        <Text className="binding-section-title">监护关系</Text>
        {status === "LOADING" ? (
          <Text className="binding-message">正在读取已审核的关系…</Text>
        ) : null}
        {status === "READY" && relationships.length === 0 ? (
          <Text className="binding-message">当前账号没有已审核的监护关系。</Text>
        ) : null}
        {status === "READY" && relationships.map((relationship) => (
          <View className="binding-relationship-row" key={relationship.id}>
            <View className="binding-relationship-summary">
              <Text className="binding-application-name">
                {relationship.status === "ACTIVE"
                  ? studentLabels.get(relationship.studentId) ?? "已绑定孩子"
                  : "已解除的监护关系"}
              </Text>
              <Text className="binding-message">
                {relationshipStatus[relationship.status]} · 审核时间：
                {new Date(relationship.approvedAt).toLocaleString("zh-CN")}
              </Text>
            </View>
            {relationship.status === "ACTIVE" ? (
              <Button
                className="binding-release-button mini-danger"
                disabled={busy || status !== "READY"}
                loading={busy}
                onClick={() => void releaseRelationship(relationship)}
              >
                解除关系
              </Button>
            ) : (
              <Text className="binding-ended-label">已结束</Text>
            )}
          </View>
        ))}
      </View>

      <View className="binding-card">
        {options.length > 0 && status === "READY" && <Text className="binding-section-title">选择学生</Text>}
        {status === "LOADING" ? <Text className="binding-message">正在更新申请记录…</Text> : null}
        {status === "ERROR" ? (
          <View>
            <Text className="binding-message">{message}</Text>
            <Button className="binding-secondary-button mini-refresh-button" onClick={() => void loadOptions()}>
              重新读取
            </Button>
          </View>
        ) : null}
        {status === "READY" && options.length > 0 && !receipt ? (
          <Picker
            mode="selector"
            range={options.map((option) => option.label)}
            value={Math.max(
              0,
              options.findIndex((option) => option.id === selectedId),
            )}
            onChange={(event) => {
              const selected = options[Number(event.detail.value)];
              if (selected) {
                setSelectedId(selected.id);
                setConsent(false);
              }
            }}
          >
            <View className="binding-picker">
              <Text className="binding-picker-label">{selectedLabel}</Text>
              <Text className="binding-picker-arrow">⌄</Text>
            </View>
          </Picker>
        ) : null}
        {status === "READY" && canSubmit && !receipt ? (
          <View className="binding-consent-row">
            <CheckboxGroup
              className="binding-consent-control"
              onChange={(event) => setConsent(event.detail.value.includes("guardian-consent"))}
            >
              <Checkbox id="guardian-consent" value="guardian-consent" checked={consent} color="#82B435" />
            </CheckboxGroup>
            <Text
              className="binding-consent-copy"
              onClick={() => setConsent((current) => toggleParentBindingConsent(current))}
            >
                我确认申请与所选学生建立监护人关系，并同意提交机构审核。
            </Text>
          </View>
        ) : null}
        {receipt ? (
          <View className="binding-receipt">
            <Text className="binding-receipt-title">申请已提交</Text>
            <Text className="binding-message">审核状态：等待机构审核</Text>
            <Text className="binding-message">
              提交时间：{new Date(receipt.submittedAt).toLocaleString("zh-CN")}
            </Text>
          </View>
        ) : null}
        {selectedApplication && !receipt ? (
          <View className="binding-existing-status">
            <Text className="binding-receipt-title">该学生已有申请</Text>
            <Text className="binding-message">
              审核状态：{applicationStatus[selectedApplication.status]}
            </Text>
            <Text className="binding-message">
              提交时间：{new Date(selectedApplication.submittedAt).toLocaleString("zh-CN")}
            </Text>
            {selectedApplication.reviewedAt ? (
              <Text className="binding-message">
                审核时间：{new Date(selectedApplication.reviewedAt).toLocaleString("zh-CN")}
              </Text>
            ) : null}
          </View>
        ) : null}
        {status === "READY" && applications.some(item => studentLabels.has(item.studentId)) ? (
          <View className="binding-application-list">
            <Text className="binding-section-title">关系申请记录</Text>
            {applications.map((application) => {
              const label = studentLabels.get(application.studentId);
              if (!label) return null;
              return (
                <View className="binding-application-row" key={application.id}>
                  <Text className="binding-application-name">{label}</Text>
                  <Text className="binding-message">{applicationStatus[application.status]}</Text>
                  {application.status === "PENDING" && <Button className="mini-danger" disabled={busy} onClick={() => void withdraw(application)}>撤回申请</Button>}
                </View>
              );
            })}
          </View>
        ) : null}
        <Text className="binding-message">{status === "READY" && !receipt ? message : ""}</Text>
        {status === "READY" && canSubmit && !receipt ? (
          <Button
            className="binding-primary-button"
            disabled={busy || !consent}
            loading={busy}
            onClick={() => void submit()}
          >
            {isReapplication ? "重新申请关系" : "提交关系申请"}
          </Button>
        ) : null}
      </View>

      <Button onClick={()=>void Taro.navigateTo({url:"/pages/parent/privacy/index"})}>授权与隐私</Button>
      {canSubmit && !receipt && <Text className="binding-footnote">
        提交后由机构审核，请核对孩子及监护关系。
      </Text>}
    </View>
  );
}
