import { Button, Picker, Text, View } from "@tarojs/components";
import Taro, { useDidShow } from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import { useOrganizationPageSession } from "../../../auth/runtime-session";
import { hasRoleAccess } from "../../../auth/role-gate";
import { loadOperationAudit } from "../../../audit/client";
import {
  OPERATION_AUDIT_SOURCES,
  OPERATION_AUDIT_ACTIONS,
  parseOperationAuditFilter,
  type OperationAuditPage,
  type OperationAuditFilter,
} from "../../../../../../packages/contracts/src/operation-audit";
import { statisticsToday } from "../../../../../../packages/contracts/src/campus-statistics";
import { resolveWebsiteIdentity } from "../../../../../../packages/contracts/src/website-role";
import "./index.css";
export default function Page() {
  const inviteSession = useOrganizationPageSession();
  const today = statisticsToday(),
    [from, setFrom] = useState(today),
    [to, setTo] = useState(today),
    [source, setSource] = useState(""),
    [data, setData] = useState<OperationAuditPage | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("正在读取审计记录…");
  const active = useRef(false),
    flight = useRef(false),
    shown = useRef(false),
    session = useRef(inviteSession.snapshot),
    applied = useRef<OperationAuditFilter>({ from: today, to: today });
  const current = () =>
    active.current &&
    session.current === inviteSession.snapshot &&
    hasRoleAccess(inviteSession.snapshot, "ADMIN");
  async function load(filter: OperationAuditFilter) {
    if (flight.current) return;
    flight.current = true;
    setBusy(true);
    setData(null);
    setMessage("正在读取…");
    try {
      const restored = await inviteSession.restore();
      if (!active.current) return;
      if (!hasRoleAccess(restored, "ADMIN")) {
        void Taro.redirectTo({ url: "/pages/auth/login/index" });
        return;
      }
      session.current = inviteSession.snapshot;
      if (resolveWebsiteIdentity(await inviteSession.getAuthenticated("/me"))?.role !== "admin")
        throw Object.assign(new Error(), { statusCode: 403 });
      const value = await loadOperationAudit((p) => inviteSession.getAuthenticated(p), filter);
      if (current()) {
        applied.current = {
          from: filter.from,
          to: filter.to,
          ...(filter.source ? { source: filter.source } : {}),
        };
        setData(value);
        setMessage(value.records.length ? "" : "当前校区和筛选条件下暂无操作记录。");
      }
    } catch (error) {
      if (active.current) {
        const code =
          typeof error === "object" && error !== null && "statusCode" in error
            ? Number(error.statusCode)
            : 0;
        setMessage(
          code === 401
            ? "登录已过期，请重新登录。"
            : code === 403
              ? "当前账号无权查看所选校区的审计记录。"
              : "审计记录暂时无法读取，请核对日期和校区后重试。",
        );
      }
    } finally {
      flight.current = false;
      if (active.current) setBusy(false);
    }
  }
  useEffect(() => {
    active.current = true;
    void load(applied.current);
    return () => {
      active.current = false;
    };
  }, []);
  useDidShow(() => {
    if (shown.current) void load(applied.current);
    shown.current = true;
  });
  const keys = ["", ...Object.keys(OPERATION_AUDIT_SOURCES)],
    labels = ["全部业务", ...Object.values(OPERATION_AUDIT_SOURCES)];
  function apply() {
    const f = parseOperationAuditFilter({ from, to, ...(source ? { source } : {}) });
    if (!f) {
      setData(null);
      setMessage("请选择有效日期，含首尾最多31天。");
      return;
    }
    void load(f);
  }
  return (
    <View className="mini-audit-page">
      <View className="mini-home-header">
        <Button className="mini-home-return" onClick={() => void Taro.redirectTo({ url: inviteSession.publicHome })}>
          返回首页
        </Button>
      </View>
      <View className="mini-audit-card">
        <Text className="mini-audit-title">审计日志</Text>
        <Text>核对当前校区的操作者、时间和记录版本。</Text>
      </View>
      <View className="mini-audit-card">
        <Picker mode="date" value={from} disabled={busy} onChange={(e) => setFrom(e.detail.value)}>
          <View className="mini-field">开始日期：{from}</View>
        </Picker>
        <Picker mode="date" value={to} disabled={busy} onChange={(e) => setTo(e.detail.value)}>
          <View className="mini-field">结束日期：{to}</View>
        </Picker>
        <Picker
          mode="selector"
          range={labels}
          value={Math.max(0, keys.indexOf(source))}
          disabled={busy}
          onChange={(e) => setSource(keys[Number(e.detail.value)] ?? "")}
        >
          <View className="mini-field">业务：{labels[Math.max(0, keys.indexOf(source))]}</View>
        </Picker>
        <Button className="mini-primary" disabled={busy} onClick={apply}>
          应用筛选
        </Button>
        <Button className="mini-refresh-button" disabled={busy} onClick={() => void load(applied.current)}>
          刷新记录
        </Button>
      </View>
      <Text className="mini-audit-message">{message}</Text>
      {data ? (
        <>
          <View className="mini-audit-card">
            <Text>
              {data.filters.from} 至 {data.filters.to} · 每页最多50条
            </Text>
          </View>
          {data.records.map((r) => (
            <View className="mini-audit-card" key={r.id}>
              <Text>
                {OPERATION_AUDIT_SOURCES[r.source]} · {OPERATION_AUDIT_ACTIONS[r.action]}
              </Text>
              <Text>
                {r.actorLabel} · 版本 {r.version}
              </Text>
              <Text>记录 {r.objectRef}</Text>
              <Text>操作者 {r.actorRef}</Text>
              <Text>
                {new Date(Date.parse(r.occurredAt) + 8 * 3600000)
                  .toISOString()
                  .slice(0, 19)
                  .replace("T", " ")}
                （北京时间）
              </Text>
            </View>
          ))}
          {data.nextCursor ? (
            <Button
              disabled={busy}
              onClick={() => void load({ ...applied.current, cursor: data.nextCursor! })}
            >
              下一页
            </Button>
          ) : data.records.length ? (
            <Text>已到最后一页。</Text>
          ) : null}
        </>
      ) : null}
      <Text className="mini-audit-message">
        此处包含发生时校区归属明确的账号与会话安全事件，不含健康和通知记录；历史事件未记录校区时不归入任一校区。
      </Text>
      <View className="mini-audit-footer">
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
