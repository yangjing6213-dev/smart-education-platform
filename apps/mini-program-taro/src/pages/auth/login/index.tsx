import { Button, Checkbox, CheckboxGroup, Image, Input, Label, Text, View } from "@tarojs/components";
import brandLogo from "../../../assets/brand-logo.png";
import Taro from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import {
  inviteSession, rememberedInviteUsername, saveRememberedInviteUsername,
} from "../../../auth/runtime-session";
import type { InviteRole, InviteSessionSnapshot } from "../../../auth/invite-session";
import { hasRoleAccess } from "../../../auth/role-gate";
import "./index.css";

const roleNames: Record<InviteRole, string> = {
  PARENT: "家长",
  STAFF: "老师",
  ADMIN: "管理员",
};

const rolePages: Record<InviteRole, string> = {
  ADMIN: "/pages/admin/community/index",
  PARENT: "/pages/parent/home/index",
  STAFF: "/pages/staff/workbench/index",
};

function isBusy(snapshot: InviteSessionSnapshot): boolean {
  return snapshot.status === "BUSY" || snapshot.status === "CHECKING";
}

export default function InviteLoginPage() {
  const [username, setUsername] = useState(rememberedInviteUsername);
  const [password, setPassword] = useState("");
  const [keepLogin, setKeepLogin] = useState(Boolean(username));
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);
  const [snapshot, setSnapshot] = useState<InviteSessionSnapshot>(inviteSession.snapshot);

  useEffect(() => {
    let mounted = true;
    void inviteSession.restore().then((next) => {
      if (mounted) setSnapshot(next);
    });
    return () => {
      mounted = false;
    };
  }, []);

  async function submitLogin() {
    if (submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);
    const pending = inviteSession.login(username, password, keepLogin);
    setPassword("");
    try {
      const next = await pending;
      if (next.status === "READY") {
        try {
          saveRememberedInviteUsername(keepLogin ? username.trim() : "");
        } catch {
          setSnapshot({ ...next, message: "已登录，本机的记住账号设置暂未保存。" });
          return;
        }
      }
      setSnapshot(next);
    } finally {
      setSubmitting(false);
      submitLock.current = false;
    }
  }

  async function signOut() {
    setSnapshot(await inviteSession.logout());
  }

  function enterRole(role: InviteRole) {
    if (!hasRoleAccess(snapshot, role)) return;
    void Taro.redirectTo({ url: rolePages[role] });
  }

  const busy = submitting || isBusy(snapshot);

  return (
    <View className="auth-page">
      <View className="auth-brand mini-home-brand-header">
        <Image className="auth-brand-logo" src={brandLogo} mode="aspectFit" ariaLabel="同芯学园" />
        <Button
          className="auth-back mini-home-return"
          onClick={() => void Taro.reLaunch({ url: "/pages/visitor/home/index" })}
        >
          返回首页
        </Button>
      </View>

      <View className="auth-card">
        <Text className="auth-eyebrow">机构邀请账号</Text>
        <Text className="auth-title">欢迎回来</Text>
        <Text className="auth-description">同芯学园智能管理系统，拉近学园与家长的距离，共同呵护孩子的每一个时刻。</Text>

        {snapshot.status === "READY" ? (
          <View className="auth-ready">
            <Text className="auth-ready-name">{snapshot.displayName.endsWith(roleNames[snapshot.roles[0]!]) ? snapshot.displayName : snapshot.displayName + roleNames[snapshot.roles[0]!]}，你好！</Text>
            <Text className="auth-ready-role">
              {snapshot.roles.map((role) => roleNames[role]).join(" · ")}
            </Text>
            <Text className="auth-status-copy">
              已按您的账号权限显示可用服务入口。
            </Text>
            <View className="auth-role-actions">
              {snapshot.roles.map((role) => (
                <Button
                  key={role}
                  className="auth-role-button"
                  onClick={() => enterRole(role)}
                >
                  进入工作台
                </Button>
              ))}
            </View>
            <Button className="auth-submit" onClick={() => void signOut()}>
              退出登录
            </Button>
          </View>
        ) : (
          <View className="auth-form">
            <Input
              className="auth-input"
              value={username}
              maxlength={-1}
              placeholder="受邀账号"
              placeholderClass="auth-placeholder"
              onInput={(event) => setUsername(event.detail.value)}
              disabled={busy}
            />
            <Input
              className="auth-input"
              value={password}
              maxlength={-1}
              password
              placeholder="登录密码"
              placeholderClass="auth-placeholder"
              onInput={(event) => setPassword(event.detail.value)}
              disabled={busy}
            />
            <CheckboxGroup onChange={(event) => setKeepLogin(event.detail.value.includes("keep"))}>
              <Label className="auth-keep-login">
                <Checkbox value="keep" checked={keepLogin} disabled={busy} color="#345f38" />
                <Text>在此设备记住账号并保持登录</Text>
              </Label>
            </CheckboxGroup>
            <Button
              className="auth-submit"
              disabled={busy}
              loading={busy}
              onClick={() => void submitLogin()}
            >
              登录
            </Button>
          </View>
        )}

        <Text className={`auth-message ${snapshot.status === "ERROR" ? "auth-message-error" : ""}`}>
          {snapshot.message}
        </Text>
        <Text className="auth-footnote">账号由机构邀请开通；本页面不提供自行注册。</Text>
      </View>

    </View>
  );
}
