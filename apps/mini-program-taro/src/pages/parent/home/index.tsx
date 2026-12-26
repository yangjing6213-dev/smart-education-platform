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

const entries = [
  ["接送授权", "/pages/parent/pickup/index"],
  ["请假申请", "/pages/parent/leave/index"],
  ["今日成长轨迹", "/trail/index"],
  ["课后作业", "/trail/homework"],
  ["学园消息", "/pages/parent/notices/index"],
  ["查看成长记录", "/pages/parent/care-record/index"],
  ["孩子月报", "/pages/parent/child-monthly/index"],
  ["孩子学习摘要", "/pages/parent/learning-summary/index"],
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
  const weekday = "星期" + "日一二三四五六"[new Date(day + "T00:00:00Z").getUTCDay()];

  async function load() {
    const request = ++generation.current;
    const today = attendanceClock().day;
    setDay(today);
    setReady(false);
    setAttendance("");
    setPendingNotices(undefined);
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
      setReady(true);
      const current = () => generation.current === request && session.snapshot === auth;
      void session.getAuthenticated("/parent/attendance-records")
        .then(rows => { if (current()) setAttendance(familyAttendance(rows, today)); })
        .catch(() => {});
      void loadParentNotices(path => session.getAuthenticated(path))
        .then(rows => {
          if (current()) setPendingNotices(rows.filter(row => row.receiptStatus !== "ACKNOWLEDGED").length);
        })
        .catch(() => {});
    } catch {
      if (request === generation.current) setProblem("家长服务暂时无法读取，请重试。");
    }
  }

  useDidShow(() => void load());
  useDidHide(() => { generation.current += 1; });

  return (
    <View className="parent-learning-page">
      <View className="parent-brand">
        {session.brand.logo
          ? <Image className="parent-brand-logo" src={session.brand.logo} mode="widthFix" ariaLabel={session.brand.name} />
          : <Text>{session.brand.name}</Text>}
        <Button className="parent-button parent-home-button mini-home-return"
          onClick={() => void Taro.redirectTo({ url: session.publicHome })}>返回首页</Button>
      </View>
      <View className="parent-intro">
        <View>
          <Text className="parent-date">{day} · {weekday}</Text>
          {attendance && <Text className="parent-muted">{attendance}</Text>}
        </View>
        {session.brand.original && <Image className="parent-scene" src={bye} mode="aspectFit" aria-hidden />}
      </View>
      {ready ? (
        <>
          <View className="parent-task-actions">
            {entries.map(([label, url]) => (
              <Button key={url} className="parent-button" onClick={() => void Taro.navigateTo({ url })}>
                <Text>{label}</Text>
                {url === "/pages/parent/notices/index" && !!pendingNotices && (
                  <Text className="parent-entry-count">{pendingNotices} 条待确认</Text>
                )}
              </Button>
            ))}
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
