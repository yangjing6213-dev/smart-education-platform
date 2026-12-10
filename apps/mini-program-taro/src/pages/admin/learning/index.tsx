import { Button, Text, View } from "@tarojs/components";
import Taro, { useDidShow } from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import { useOrganizationPageSession } from "../../../auth/runtime-session";
import { hasRoleAccess } from "../../../auth/role-gate";
import "../staff-credentials/index.css";

type Setting = { enabled: boolean; version: number };
const path = "/admin/learning-institution-setting";

function readSetting(value: unknown): Setting {
  if (!value || typeof value !== "object" || !("enabled" in value) || typeof value.enabled !== "boolean" ||
    !("version" in value) || typeof value.version !== "number" ||
    !Number.isInteger(value.version) || value.version < 0 || (value.version === 0 && value.enabled))
    throw new Error("学习辅助设置无法读取，请刷新。");
  return { enabled: value.enabled, version: value.version };
}

export default function LearningPage() {
  const session = useOrganizationPageSession();
  const [setting, setSetting] = useState<Setting | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const mounted = useRef(false);
  const inFlight = useRef(false);
  const current = () => mounted.current && hasRoleAccess(session.snapshot, "ADMIN");

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  async function run(update?: Setting) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage("");
    try {
      if (!update) {
        setSetting(null);
        await session.restore();
      }
      if (!current()) {
        if (mounted.current) setMessage("请使用机构管理员账号登录。");
        return;
      }
      const value = readSetting(update
        ? await session.postAuthenticated(path, { enabled: !update.enabled, expectedVersion: update.version })
        : await session.getAuthenticated(path));
      if (update && (value.version !== update.version + 1 || value.enabled === update.enabled))
        throw new Error("保存结果未确认，请刷新。");
      if (current()) {
        setSetting(value);
        if (update) setMessage(value.enabled ? "已开启本校区学习辅助。" : "已关闭本校区学习辅助。");
      }
    } catch (error) {
      if (mounted.current) {
        setSetting(null);
        const status = (error as { statusCode?: number })?.statusCode;
        setMessage(status === 409 ? "设置已被更新，请刷新后再操作。" : status === 403
          ? "当前账号没有管理本校区学习辅助的权限。" : "学习辅助暂不可用，请刷新重试。");
      }
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  useDidShow(() => { void run(); });

  return (
    <View className="mini-credentials-page">
      <View className="mini-credentials-card">
        <Text className="mini-credentials-title">学习辅助</Text>
        <Text>管理本校区的固定题目练习。家长在完成监护关系、学习授权和监督设置后，可从家长首页开始练习。</Text>
        <Text>{setting ? setting.enabled ? "当前已开启" : "当前已关闭" : busy ? "正在读取设置…" : ""}</Text>
        {!!message && <Text>{message}</Text>}
        {setting && <Button className="mini-primary" disabled={busy} onClick={() => {
          if (!setting.enabled) void run(setting);
          else void Taro.showModal({
            title: "关闭学习辅助", content: "关闭后，本校区暂停开始或继续练习。",
          }).then(result => { if (result.confirm) void run(setting); });
        }}>{setting.enabled ? "关闭学习辅助" : "开启学习辅助"}</Button>}
        <Button className="mini-refresh-button" disabled={busy} onClick={() => void run()}>刷新设置</Button>
      </View>
    </View>
  );
}
