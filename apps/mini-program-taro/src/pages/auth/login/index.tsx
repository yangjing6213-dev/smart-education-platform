import snack from "../../../assets/tongxin-snack.png";
import { Button, Checkbox, CheckboxGroup, Form, Image, Input, Label, Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import {
  inviteSession, rememberedInviteUsername, saveRememberedInviteUsername, currentBrand, organizationPage, publicEntry, loginPublicHome,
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

function destination(snapshot:InviteSessionSnapshot) {
  const selected=inviteSession.organizations?.state.selected;
  const requested=publicEntry.state.organization;
  if (!snapshot.roles[0] || !selected || (requested && requested.id!==selected.id)) return organizationPage;
  return rolePages[snapshot.roles[0]];
}

function isBusy(snapshot: InviteSessionSnapshot): boolean {
  return snapshot.status === "BUSY" || snapshot.status === "CHECKING";
}

export default function InviteLoginPage() {
  const brand=currentBrand(true);
  const [username, setUsername] = useState(rememberedInviteUsername);
  const [password, setPassword] = useState("");
  const [keepLogin, setKeepLogin] = useState(Boolean(username));
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);
  const [snapshot, setSnapshot] = useState<InviteSessionSnapshot>(inviteSession.snapshot);

  useEffect(() => {
    let mounted = true;
    void inviteSession.restore().then((next) => {
      if (mounted) {setSnapshot(next); if (next.status==="READY" && destination(next)===organizationPage) void Taro.reLaunch({url:organizationPage});}
    });
    return () => {
      mounted = false;
    };
  }, []);

  async function submitLogin(fields: Record<string, unknown> = {}) {
    if (submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);
    // 微信原生表单提交时，自动填充或刚输入的最后一个字符可能尚未同步到 React。
    const account = typeof fields.username === "string" ? fields.username.trim() : "";
    const secret = typeof fields.password === "string" ? fields.password : "";
    const pending = inviteSession.login(account, secret, keepLogin);
    setUsername(account);
    setPassword("");
    try {
      const next = await pending;
      if (next.status === "READY") {
        try {
          saveRememberedInviteUsername(keepLogin ? account : "");
        } catch {
          setSnapshot({ ...next, message: "已登录，本机的记住账号设置暂未保存。" });
          return;
        }
      }
      setSnapshot(next);
      if(next.status==="READY") void Taro.reLaunch({url:destination(next)});
    } finally {
      setSubmitting(false);
      submitLock.current = false;
    }
  }

  async function signOut() {
    setSnapshot(await inviteSession.logout());
    publicEntry.clear();
    void Taro.reLaunch({url:"/pages/auth/login/index"});
  }

  function enterRole(role: InviteRole) {
    if (!hasRoleAccess(snapshot, role)) return;
    void Taro.redirectTo({ url: rolePages[role] });
  }

  const busy = submitting || isBusy(snapshot);

  return (
    <View className="auth-page">
      <View className="auth-brand mini-home-brand-header">
        {brand.logo?<Image className="auth-brand-logo" src={brand.logo} mode="aspectFit" ariaLabel={brand.name}/>:<Text>{brand.name}</Text>}
        <Button
          className="auth-back mini-home-return"
          onClick={() => void Taro.reLaunch({ url: loginPublicHome() })}
        >
          返回首页
        </Button>
      </View>

      <View className="auth-welcome">
        <View>
          <Text className="auth-title">欢迎回来</Text>
          <Text className="auth-description">请使用机构邀请账号登录</Text>
        </View>
        {brand.original && <Image mode="aspectFit" aria-hidden className="auth-scene" src={snack}/>}
      </View>
      <View className="auth-card">

        {snapshot.status === "READY" ? (
          <View className="auth-ready">
            <Text className="auth-ready-name">{!snapshot.roles[0] || snapshot.displayName.endsWith(roleNames[snapshot.roles[0]]) ? snapshot.displayName : snapshot.displayName + roleNames[snapshot.roles[0]]}，你好！</Text>
            <Text className="auth-ready-role">
              {snapshot.roles.map((role) => roleNames[role]).join(" · ")}
            </Text>
            <Text className="auth-status-copy">
              已按您的账号权限显示可用服务入口。
            </Text>
            <View className="auth-role-actions">
              <Button className="auth-role-button" onClick={()=>void Taro.reLaunch({url:organizationPage})}>我的机构与授权</Button>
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
          <Form className="auth-form" onSubmit={(event) => submitLogin(event.detail.value)}>
            <Input
              className="auth-input"
              name="username"
              value={username}
              maxlength={-1}
              placeholder="受邀账号"
              placeholderClass="auth-placeholder"
              onInput={(event) => setUsername(event.detail.value)}
              disabled={busy}
            />
            <Input
              className="auth-input"
              name="password"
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
              formType="submit"
            >
              登录
            </Button>
          </Form>
        )}

        <Text className={`auth-message ${snapshot.status === "ERROR" ? "auth-message-error" : ""}`}>
          {snapshot.message}
        </Text>
        <Text className="auth-footnote">账号由机构邀请开通；本页面不提供自行注册。</Text>
      </View>

    </View>
  );
}
