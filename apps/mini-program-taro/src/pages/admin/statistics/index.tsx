import { Button, Picker, Text, View } from "@tarojs/components";
import Taro, { useDidShow } from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import { useOrganizationPageSession } from "../../../auth/runtime-session";
import { hasRoleAccess } from "../../../auth/role-gate";
import { loadCampusStatistics } from "../../../statistics/campus-statistics";
import {
  STATISTICS_KIND_LABELS,
  statisticsToday,
  type CampusStatistics,
} from "../../../../../../packages/contracts/src/campus-statistics";
import { resolveWebsiteIdentity } from "../../../../../../packages/contracts/src/website-role";
import "./index.css";
const states: Record<string, string> = {
  ASSIGNED: "待领取",
  CLAIMED: "已领取",
  IN_PROGRESS: "进行中",
  COMPLETED: "已完成",
  CHECKED: "已验收",
  RETURNED: "已退回",
  CANCELLED: "已取消",
  NOT_ARRIVED: "未到校",
  ARRIVED: "已到校",
  DEPARTED: "已离校",
  OPEN: "待处理",
  FOLLOWING: "跟进中",
  RESOLVED: "已结案",
  DRAFT: "草稿",
  SUBMITTED: "待审核",
  CONFIRMED: "已确认",
  EXCEPTION_PENDING: "待补充",
  PUBLISHED: "已发布",
  REVOKED: "已撤回发布",
  WITHDRAWN: "已撤回",
};
export default function Page() {
  const inviteSession = useOrganizationPageSession();
  const today = statisticsToday(),
    [from, setFrom] = useState(today),
    [to, setTo] = useState(today),
    [classRef, setClassRef] = useState(""),
    [data, setData] = useState<CampusStatistics | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("正在读取统计…"),
    [visible, setVisible] = useState(50);
  const active = useRef(false),
    inFlight = useRef(false),
    shown = useRef(false),
    session = useRef(inviteSession.snapshot);
  const current = () =>
    active.current &&
    session.current === inviteSession.snapshot &&
    hasRoleAccess(inviteSession.snapshot, "ADMIN");
  async function load() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setData(null);
    setVisible(50);
    try {
      const restored = await inviteSession.restore();
      if (!active.current) return;
      if (!hasRoleAccess(restored, "ADMIN")) {
        void Taro.redirectTo({ url: "/pages/auth/login/index" });
        return;
      }
      session.current = inviteSession.snapshot;
      const identity = resolveWebsiteIdentity(await inviteSession.getAuthenticated("/me"));
      if (identity?.role !== "admin") throw Object.assign(new Error(), { statusCode: 403 });
      const value = await loadCampusStatistics((path) => inviteSession.getAuthenticated(path), {
        from,
        to,
        ...(classRef ? { classRef } : {}),
      });
      if (current()) {
        setData(value);
        setMessage("");
      }
    } catch (error) {
      if (active.current) {
        const status =
          typeof error === "object" && error !== null && "statusCode" in error
            ? Number(error.statusCode)
            : 0;
        setMessage(
          status === 401
            ? "登录已过期，请重新登录。"
            : status === 403
              ? "当前账号没有此校区统计权限。"
              : "统计暂时无法读取，请核对日期（含首尾最多31天）或缩小日期和班级范围后重试。",
        );
      }
    } finally {
      inFlight.current = false;
      if (active.current) setBusy(false);
    }
  }
  useEffect(() => {
    active.current = true;
    void load();
    return () => {
      active.current = false;
    };
  }, []);
  useDidShow(() => {
    if (shown.current) void load();
    shown.current = true;
  });
  const classes = ["全部班级", ...(data?.classes ?? [])];
  return (
    <View className="mini-statistics-page">
      <View className="mini-home-header">
        <Button className="mini-home-return" onClick={() => void Taro.redirectTo({ url: inviteSession.publicHome })}>
          返回首页
        </Button>
      </View>
      <View className="mini-statistics-card">
        <Text className="mini-statistics-title">运营统计</Text>
        <Text>按当前校区、日期和班级核对任务、考勤、接送与健康异常。</Text>
      </View>
      <View className="mini-statistics-card">
        <Picker mode="date" value={from} disabled={busy} onChange={(e) => setFrom(e.detail.value)}>
          <View className="mini-field">开始日期：{from}</View>
        </Picker>
        <Picker mode="date" value={to} disabled={busy} onChange={(e) => setTo(e.detail.value)}>
          <View className="mini-field">结束日期：{to}</View>
        </Picker>
        <Picker
          mode="selector"
          range={classes}
          value={classRef ? Math.max(0, classes.indexOf(classRef)) : 0}
          disabled={busy}
          onChange={(e) =>
            setClassRef(Number(e.detail.value) === 0 ? "" : (classes[Number(e.detail.value)] ?? ""))
          }
        >
          <View className="mini-field">班级：{classRef || "全部班级"}</View>
        </Picker>
        <Button className="mini-primary" disabled={busy} onClick={() => void load()}>
          应用筛选
        </Button>
        <Button className="mini-refresh-button" disabled={busy} onClick={() => void load()}>
          刷新统计
        </Button>
      </View>
      <Text className="mini-statistics-message">{message}</Text>
      {data ? (
        <>
          <View className="mini-statistics-card">
            <Text className="mini-statistics-subtitle">
              {data.campusName} · {data.filters.from} 至 {data.filters.to}
            </Text>
            {Object.entries(STATISTICS_KIND_LABELS).map(([key, label]) => (
              <Text key={key}>
                {label}：{data.totals[key as keyof typeof STATISTICS_KIND_LABELS]}
              </Text>
            ))}
            <Text>统计总数：{data.totals.total}</Text>
          </View>
          {data.groups.slice(0, visible).map((group) => (
            <View
              className="mini-statistics-card"
              key={JSON.stringify([group.date, group.classRef, group.kind, group.status])}
            >
              <Text>
                {group.date} · {group.classRef}
              </Text>
              <Text>
                {STATISTICS_KIND_LABELS[group.kind]} · {states[group.status]} · {group.count}条
              </Text>
            </View>
          ))}
          {!data.groups.length ? <Text>当前筛选条件下暂无统计。</Text> : null}
          {visible < data.groups.length ? (
            <Button onClick={() => setVisible((n) => n + 50)}>
              显示更多分组（{visible}/{data.groups.length}）
            </Button>
          ) : null}
        </>
      ) : null}
      <Text className="mini-statistics-message">
        任务按到期日、考勤与接送按业务日期、健康按北京时间最近更新时间及当前班级归集。完整来源编号和版本可在网站运营统计查看。
      </Text>
      <View className="mini-statistics-footer">
        <Button onClick={() => void Taro.redirectTo({ url: "/pages/admin/community/index" })}>
          机构管理工作台
        </Button>
        <Button onClick={() => void Taro.navigateTo({ url: "/pages/account/index" })}>
          我的账号
        </Button>
      </View>
    </View>
  );
}
