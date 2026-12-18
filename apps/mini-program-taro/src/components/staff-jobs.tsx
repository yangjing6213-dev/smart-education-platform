import { Button, View } from "@tarojs/components";
import Taro, { useDidHide } from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import { resolveWebsiteIdentity } from "../../../../packages/contracts/src/website-role";
import { directoryObject } from "../../../../packages/contracts/src/campus-directory";
import { useOrganizationPageSession } from "../auth/runtime-session";
import { menuKey, orderMenu, staffEntries, type StaffEntry } from "./staff-menu";

export function StaffJobs() {
  const session = useOrganizationPageSession();
  const [items, setItems] = useState<StaffEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  function close() {
    generation.current++;
    setBusy(false);
    setItems([]);
  }
  useDidHide(close);
  useEffect(() => () => { generation.current++; }, []);
  async function show() {
    if (items.length) return close();
    const run = ++generation.current;
    setBusy(true);
    try {
      const me = await session.getAuthenticated("/me");
      const identity = resolveWebsiteIdentity(me);
      if (generation.current !== run) return;
      if (identity?.role !== "staff" || !directoryObject(me) || typeof me.actor_id !== "string") throw Error();
      const health = Array.isArray(me.memberships) && me.memberships.some(m =>
        directoryObject(m) && m.status === "ACTIVE" && Array.isArray(m.capabilities) && m.capabilities.includes("health:create"));
      const org = session.organization;
      const entries = staffEntries(identity.services.map(s => s.href), !!identity.noticeAuthor, health, org?.license?.attendanceEnabled === true);
      let prefs: unknown;
      try { if (org?.selected) prefs = Taro.getStorageSync(menuKey(me.actor_id, org.selected.id)); } catch { /* default order */ }
      setItems(orderMenu(entries, prefs));
    } catch {
      if (run === generation.current) void Taro.showToast({ title: "无法读取工作菜单，请重试", icon: "none" });
    } finally {
      if (run === generation.current) setBusy(false);
    }
  }
  function open(url: string) {
    close();
    const pages = Taro.getCurrentPages();
    const index = pages.findIndex(page => "/" + page.route === url);
    if (index < 0) {
      if (pages.length >= 10) void Taro.showToast({ title: "请先返回工作台", icon: "none" });
      else void Taro.navigateTo({ url });
    } else if (index !== pages.length - 1) void Taro.navigateBack({ delta: pages.length - 1 - index });
  }
  return <View className="mini-staff-jobs">
    <View className="mini-jobs-row">
      <Button onClick={() => open("/pages/staff/workbench/index")}>老师工作台</Button>
      <Button onClick={() => open("/pages/account/index")}>我的账号</Button>
      <Button disabled={busy} onClick={() => void show()}>{items.length ? "收起" : "全部工作"}</Button>
    </View>
    {!!items.length && <View className="mini-jobs-grid">{items.map(([url, label]) =>
      <Button key={url} onClick={() => open(url)}>{label}</Button>)}</View>}
  </View>;
}
