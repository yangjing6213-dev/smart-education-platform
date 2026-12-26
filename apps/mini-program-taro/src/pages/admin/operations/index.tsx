import { TeacherLeaves } from "../../../components/teacher-leaves";
import { Button, Picker, Text, View } from "@tarojs/components";
import Taro, { useDidHide, useDidShow } from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import { useOrganizationPageSession } from "../../../auth/runtime-session";
import { hasRoleAccess } from "../../../auth/role-gate";
import { selectedCampus } from "../../../campus/current-campus";
import { resolveWebsiteIdentity } from "../../../../../../packages/contracts/src/website-role";
import { governanceExact } from "../../../../../../packages/contracts/src/campus-governance";
import {
  PLATFORM_CASE_CATEGORIES,
  PLATFORM_CASE_STATES,
  type PlatformCatalog,
} from "../../../../../../packages/contracts/src/platform-operations";
import {
  loadPlatformOperations,
  updatePlatformCase,
  operationsMessage,
} from "../../../operations/campus-operations";
import "./index.css";

const labels = { leaves: "老师请假审批", platform: "平台支持" } as const;
type Tab = keyof typeof labels;
export default function Page() {
  const inviteSession = useOrganizationPageSession();
  const [tab, setTab] = useState<Tab>("leaves");
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [platform, setPlatform] = useState<PlatformCatalog | null>(null);
  const [leaveReady, setLeaveReady] = useState(false);
  const [message, setMessage] = useState("正在确认管理权限…");
  const [visible, setVisible] = useState(50);
  const [busy, setBusy] = useState(false);
  const selectedTab = useRef<Tab>("leaves");
  const active = useRef(false),
    shown = useRef(false),
    locked = useRef(false),
    generation = useRef(0),
    queued = useRef(false);
  function clear() {
    setPlatform(null);
    setLeaveReady(false);
    setTabs([]);
  }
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
      if (!hasRoleAccess(snap, "ADMIN")) {
        void Taro.redirectTo({ url: "/pages/auth/login/index" });
        return;
      }
      const campus = selectedCampus(),
        snapshot = inviteSession.snapshot;
      const me = resolveWebsiteIdentity(await inviteSession.getAuthenticated("/me"));
      if (me?.role !== "admin") throw Object.assign(new Error(), { statusCode: 403 });
      const access = await inviteSession
        .getAuthenticated("/admin/platform-operations/access")
        .catch(() => ({ enabled: false }));
      const allowed: Tab[] = [];
      if (inviteSession.organization?.license?.features?.includes("attendance"))
        allowed.push("leaves");
      if (governanceExact(access, ["enabled"]) && access.enabled === true) allowed.push("platform");
      const chosen = allowed.includes(selectedTab.current) ? selectedTab.current : allowed[0];
      const data =
        chosen === "platform"
          ? await loadPlatformOperations((p) => inviteSession.getAuthenticated(p))
          : null;
      if (
        !active.current ||
        snapshot !== inviteSession.snapshot ||
        campus !== selectedCampus() ||
        run !== generation.current
      )
        return;
      setTabs(allowed);
      setPlatform(data);
      setVisible(50);
      if (chosen) {
        selectedTab.current = chosen;
        setTab(chosen);
        setLeaveReady(chosen === "leaves");
      }
      setMessage(chosen ? "" : "当前账号暂无可办理事项。");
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
  return (
    <View className="ops-page">
      <View className="ops-card mini-page-hero">
        <Text className="ops-title">{tabs.length ? labels[tab] : "管理与复核"}</Text>
      </View>
      {tabs.length > 1 && (
        <Picker
          mode="selector"
          range={tabs.map((t) => labels[t])}
          value={tabs.indexOf(tab)}
          disabled={busy}
          onChange={(e) => {
            const next = tabs[Number(e.detail.value)];
            if (next) {
              selectedTab.current = next;
              void load();
            }
          }}
        >
          <View className="ops-field">功能：{labels[tab]}</View>
        </Picker>
      )}
      {message && (
        <Text className="ops-copy" aria-live="polite">
          {message}
        </Text>
      )}
      {tab === "leaves" && leaveReady ? (
        <TeacherLeaves mode="admin" />
      ) : (
        <Button className="mini-refresh-button" disabled={busy} onClick={() => void load()}>
          刷新资料
        </Button>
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
                套餐计划 {t.plan ?? "未配置"}
              </Text>
            </View>
          ))}
          {platform.supportCases.slice(0, visible).map((row) => (
            <View className="ops-card" key={row.id}>
              <Text className="ops-heading">
                {PLATFORM_CASE_CATEGORIES[row.category]} · {PLATFORM_CASE_STATES[row.status]}
              </Text>
              <Text className="ops-copy">
                {platform.tenants.find((t) => t.id === row.tenantId)?.alias}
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
      {platform && !platform.supportCases.length && (
        <Text className="ops-copy">暂无待显示记录。</Text>
      )}
      {!!platform && platform.supportCases.length > visible && (
        <Button disabled={busy} onClick={() => setVisible((v) => v + 50)}>
          显示更多记录
        </Button>
      )}
      <Button onClick={() => void Taro.navigateTo({ url: "/pages/account/index" })}>
        我的账号
      </Button>
    </View>
  );
}
