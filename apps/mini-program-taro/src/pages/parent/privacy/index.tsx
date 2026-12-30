import { beijingDateTime } from "../../../beijing-time";
import { Button, Picker, Text, View } from "@tarojs/components";
import Taro, { useDidShow, useDidHide } from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import { useOrganizationPageSession } from "../../../auth/runtime-session";
import { hasRoleAccess } from "../../../auth/role-gate";
import { selectedCampus } from "../../../campus/current-campus";
import { loadParentGuardianRelationships } from "../../../binding/parent-binding";
import { loadParentLearningSummary } from "../../../learning/parent-learning-summary";
import {
  loadGovernance,
  sendGovernanceCommand,
  operationsMessage,
  type GovernanceCatalog,
} from "../../../operations/campus-operations";
import {
  GOVERNANCE_PURPOSES,
  PRIVACY_TYPES,
  PRIVACY_STATES,
  type GovernancePurpose,
} from "../../../../../../packages/contracts/src/campus-governance";
import "../../admin/operations/index.css";
export default function Page() {
  const inviteSession = useOrganizationPageSession();
  const [data, setData] = useState<GovernanceCatalog | null>(null),
    [children, setChildren] = useState<{ id: string; label: string; bindingId: string }[]>([]),
    [selected, setSelected] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("正在读取授权资料…");
  const active = useRef(false),
    shown = useRef(false),
    locked = useRef(false),
    generation = useRef(0),
    queued = useRef(false);
  const child = children.find((c) => c.id === selected) ?? children[0];
  const clear = () => {
    setData(null);
    setChildren([]);
  };
  async function load() {
    if (locked.current) {
      queued.current = true;
      return;
    }
    locked.current = true;
    queued.current = false;
    setBusy(true);
    clear();
    const run = ++generation.current;
    try {
      const snap = await inviteSession.restore();
      if (!active.current || run !== generation.current) return;
      if (!hasRoleAccess(snap, "PARENT")) {
        void Taro.redirectTo({ url: "/pages/auth/login/index" });
        return;
      }
      const campus = selectedCampus(),
        session = inviteSession.snapshot;
      const [catalog, relations, summary] = await Promise.all([
        loadGovernance((p) => inviteSession.getAuthenticated(p), false),
        loadParentGuardianRelationships((p) => inviteSession.getAuthenticated(p)),
        loadParentLearningSummary((p) => inviteSession.getAuthenticated(p)),
      ]);
      if (
        active.current &&
        run === generation.current &&
        session === inviteSession.snapshot &&
        campus === selectedCampus()
      ) {
        setData(catalog);
        setChildren(
          relations
            .filter((r) => r.status === "ACTIVE")
            .map((r) => ({
              id: r.studentId,
              bindingId: r.sourceApplicationId,
              label:
                summary.approvedStudents.find((s) => s.studentId === r.studentId)?.studentLabel ??
                "已绑定孩子 " + r.studentId.slice(0, 8),
            })),
        );
        setMessage("已读取当前家庭范围内的授权与处理回执。");
      }
    } catch (e) {
      if (active.current && run === generation.current) {
        clear();
        setMessage(operationsMessage(e));
      }
    } finally {
      locked.current = false;
      if (active.current) {
        setBusy(false);
        if (queued.current) void load();
      }
    }
  }
  useEffect(() => {
    active.current = true;
    void load();
    return () => {
      active.current = false;
      generation.current++;
    };
  }, []);
  useDidHide(() => {
    generation.current++;
    clear();
  });
  useDidShow(() => {
    if (shown.current) void load();
    shown.current = true;
  });
  async function perform(
    title: string,
    content: string,
    command: Parameters<typeof sendGovernanceCommand>[1],
  ) {
    if (locked.current) return;
    const session = inviteSession.snapshot,
      campus = selectedCampus(),
      run = generation.current;
    const confirmed = await Taro.showModal({
      title,
      content,
      confirmText: "确认",
      cancelText: "取消",
    });
    if (
      !confirmed.confirm ||
      !active.current ||
      run !== generation.current ||
      session !== inviteSession.snapshot ||
      campus !== selectedCampus()
    )
      return;
    locked.current = true;
    setBusy(true);
    let reload = false;
    try {
      await sendGovernanceCommand((p, b) => inviteSession.postAuthenticated(p, b), command);
      reload = true;
    } catch (e) {
      if (active.current) {
        clear();
        setMessage(operationsMessage(e));
      }
    } finally {
      locked.current = false;
      if (active.current) setBusy(false);
    }
    if ((reload || queued.current) && active.current) await load();
  }
  return (
    <View className="ops-page">
      <Button className="parent-return" onClick={() => void Taro.reLaunch({ url: "/pages/parent/home/index" })}>返回首页</Button>
      <View className="ops-card mini-page-hero">
        <Text className="ops-title">授权与隐私</Text>
        <Text className="ops-copy">按孩子核对资料用途，查看机构对隐私申请的处理反馈。</Text>
      </View>
      <Text className="ops-copy" aria-live="polite">
        {message}
      </Text>
      {!data && !busy && <Button className="mini-refresh-button" onClick={() => void load()}>重试</Button>}
      {data && child ? (
        <>
          <Picker
            mode="selector"
            range={children.map((c) => c.label)}
            value={Math.max(
              0,
              children.findIndex((c) => c.id === child.id),
            )}
            disabled={busy}
            onChange={(e) => setSelected(children[Number(e.detail.value)]?.id ?? "")}
          >
            <View className="ops-field">孩子：{child.label}</View>
          </Picker>
          {(Object.keys(GOVERNANCE_PURPOSES) as GovernancePurpose[]).map((key) => {
            const policy = GOVERNANCE_PURPOSES[key],
              history = data.consents.filter(
                (c) => c.bindingId === child.bindingId && c.purposeKey === key,
              ),
              consent = history[history.length - 1],
              activeConsent = consent?.status === "ACTIVE";
            return (
              <View className="ops-card" key={key}>
                <Text className="ops-heading">
                  {policy.title} · {activeConsent ? "已授权" : consent ? "已撤回" : "未授权"}
                </Text>
                <Text className="ops-copy">{policy.necessity}</Text>
                <Text className="ops-copy">
                  涉及资料：{policy.dataClasses.join("、")}。每{policy.retentionDays}
                  天人工复核，不会自动删除。
                </Text>
                {consent && (
                  <Text className="ops-copy">
                    留存状态：
                    {consent.retentionStatus === "REQUIRED_HOLD"
                      ? "已记录保留复核"
                      : consent.retentionStatus === "WITHIN_PERIOD"
                        ? "复核周期内"
                        : "待复核"}
                    。{consent.retentionOutcomeNotice ?? "尚无额外处理反馈"}
                    {!activeConsent ? " 授权已撤回，留存复核不会恢复授权。" : ""}
                  </Text>
                )}
                {activeConsent && consent ? (
                  <>
                    <Button className="mini-danger"
                      disabled={busy}
                      onClick={() =>
                        void perform(
                          "撤回授权",
                          "撤回后停止该项用途；学习授权撤回会结束相关进行中练习。已有业务资料仍由机构按规定处理。",
                          {
                            admin: false,
                            kind: "consents",
                            action: "revoke",
                            id: consent.id,
                            input: { version: consent.version },
                          },
                        )
                      }
                    >
                      撤回授权
                    </Button>
                  </>
                ) : (
                  <Button
                    className="ops-primary"
                    disabled={busy}
                    onClick={() =>
                      void perform(
                        "确认授权",
                        "请确认已阅读本页的" + policy.title + "用途、资料范围及留存复核说明。",
                        {
                          admin: false,
                          kind: "consents",
                          action: "create",
                          input: {
                            bindingId: child.bindingId,
                            purposeKey: key,
                            noticeVersion: policy.noticeVersion,
                            confirmed: true,
                          },
                        },
                      )
                    }
                  >
                    确认并授权
                  </Button>
                )}
              </View>
            );
          })}
          <View className="ops-card">
            <Text className="ops-heading">隐私申请</Text>
            <Text className="ops-copy">申请交给机构人工处理。收到反馈不代表资料已被删除。</Text>
            {Object.entries(PRIVACY_TYPES).map(([key, label]) => (
              <Button
                key={key}
                disabled={
                  busy ||
                  data.privacy.some(
                    (r) =>
                      r.bindingId === child.bindingId &&
                      r.type === key &&
                      ["SUBMITTED", "IN_REVIEW"].includes(r.status),
                  )
                }
                onClick={() =>
                  void perform(
                    "提交" + label + "申请",
                    "请确认向机构提交该项申请。本次提交不会直接更改或删除业务资料。",
                    {
                      admin: false,
                      kind: "privacy-requests",
                      action: "create",
                      input: { bindingId: child.bindingId, type: key },
                    },
                  )
                }
              >
                {label}
              </Button>
            ))}
          </View>
          {data.privacy
            .filter((r) => r.bindingId === child.bindingId)
            .map((r) => (
              <View className="ops-card" key={r.id}>
                <Text className="ops-heading">
                  {PRIVACY_TYPES[r.type]} · {PRIVACY_STATES[r.status]}
                </Text>
                <Text className="ops-copy">
                  提交时间：{beijingDateTime(r.createdAt)}
                </Text>
                {r.response && <Text className="ops-copy">机构反馈：{r.response}</Text>}
                {["SUBMITTED", "IN_REVIEW"].includes(r.status) && (
                  <Button className="mini-danger"
                    disabled={busy}
                    onClick={() =>
                      void perform("撤回申请", "撤回尚未完成的隐私申请，不影响原有业务资料。", {
                        admin: false,
                        kind: "privacy-requests",
                        action: "withdraw",
                        id: r.id,
                        input: { version: r.version },
                      })
                    }
                  >
                    撤回申请
                  </Button>
                )}
              </View>
            ))}
        </>
      ) : data ? (
        <Text className="ops-copy">暂无有效绑定，请先申请孩子关系并等待审核。</Text>
      ) : null}
      <Button onClick={() => void Taro.navigateTo({ url: "/pages/parent/binding/index" })}>
        孩子关系
      </Button>
      <Button onClick={() => void Taro.navigateTo({ url: "/pages/account/index" })}>
        我的账号
      </Button>
    </View>
  );
}
