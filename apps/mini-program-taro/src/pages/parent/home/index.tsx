import { Button, Image, Text, View } from "@tarojs/components";
import Taro, { useDidHide, useDidShow } from "@tarojs/taro";
import { useRef, useState } from "react";
import bye from "../../../assets/tongxin-bye.png";
import { useOrganizationPageSession } from "../../../auth/runtime-session";
import { hasRoleAccess } from "../../../auth/role-gate";
import { familyAttendance } from "../../../components/family-today";
import { TrailInboxCard } from "../../../components/trail-inbox";
import { OperationInbox } from "../../../components/operation-inbox";
import { attendanceClock } from "../../../directory/arrivals";
import { loadParentNotices } from "../../../notices/parent-notices";
import "./index.css";

import { familyOrder, familyMenuKey } from "../../../components/staff-menu";

const parentEntries = [
  ["学园消息", "/pages/parent/notices/index"],
  ["课后作业", "/trail/homework"],
  ["接送授权", "/pages/parent/pickup/index"],
  ["请假申请", "/pages/parent/leave/index"],
  ["今日成长轨迹", "/trail/index"],
  ["查看成长记录", "/pages/parent/care-record/index"],
  ["孩子月报", "/pages/parent/child-monthly/index"],
  ["孩子资料", "/pages/parent/children/index"],
  ["申请关联学生", "/pages/parent/binding/index"],
  ["费用信息", "/pages/parent/fees/index"],
  ["使用指导", "/pages/usage-guide/index"],
  ["账号设置", "/pages/account/index"],
] as const;

export default function ParentHomePage() {
  const session = useOrganizationPageSession();
  const [ready, setReady] = useState(false);
  const [day, setDay] = useState(() => attendanceClock().day);
  const [attendance, setAttendance] = useState("");
  const [pendingNotices, setPendingNotices] = useState<number>();
  const [problem, setProblem] = useState("");
  const generation = useRef(0);
  const [noticeFailed, setNoticeFailed] = useState(false);
  const [pinned, setPinned] = useState<string[]>([]);
  const held = useRef("");
  const menu = useRef("");
  const countSeq = useRef(0);
  function clearFamily() {
    setReady(false);
    setAttendance("");
    setPendingNotices(undefined);
    setNoticeFailed(false);
    setPinned([]);
    menu.current = "";
    held.current = "";
  }

  function checkOwner(request: number, owner: typeof session.snapshot) {
    if (request !== generation.current) return false;
    if (session.snapshot === owner && hasRoleAccess(owner, "PARENT")) return true;
    generation.current++;
    clearFamily();
    if (session.snapshot.status === "SIGNED_OUT") void Taro.redirectTo({ url: "/pages/auth/login/index" });
    else setProblem("账号或机构已变化，请重新进入家长服务。");
    return false;
  }
  async function loadCounts(request: number) {
    const owner = session.snapshot;
    const seq = ++countSeq.current;
    const current = () => seq === countSeq.current && checkOwner(request, owner);
    setNoticeFailed(false);
    setPendingNotices(undefined);
    try {
      const rows = await loadParentNotices(path => session.getAuthenticated(path));
      if (current()) setPendingNotices(rows.filter(row => row.receiptStatus !== "ACKNOWLEDGED").length);
    } catch {
      if (current()) setNoticeFailed(true);
    }
  }
  function savePins(url?: string) {
    const next = !url ? [] : pinned.includes(url)
      ? pinned.filter(item => item !== url) : [url, ...pinned].slice(0, 4);
    setPinned(next);
    try {
      if (!menu.current) throw new Error();
      Taro.setStorageSync(menu.current, next);
    } catch { void Taro.showToast({ title: "本次调整仅当前页面有效", icon: "none" }); }
  }
  const weekday = "星期" + "日一二三四五六"[new Date(day + "T00:00:00Z").getUTCDay()];

  async function load() {
    const request = ++generation.current;
    const today = attendanceClock().day;
    setDay(today);
    clearFamily();
    setProblem("");
    try {
      const auth = await session.restore();
      if (request !== generation.current) return;
      if (!hasRoleAccess(auth, "PARENT")) {
        if (auth.status === "ERROR") setProblem("家长服务暂时无法读取，请重试。");
        else void Taro.redirectTo({ url: "/pages/auth/login/index" });
        return;
      }
      if (session.brand.original) void Taro.setNavigationBarTitle({ title: "同芯智慧学园" });
      const actor = session.preferenceActor?.();
      const org = session.organization?.selected?.id;
      if (actor && org) {
        menu.current = familyMenuKey(actor, org);
        try {
          const saved: unknown = Taro.getStorageSync(menu.current);
          if (Array.isArray(saved)) setPinned(familyOrder(parentEntries, saved).filter(([url]) => saved.includes(url)).slice(0, 4).map(([url]) => url));
        } catch { /* A preference read must never block family functions. */ }
      }
      setReady(true);
      void session.getAuthenticated("/parent/attendance-records")
        .then(rows => { if (checkOwner(request, auth)) setAttendance(familyAttendance(rows, today)); })
        .catch(() => { checkOwner(request, auth); });
      void loadCounts(request);
    } catch {
      if (request === generation.current) setProblem("家长服务暂时无法读取，请重试。");
    }
  }

  useDidShow(() => void load());
  useDidHide(() => { generation.current++; clearFamily(); });

  return (
    <View className="parent-learning-page">
      <View className="parent-brand">
        <Button className="parent-return" onClick={() => void Taro.redirectTo({ url: session.publicHome })}>返回首页</Button>
        {session.brand.logo
          ? <Image className="parent-brand-logo" src={session.brand.logo} mode="widthFix" ariaLabel={session.brand.name} />
          : <Text>{session.brand.name}</Text>}
      </View>
      <View className="parent-intro">
        {session.brand.original && <Image className="parent-scene" src={bye} mode="aspectFit" aria-hidden />}
        <View className="parent-date-block">
          <Text className="parent-date">{day} · {weekday}</Text>
          {attendance && <Text className="parent-muted">{attendance}</Text>}
        </View>
      </View>
      {ready ? (
        <>
          <View className="parent-task-actions">
            {familyOrder(parentEntries, pinned).map(([url, label]) => (
            <Button key={url} className="parent-button"
              onTouchStart={() => { held.current = ""; }}
              onLongPress={() => { held.current = url; savePins(url); }}
              onClick={() => {
                if (held.current === url) { held.current = ""; return; }
                void Taro.navigateTo({ url });
              }}>
              <Text className="parent-entry-label">{pinned.includes(url) ? "★ " : ""}{label}</Text>
              {url === "/pages/parent/notices/index" && (
                <Text className="parent-entry-count" aria-live="polite">{noticeFailed ? "待确认数读取失败" : pendingNotices === undefined ? "正在读取…" : pendingNotices + " 条待确认"}</Text>
              )}
            </Button>
          ))}
        </View>
        {noticeFailed && <Button className="mini-refresh-button" onClick={() => void loadCounts(generation.current)}>重试读取待确认数</Button>}
        <View className="parent-preferences">
          <Text>长按固定或取消常用入口，最多固定 4 个</Text>
          {!!pinned.length && <Button size="mini" onClick={() => savePins()}>恢复默认</Button>}
        </View>
        <OperationInbox role="parent" compact />
          <TrailInboxCard role="parent" compact />
        </>
      ) : (
        <View className="parent-state-card">
          <Text className="parent-muted" aria-live="polite">{problem || "正在读取家长服务…"}</Text>
          {problem && <Button className="parent-button mini-refresh-button" onClick={() => void load()}>重新读取</Button>}
        </View>
      )}
    </View>
  );
}
