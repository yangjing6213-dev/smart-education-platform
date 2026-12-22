import { Button, Text, View } from "@tarojs/components";
import Taro, { useDidHide, useDidShow } from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import {
  isTrailInbox,
  trailNotificationLabel,
  type TrailInbox,
} from "../../../../packages/contracts/src/growth-trail-inbox";
import { hasRoleAccess } from "../auth/role-gate";
import { useOrganizationPageSession } from "../auth/runtime-session";
import { selectedCampus } from "../campus/current-campus";

type Props = { role: "staff" | "parent"; compact?: boolean };
type Page = { inbox: TrailInbox; offset: number; next: number; current: () => boolean };

function beijingTime(at: string) {
  return new Date(Date.parse(at) + 8 * 3600000).toISOString().slice(0, 16).replace("T", " ");
}

export function TrailInboxCard({ role, compact }: Props) {
  const session = useOrganizationPageSession();
  const [page, setPage] = useState<Page>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(!compact);
  const generation = useRef(0);
  const pending = useRef(false);
  const position = useRef({ offset: 0, scope: "" });
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  async function load(offset = 0, scope = "") {
    if (pending.current || timer.current === null) return;
    const snapshot = session.snapshot;
    const campus = selectedCampus();
    const request = ++generation.current;
    const current = () => session.snapshot === snapshot && selectedCampus() === campus;
    if (!hasRoleAccess(snapshot, role === "parent" ? "PARENT" : "STAFF")) {
      setPage(undefined);
      return;
    }
    pending.current = true;
    setBusy(true);
    setMessage("");
    try {
      const inbox = await session.postAuthenticated("/growth-trail/feed", {
        inbox: true,
        ...(scope ? { scope, offset } : {}),
      });
      if (request !== generation.current) return;
      if (!current() || !isTrailInbox(inbox) || inbox.role !== role || (scope && inbox.scope !== scope)) {
        throw Error("Invalid notification scope");
      }
      position.current = { offset, scope: inbox.scope };
      // The shared feed also includes website activity. Page by the original row count.
      const notifications = inbox.notifications.filter((item) => item.kind === "publish");
      setPage({
        inbox: { ...inbox, notifications },
        offset,
        next: offset + inbox.notifications.length,
        current,
      });
    } catch {
      if (request !== generation.current) return;
      setPage(undefined);
      position.current = { offset: 0, scope: "" };
      setMessage("成长轨迹消息暂时无法读取，请重试。");
    } finally {
      if (request === generation.current) {
        pending.current = false;
        setBusy(false);
      }
    }
  }

  function show() {
    if (timer.current !== null) return;
    timer.current = setInterval(() => {
      const { offset, scope } = position.current;
      void load(offset, offset ? scope : "");
    }, 60000);
    void load();
  }
  function stop() {
    if (timer.current !== null) clearInterval(timer.current);
    timer.current = null;
    generation.current++;
    pending.current = false;
    position.current = { offset: 0, scope: "" };
  }
  useEffect(() => {
    show();
    return stop;
  }, []);
  useDidShow(show);
  useDidHide(() => {
    stop();
    setPage(undefined);
    setBusy(false);
    setExpanded(!compact);
    setMessage("");
  });

  const inbox = page?.current() ? page.inbox : undefined;
  if (!inbox && !message) return null;
  const rows = inbox?.notifications ?? [];
  const offset = page?.offset ?? 0;
  return (
    <View className="mini-leave">
      <Text className="mini-section-title">站内消息 · 今日成长轨迹</Text>
      {message && <Text className="mini-status" aria-live="polite">{message}</Text>}
      {!inbox ? (
        <Button className="mini-refresh-button" size="mini" disabled={busy} onClick={() => void load()}>重新读取消息</Button>
      ) : (
        <>
          {!rows.length && (
            <Text className="mini-status">
              {inbox.more || offset ? "本页暂无笔记发布消息" : "暂无成长轨迹消息"}
            </Text>
          )}
          {(expanded ? rows : rows.slice(0, 2)).map((item) => (
            <View className="mini-community-row" key={item.id + item.kind}>
              <Text>{trailNotificationLabel(item, role)}</Text>
              <Text className="mini-status">{item.className} · {item.day} 的笔记</Text>
              <Text className="mini-status">{beijingTime(item.at)}（北京时间）</Text>
              <Button size="mini" ariaLabel={"查看" + item.className + item.day + "的笔记"}
                onClick={() => {
                  if (!page?.current() || timer.current === null) return;
                  void Taro.navigateTo({ url: "/trail/index?id=" + item.id });
                }}>查看笔记</Button>
            </View>
          ))}
          {!expanded && (rows.length > 2 || inbox.more) && (
            <Button size="mini" onClick={() => setExpanded(true)}>展开更多消息</Button>
          )}
          {expanded && offset > 0 && (
            <Button size="mini" disabled={busy} onClick={() => void load(Math.max(0, offset - 10), inbox.scope)}>上一页</Button>
          )}
          {expanded && page && inbox.more && (
            <Button size="mini" disabled={busy} onClick={() => void load(page.next, inbox.scope)}>下一页</Button>
          )}
        </>
      )}
    </View>
  );
}
