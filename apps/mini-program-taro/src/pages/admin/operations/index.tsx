import { TeacherLeaves } from "../../../components/teacher-leaves";
import { Button, Picker, Text, Textarea, View } from "@tarojs/components";
import Taro, { useDidShow, useDidHide } from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import { useOrganizationPageSession } from "../../../auth/runtime-session";
import { hasRoleAccess } from "../../../auth/role-gate";
import { selectedCampus } from "../../../campus/current-campus";
import { resolveWebsiteIdentity } from "../../../../../../packages/contracts/src/website-role";
import { type LearningSafetyReport } from "../../../../../../packages/contracts/src/campus-operations";
import {
  PRIVACY_TYPES,
  PRIVACY_STATES,
  governanceExact,
} from "../../../../../../packages/contracts/src/campus-governance";
import {
  STAFF_OPERATION_FIELDS,
  STAFF_OPERATION_STATES,
  type StaffOperationKind,
  type StaffOperationRecord,
  type CampusStaffCatalog,
} from "../../../../../../packages/contracts/src/campus-staff-operations";
import {
  PLATFORM_CASE_CATEGORIES,
  PLATFORM_CASE_STATES,
  type PlatformCatalog,
} from "../../../../../../packages/contracts/src/platform-operations";
import {
  loadGovernance,
  sendGovernanceCommand,
  loadLearningSafety,
  loadStaffOperations,
  createStaffOperation,
  updateStaffOperation,
  loadPlatformOperations,
  updatePlatformCase,
  operationsMessage,
  type GovernanceCatalog,
} from "../../../operations/campus-operations";
import "./index.css";
const labels = {
  learning: "学习安全",
  consents: "数据授权",
  privacy: "隐私申请",
  staff: "老师工作管理",
  leaves: "老师请假审批",
  platform: "平台支持",
} as const;
type Tab = keyof typeof labels;
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const fieldLabels: Record<string, string> = {
  staffId: "老师",
  period: "月份",
  category: "记录分类",
  responsibleRole: "负责人岗位",
  area: "复核方向",
  outcome: "人工复核情况",
  supportAction: "后续支持",
  position: "招聘岗位",
  source: "来源渠道",
  nextFollowUpDate: "下次跟进日期",
};
// Non-secret client idempotency reference. It grants no access or identity.
const recordId = () =>
  "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const n = Math.floor(Math.random() * 16);
    return (c === "x" ? n : (n & 3) | 8).toString(16);
  });
function draftFor(
  kind: StaffOperationKind,
  staff: CampusStaffCatalog["staff"],
): Record<string, string> {
  const first = staff.find((s) => s.active)?.id ?? "";
  return kind === "MATERIAL"
    ? {
        staffId: first,
        period: today().slice(0, 7),
        category: "TRAINING_COMPLETED",
        responsibleRole: "CAMPUS_OWNER",
      }
    : kind === "REVIEW"
      ? {
          staffId: first,
          period: today().slice(0, 7),
          area: "CLASSROOM_SUPPORT",
          outcome: "ROUTINE_PROGRESS",
          supportAction: "NONE",
        }
      : {
          position: "TEACHER",
          source: "EMPLOYEE_REFERRAL",
          responsibleRole: "CAMPUS_OWNER",
          nextFollowUpDate: today(),
        };
}
function nextStates(row: StaffOperationRecord): string[] {
  return row.kind === "MATERIAL"
    ? row.status === "PENDING_REVIEW"
      ? ["REVIEWED", "NEEDS_FOLLOW_UP"]
      : row.status === "NEEDS_FOLLOW_UP"
        ? ["REVIEWED"]
        : []
    : row.kind === "REVIEW"
      ? row.status === "PENDING_REVIEW"
        ? ["CONFIRMED", "FOLLOW_UP"]
        : row.status === "FOLLOW_UP"
          ? ["CONFIRMED"]
          : []
      : row.status === "CLOSED"
        ? []
        : [
            {
              TO_CONTACT: "CONTACTED",
              CONTACTED: "INTERVIEW_SCHEDULED",
              INTERVIEW_SCHEDULED: "INTERVIEW_COMPLETED",
              INTERVIEW_COMPLETED: "OFFERED",
            }[row.status] ?? "CLOSED",
            ...(row.status === "OFFERED" ? [] : ["CLOSED"]),
          ];
}
export default function Page() {
  const inviteSession = useOrganizationPageSession();
  const [tab, setTab] = useState<Tab>("learning"),
    [platformEnabled, setPlatformEnabled] = useState(false),
    [from, setFrom] = useState(today()),
    [to, setTo] = useState(today()),
    [learning, setLearning] = useState<LearningSafetyReport | null>(null),
    [governance, setGovernance] = useState<GovernanceCatalog | null>(null),
    [staff, setStaff] = useState<CampusStaffCatalog | null>(null),
    [platform, setPlatform] = useState<PlatformCatalog | null>(null),
    [responses, setResponses] = useState<Record<string, string>>({}),
    [kind, setKind] = useState<StaffOperationKind>("MATERIAL"),
    [draft, setDraft] = useState<Record<string, string>>(draftFor("MATERIAL", [])),
    [visible, setVisible] = useState(50),
    [message, setMessage] = useState("正在确认管理权限…"),
    [busy, setBusy] = useState(false);
  const active = useRef(false),
    shown = useRef(false),
    locked = useRef(false),
    generation = useRef(0),
    queued = useRef(false),
    intent = useRef(recordId()),
    selectedTab = useRef<Tab>("learning");
  const [leaveReady, setLeaveReady] = useState(false);
  const clear = () => {
    setLeaveReady(false);
    setLearning(null);
    setGovernance(null);
    setStaff(null);
    setPlatform(null);
    setResponses({});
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
    const run = ++generation.current,
      chosen = selectedTab.current;
    try {
      const snap = await inviteSession.restore();
      if (!active.current || run !== generation.current) return;
      if (!hasRoleAccess(snap, "ADMIN")) {
        void Taro.redirectTo({ url: "/pages/auth/login/index" });
        return;
      }
      const session = inviteSession.snapshot,
        campus = selectedCampus(),
        me = resolveWebsiteIdentity(await inviteSession.getAuthenticated("/me"));
      if (me?.role !== "admin") throw Object.assign(new Error(), { statusCode: 403 });
      const access = await inviteSession
        .getAuthenticated("/admin/platform-operations/access")
        .catch(() => ({ enabled: false }));
      const enabled = governanceExact(access, ["enabled"]) && access.enabled === true;
      if (chosen === "platform" && !enabled) throw Object.assign(new Error(), { statusCode: 403 });
      const result =
        chosen === "learning"
          ? await loadLearningSafety((p) => inviteSession.getAuthenticated(p), { from, to })
          : chosen === "consents" || chosen === "privacy"
            ? await loadGovernance((p) => inviteSession.getAuthenticated(p), true)
            : chosen === "staff"
              ? await loadStaffOperations((p) => inviteSession.getAuthenticated(p))
              : chosen === "leaves" ? null : await loadPlatformOperations((p) => inviteSession.getAuthenticated(p));
      if (
        active.current &&
        run === generation.current &&
        session === inviteSession.snapshot &&
        campus === selectedCampus()
      ) {
        setPlatformEnabled(enabled);
        setVisible(50);
        if (chosen === "learning") setLearning(result as LearningSafetyReport);
        else if (chosen === "consents" || chosen === "privacy")
          setGovernance(result as GovernanceCatalog);
        else if (chosen === "staff") {
          setStaff(result as CampusStaffCatalog);
          setDraft((prior) => ({
            ...draftFor(kind, (result as CampusStaffCatalog).staff),
            ...prior,
            staffId:
              prior.staffId || (result as CampusStaffCatalog).staff.find((s) => s.active)?.id || "",
          }));
        } else if (chosen === "leaves") setLeaveReady(true);
        else setPlatform(result as PlatformCatalog);
        setMessage("已读取当前权限范围内的资料。");
      }
    } catch (e) {
      if (active.current && run === generation.current) {
        clear();
        setPlatformEnabled(false);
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
    setMessage("请刷新以重新确认当前范围。");
  });
  useDidShow(() => {
    if (shown.current) void load();
    shown.current = true;
  });
  async function perform(title: string, work: () => Promise<unknown>) {
    if (locked.current) return;
    const snap = inviteSession.snapshot,
      campus = selectedCampus(),
      run = generation.current;
    const answer = await Taro.showModal({
      title,
      content:
        "请核对当前校区、记录及本次处理。操作会保留人工处理历史，不会自动删除资料或决定人员权益。",
      confirmText: "确认",
      cancelText: "取消",
    });
    if (
      !answer.confirm ||
      !active.current ||
      run !== generation.current ||
      snap !== inviteSession.snapshot ||
      campus !== selectedCampus()
    )
      return;
    locked.current = true;
    setBusy(true);
    let reload = false;
    try {
      await work();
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
    if (active.current && (reload || queued.current)) await load();
  }
  const post = (p: string, b: unknown) => inviteSession.postAuthenticated(p, b);
  const tabs = (Object.keys(labels) as Tab[]).filter(t => (t !== "platform" || platformEnabled) && (t !== "leaves" || inviteSession.organization?.license?.features?.includes("attendance")));
  const canEdit = (row: StaffOperationRecord) =>
    row.staffId === null || staff?.staff.some((s) => s.id === row.staffId && s.active);
  return (
    <View className="ops-page">
      <View className="ops-card mini-page-hero">
        <Text className="ops-title">{labels[tab]}</Text>
        <Text className="ops-copy">按账号和所选校区查看资料，逐项人工核对。</Text>
      </View>
      <Picker
        mode="selector"
        range={tabs.map((t) => labels[t])}
        value={Math.max(0, tabs.indexOf(tab))}
        disabled={busy}
        onChange={(e) => {
          const next = tabs[Number(e.detail.value)];
          if (next) {
            selectedTab.current = next;
            setTab(next);
            void load();
          }
        }}
      >
        <View className="ops-field">功能：{labels[tab]}</View>
      </Picker>
      <Text className="ops-copy" aria-live="polite">
        {message}
      </Text>
      {tab === "leaves" && leaveReady ? <TeacherLeaves mode="admin" /> :
        <Button className="mini-refresh-button" disabled={busy} onClick={() => void load()}>
          刷新资料
        </Button>}
      {tab === "learning" && (
        <View className="ops-card">
          <Picker
            mode="date"
            value={from}
            disabled={busy}
            onChange={(e) => setFrom(e.detail.value)}
          >
            <View className="ops-field">开始日期：{from}</View>
          </Picker>
          <Picker mode="date" value={to} disabled={busy} onChange={(e) => setTo(e.detail.value)}>
            <View className="ops-field">结束日期：{to}</View>
          </Picker>
          <Button className="mini-primary" disabled={busy} onClick={() => void load()}>
            应用筛选
          </Button>
          {learning && (
            <>
              <Text className="ops-heading">学习会话：{learning.counts.sessions}</Text>
              <Text className="ops-copy">
                进行中 {learning.counts.active} · 完成 {learning.counts.completed} · 关闭{" "}
                {learning.counts.closed} · 到期 {learning.counts.expired}
              </Text>
              <Text className="ops-copy">
                主练习尝试 {learning.counts.mainAttempts} 次，错误 {learning.counts.wrongAttempts}{" "}
                次；巩固 {learning.counts.practiceAnswers} 次，正确{" "}
                {learning.counts.practiceCorrect} 次。
              </Text>
              {Object.entries({
                answerError: "作答错误率",
                hintContinuation: "提示后继续作答",
                practiceCompletion: "巩固完成率",
                practiceAccuracy: "巩固正确率",
              }).map(([key, label]) => {
                const r = learning.rates[key as keyof typeof learning.rates];
                return (
                  <Text className="ops-copy" key={key}>
                    {label}：{r.percent === null ? "暂无样本" : r.percent + "%"}（{r.numerator}/
                    {r.denominator}）
                  </Text>
                );
              })}
              <Text className="ops-copy">
                严重安全事件和实际教师接手尚无记录来源，未计为零。更新：
                {new Date(learning.asOf).toLocaleString("zh-CN")}
              </Text>
            </>
          )}
        </View>
      )}
      {tab === "consents" &&
        governance?.consents.slice(0, visible).map((row) => (
          <View className="ops-card" key={row.id}>
            <Text className="ops-heading">
              {row.purposeTitle} · {row.status === "ACTIVE" ? "已授权" : "已撤回"}
            </Text>
            <Text className="ops-copy">
              记录 {row.id.slice(0, 8)} · 授权版本 {row.version} · 复核版本 {row.reviewVersion}
            </Text>
            <Text className="ops-copy">{row.necessity}</Text>
            <Text className="ops-copy">{row.retentionOutcomeNotice ?? "尚无留存复核反馈"}</Text>
            {(["REVIEWED", "REQUIRED_HOLD"] as const).map((action) => (
              <Button
                key={action}
                disabled={busy}
                onClick={() =>
                  void perform("记录留存复核", () =>
                    sendGovernanceCommand(post, {
                      admin: true,
                      kind: "consents",
                      action: "review",
                      id: row.id,
                      input: {
                        version: row.version,
                        reviewVersion: row.reviewVersion,
                        action,
                        confirmed: true,
                      },
                    }),
                  )
                }
              >
                {action === "REVIEWED" ? "记录已复核" : "记录保留复核"}
              </Button>
            ))}
          </View>
        ))}
      {tab === "privacy" &&
        governance?.privacy.slice(0, visible).map((row) => (
          <View className="ops-card" key={row.id}>
            <Text className="ops-heading">
              {PRIVACY_TYPES[row.type]} · {PRIVACY_STATES[row.status]}
            </Text>
            <Text className="ops-copy">
              记录 {row.id.slice(0, 8)} · 版本 {row.version}
            </Text>
            {row.response && <Text className="ops-copy">{row.response}</Text>}
            {row.status === "SUBMITTED" ? (
              <Button
                disabled={busy}
                onClick={() =>
                  void perform("受理隐私申请", () =>
                    sendGovernanceCommand(post, {
                      admin: true,
                      kind: "privacy-requests",
                      action: "review",
                      id: row.id,
                      input: {
                        version: row.version,
                        action: "START",
                        response: null,
                        confirmed: true,
                      },
                    }),
                  )
                }
              >
                受理申请
              </Button>
            ) : row.status === "IN_REVIEW" ? (
              <>
                <Textarea
                  value={responses[row.id] ?? ""}
                  maxlength={500}
                  placeholder="填写具体处理反馈；不把此回执当作删除证明"
                  onInput={(e) => setResponses((v) => ({ ...v, [row.id]: e.detail.value }))}
                />
                <Button
                  className="ops-primary"
                  disabled={busy || !responses[row.id]?.trim()}
                  onClick={() =>
                    void perform("发送处理反馈", () =>
                      sendGovernanceCommand(post, {
                        admin: true,
                        kind: "privacy-requests",
                        action: "review",
                        id: row.id,
                        input: {
                          version: row.version,
                          action: "RESPOND",
                          response: responses[row.id]?.trim(),
                          confirmed: true,
                        },
                      }),
                    )
                  }
                >
                  发送处理反馈
                </Button>
              </>
            ) : null}
          </View>
        ))}
      {tab === "staff" && staff && (
        <>
          <View className="ops-card">
            <Text className="ops-heading">登记人工记录</Text>
            <Picker
              mode="selector"
              range={["支持材料", "人工复核", "招聘跟进"]}
              value={(["MATERIAL", "REVIEW", "RECRUITMENT"] as StaffOperationKind[]).indexOf(kind)}
              disabled={busy}
              onChange={(e) => {
                const next = (["MATERIAL", "REVIEW", "RECRUITMENT"] as const)[
                  Number(e.detail.value)
                ];
                if (next) {
                  setKind(next);
                  setDraft(draftFor(next, staff.staff));
                  intent.current = recordId();
                }
              }}
            >
              <View className="ops-field">
                记录类型：
                {kind === "MATERIAL" ? "支持材料" : kind === "REVIEW" ? "人工复核" : "招聘跟进"}
              </View>
            </Picker>
            {Object.keys(draftFor(kind, staff.staff)).map((key) => {
              const value = draft[key] ?? "",
                list =
                  key === "staffId"
                    ? Object.fromEntries(
                        staff.staff.filter((s) => s.active).map((s) => [s.id, s.name]),
                      )
                    : STAFF_OPERATION_FIELDS[key as keyof typeof STAFF_OPERATION_FIELDS];
              return key === "period" || key === "nextFollowUpDate" ? (
                <Picker
                  key={key}
                  mode="date"
                  fields={key === "period" ? "month" : "day"}
                  value={value}
                  disabled={busy}
                  onChange={(e) => setDraft((v) => ({ ...v, [key]: e.detail.value }))}
                >
                  <View className="ops-field">
                    {fieldLabels[key]}：{value}
                  </View>
                </Picker>
              ) : (
                <Picker
                  key={key}
                  mode="selector"
                  range={Object.values(list ?? {})}
                  value={Math.max(0, Object.keys(list ?? {}).indexOf(value))}
                  disabled={busy}
                  onChange={(e) =>
                    setDraft((v) => ({
                      ...v,
                      [key]: Object.keys(list ?? {})[Number(e.detail.value)] ?? "",
                    }))
                  }
                >
                  <View className="ops-field">
                    {fieldLabels[key]}：{list?.[value as keyof typeof list] ?? "请选择"}
                  </View>
                </Picker>
              );
            })}
            <Button
              className="ops-primary"
              disabled={busy}
              onClick={() =>
                void perform("保存人工记录", async () => {
                  await createStaffOperation(post, {
                    id: intent.current,
                    kind,
                    details: draft,
                    confirmed: true,
                  });
                  intent.current = recordId();
                })
              }
            >
              保存记录
            </Button>
          </View>
          {staff.records.slice(0, visible).map((row) => (
            <View className="ops-card" key={row.id}>
              <Text className="ops-heading">
                {row.kind === "RECRUITMENT"
                  ? "招聘跟进"
                  : (staff.staff.find((s) => s.id === row.staffId)?.name ?? "历史老师")}{" "}
                ·{" "}
                {
                  STAFF_OPERATION_STATES[row.kind][
                    row.status as keyof (typeof STAFF_OPERATION_STATES)[typeof row.kind]
                  ]
                }
              </Text>
              {Object.entries(row.details)
                .filter(([key]) => key !== "staffId")
                .map(([key, val]) => (
                  <Text className="ops-copy" key={key}>
                    {fieldLabels[key]}：
                    {STAFF_OPERATION_FIELDS[key as keyof typeof STAFF_OPERATION_FIELDS]?.[
                      val as keyof (typeof STAFF_OPERATION_FIELDS)[keyof typeof STAFF_OPERATION_FIELDS]
                    ] ?? val}
                  </Text>
                ))}
              <Text className="ops-copy">
                版本 {row.version} · 处理记录 {row.history.length} 条
              </Text>
              {canEdit(row) ? (
                nextStates(row).map((status) => (
                  <Button
                    key={status}
                    disabled={busy}
                    onClick={() =>
                      void perform("更新人工处理状态", () =>
                        updateStaffOperation(
                          post,
                          row,
                          status,
                          row.kind === "RECRUITMENT"
                            ? (row.details.nextFollowUpDate ?? null)
                            : null,
                        ),
                      )
                    }
                  >
                    {
                      STAFF_OPERATION_STATES[row.kind][
                        status as keyof (typeof STAFF_OPERATION_STATES)[typeof row.kind]
                      ]
                    }
                  </Button>
                ))
              ) : (
                <Text className="ops-copy">该老师已停用，保留历史供查阅。</Text>
              )}
            </View>
          ))}
        </>
      )}
      {tab === "platform" && platform && (
        <>
          <View className="ops-card">
            <Text className="ops-heading">匿名平台汇总</Text>
            <Text className="ops-copy">
              机构 {platform.totals.tenants} · 启用 {platform.totals.activeTenants} · 校区{" "}
              {platform.totals.campuses} · 老师席位 {platform.totals.staffSeats}
            </Text>
            <Text className="ops-copy">费用与云资源成本暂无计费来源，不统计。</Text>
          </View>
          {platform.tenants.map((t) => (
            <View className="ops-card" key={t.id}>
              <Text className="ops-heading">{t.alias}</Text>
              <Text className="ops-copy">
                状态 {t.status === "ACTIVE" ? "启用" : t.status === "SUSPENDED" ? "停用" : "其他"} ·
                套餐计划 {t.plan ?? "未配置"} · 版本 {t.version}
              </Text>
            </View>
          ))}
          {platform.supportCases.slice(0, visible).map((row) => (
            <View className="ops-card" key={row.id}>
              <Text className="ops-heading">
                {PLATFORM_CASE_CATEGORIES[row.category]} · {PLATFORM_CASE_STATES[row.status]}
              </Text>
              <Text className="ops-copy">
                {platform.tenants.find((t) => t.id === row.tenantId)?.alias} · 版本 {row.version}
              </Text>
              {row.status !== "CLOSED" && (
                <Button
                  disabled={busy}
                  onClick={() =>
                    void perform("更新平台支持事项", () => updatePlatformCase(post, row))
                  }
                >
                  {row.status === "OPEN" ? "受理事项" : "记录已完成"}
                </Button>
              )}
            </View>
          ))}
        </>
      )}
      {(tab === "consents" && governance?.consents.length === 0) ||
      (tab === "privacy" && governance?.privacy.length === 0) ||
      (tab === "staff" && staff?.records.length === 0) ||
      (tab === "platform" && platform?.supportCases.length === 0) ? (
        <Text className="ops-copy">暂无待显示记录。</Text>
      ) : null}
      <Button disabled={busy} onClick={() => setVisible((v) => v + 50)}>
        显示更多记录
      </Button>
      <Button onClick={() => void Taro.navigateTo({ url: "/pages/account/index" })}>
        我的账号
      </Button>
    </View>
  );
}
