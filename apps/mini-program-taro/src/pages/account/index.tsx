import { CampusSelector } from "../../components/campus-selector";
import { Button, Image, Input, Text, View } from "@tarojs/components";
import Taro, { useDidShow, useDidHide } from "@tarojs/taro";
import { useEffect, useMemo, useRef, useState } from "react";
import { useOrganizationPageSession } from "../../auth/runtime-session";
import { isNewPasswordValid, isNewUsernameValid } from "../../auth/invite-session";
import { hasRoleAccess } from "../../auth/role-gate";
import { accountHomeForRoles, navigateBackOrRedirect } from "../../navigation";
import "./index.css";

type Membership = {
  readonly tenant_id: string;
  readonly campus_ids: readonly string[];
  readonly status: string;
  readonly capabilities: readonly string[];
};
type Account = {
  readonly actor_id: string;
  readonly username: string;
  readonly display_name: string;
  readonly account_status: "ACTIVE" | "SUSPENDED" | "REVOKED";
  readonly staff_start_date?: string | null;
  readonly memberships: readonly Membership[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isAccount(value: unknown): value is Account {
  return isRecord(value) && typeof value.actor_id === "string" && typeof value.username === "string" &&
    typeof value.display_name === "string" && Array.isArray(value.memberships);
}
function errorMessage(error: unknown): string {
  if (isRecord(error) && typeof error.statusCode === "number") {
    if (error.statusCode === 401) return "登录已过期，请重新登录。";
    if (error.statusCode === 403) return "当前账号没有此项账号管理权限。";
    if (error.statusCode === 409) return "账号或申请状态已变化，请重新进入本页核对后重试。";
    if (error.statusCode === 429) return "验证次数过多，请稍后再试。";
  }
  return "账号服务暂时无法完成请求，请稍后重试。";
}

export default function AccountPage() {
  const inviteSession = useOrganizationPageSession();
  const [account, setAccount] = useState<Account | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [usernameCurrentPassword, setUsernameCurrentPassword] = useState("");
  const [passwordCurrentPassword, setPasswordCurrentPassword] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState("正在核对当前登录账号…");
  const [busy, setBusy] = useState(false);
  const roles = inviteSession.snapshot.roles;
  const memberships = useMemo(() => account?.memberships.filter((item) => item.status === "ACTIVE") ?? [], [account]);
  const selected = inviteSession.organization?.selected;
  const tenantId = memberships.find(item => item.tenant_id === selected?.id)?.tenant_id;
  const hasOrganizationRole = memberships.some((item) => item.capabilities.some((value) =>
    ["memberships:manage", "care:write", "daily:create"].includes(value),
  ));
  const canEditOwnName = roles.includes("PARENT") && !hasOrganizationRole;

  const generation = useRef(0);
  const returning = useRef(false);
  async function loadAccount() {
    const request = ++generation.current;
    try {
      const session = await inviteSession.restore();
      if (request !== generation.current) return;
      if (!hasRoleAccess(session, "PARENT") && !hasRoleAccess(session, "STAFF") && !hasRoleAccess(session, "ADMIN")) {
        void Taro.reLaunch({ url: "/pages/auth/login/index" });
        return;
      }
      const value = await inviteSession.getAuthenticated("/identity/account");
      if (request !== generation.current || session !== inviteSession.snapshot) return;
      if (!isAccount(value)) throw new Error("账号资料格式不正确。");
      setAccount(value);
      setDisplayName(value.display_name);
      setMessage("");
    } catch (error) {
      if (request === generation.current) setMessage(errorMessage(error));
    }
  }
  useEffect(() => {
    void loadAccount();
    return () => { generation.current++; };
  }, []);
  useDidHide(() => {
    returning.current = true;
    generation.current++;
    setAccount(null);
    setDisplayName("");
    setNewUsername("");
    setUsernameCurrentPassword("");
    setNewPassword("");
    setPasswordCurrentPassword("");
    setMessage("正在核对当前登录账号…");
  });
  useDidShow(() => {
    if (returning.current) void loadAccount();
    returning.current = false;
  });

  async function updateName() {
    if (!displayName.trim() || (!canEditOwnName && !tenantId)) return;
    setBusy(true);
    try {
      if (canEditOwnName) {
        const result = await inviteSession.patchAuthenticated("/identity/account/profile", { display_name: displayName.trim() });
        if (isAccount(result)) setAccount(result);
        setMessage("显示姓名已更新。");
      } else {
        await inviteSession.postAuthenticated("/identity/account/profile-change-requests", {
          tenant_id: tenantId,
          display_name: displayName.trim(),
        });
        setMessage("更名申请已提交，请等待机构管理员审核。");
      }
    } catch (error) {
      setMessage(canEditOwnName && isRecord(error) && error.statusCode === 403
        ? "当前身份不能直接改名。兼任老师或管理员时，请切换到对应机构提交更名申请。"
        : errorMessage(error));
    } finally { setBusy(false); }
  }

  async function changeUsername() {
    if (busy || !usernameCurrentPassword || !isNewUsernameValid(newUsername)) return;
    setBusy(true);
    try {
      await inviteSession.patchAuthenticated("/identity/account/username", {
        current_password: usernameCurrentPassword,
        new_username: newUsername.trim(),
      });
      await inviteSession.logout();
      setMessage("用户名已更新，请使用新用户名重新登录。");
      void Taro.reLaunch({ url: "/pages/auth/login/index" });
    } catch (error) { setMessage(errorMessage(error)); }
    finally { setBusy(false); }
  }

  async function changePassword() {
    if (busy || !passwordCurrentPassword || !isNewPasswordValid(newPassword)) return;
    setBusy(true);
    try {
      await inviteSession.postAuthenticated("/identity/account/password", {
        current_password: passwordCurrentPassword,
        new_password: newPassword,
      });
      await inviteSession.logout();
      setMessage("密码已更新，请使用新密码重新登录。");
      void Taro.reLaunch({ url: "/pages/auth/login/index" });
    } catch (error) { setMessage(errorMessage(error)); }
    finally { setBusy(false); }
  }

  async function logoutAll() {
    setBusy(true);
    try {
      await inviteSession.postAuthenticated("/identity/account/logout-all", {});
      await inviteSession.logout();
      void Taro.reLaunch({ url: "/pages/auth/login/index" });
    } catch (error) { setMessage(errorMessage(error)); setBusy(false); }
  }

  async function logout() {
    if (busy) return;
    setBusy(true);
    setAccount(null);
    setMessage("正在退出当前账号…");
    await inviteSession.logout();
    void Taro.reLaunch({ url: "/pages/auth/login/index" });
  }

  return (
    <View className={roles[0] === "STAFF" ? "account-page staff-surface" : "account-page"} aria-busy={busy}>
      {roles[0] === "PARENT" && (
        <Button className="parent-return" onClick={() => void Taro.reLaunch({ url: "/pages/parent/home/index" })}>返回首页</Button>
      )}
      {roles[0] === "STAFF" && (
        <Button className="staff-return" onClick={() => void Taro.redirectTo({ url: "/pages/staff/workbench/index" })}>返回工作台</Button>
      )}
      {roles[0] === "ADMIN" && (
        <Button onClick={() => void Taro.reLaunch({ url: "/pages/organization/index" })}>{inviteSession.organization?.selected?.name || "当前机构"} · 切换机构</Button>
      )}
      <View className="account-brand">{inviteSession.brand.logo ? <Image className="account-brand-logo" src={inviteSession.brand.logo} mode="widthFix" ariaLabel={inviteSession.brand.name} /> : <Text>{inviteSession.brand.name}</Text>}</View>
      <View className="account-card account-heading">
        <Text className="account-title">我的账号</Text>
        {message && <Text className="account-message" aria-live="polite">{message}</Text>}
      </View>
      {account ? <>
        <View className="account-card">
          <Text className="account-section-title">账号资料</Text>
          <CampusSelector/>
          {roles[0] !== "PARENT" && (
            <Text className="account-copy">本小程序使用 OPPO Sans 4.0 字体，版权归 OPPO 广东移动通信有限公司所有。</Text>
          )}
          <View className="account-detail"><Text>登录用户名</Text><Text>{account.username}</Text></View>
          {account.staff_start_date !== undefined && <View className="account-detail"><Text>上岗日期</Text><Text>{account.staff_start_date ?? "未设置"}</Text></View>}
          <View className="account-detail"><Text>账号编号</Text><Text>{account.actor_id}</Text></View>
          <View className="account-detail"><Text>账号状态</Text><Text>{account.account_status === "ACTIVE" ? "正常" : "不可用"}</Text></View>
          <View className="account-detail"><Text>当前角色</Text><Text>{roles.map((role) => role === "PARENT" ? "家长" : role === "ADMIN" ? "管理员" : "老师").join(" · ")}</Text></View>
          <View className="account-detail"><Text>所属机构</Text><Text>{selected?.name || "暂未选择"}</Text></View>
        </View>
        <View className="account-card">
          <Text className="account-section-title">展示姓名</Text>
          <Text className="account-copy">{canEditOwnName ? "此姓名显示在当前账号的新页面和新操作中。" : "机构身份更名需要机构管理员审核，历史记录会保留原姓名快照。"}</Text>
          <Input className="account-input" value={displayName} maxlength={80} onInput={(event) => setDisplayName(event.detail.value)} placeholder="请输入展示姓名" />
          {!canEditOwnName && <Text className="account-copy">{tenantId ? "更名申请将提交至所属机构。" : "请先选择有效的所属机构。"}</Text>}
          <Button className="account-primary" disabled={busy || !displayName.trim() || (!canEditOwnName && !tenantId)} onClick={() => void updateName()}>{canEditOwnName ? "保存姓名" : "提交更名申请"}</Button>
        </View>
        <View className="account-card">
          <Text className="account-section-title">登录与安全</Text>
          <View className="account-form">
            <Text className="account-label">修改用户名</Text>
            <Input className="account-input" value={usernameCurrentPassword} password maxlength={-1} onInput={(event) => setUsernameCurrentPassword(event.detail.value)} placeholder="当前密码" />
            <Input className="account-input" value={newUsername} maxlength={-1} onInput={(event) => setNewUsername(event.detail.value)} placeholder="新用户名（至少 6 个字符）" />
            <Button className="account-secondary" disabled={busy || !usernameCurrentPassword || !isNewUsernameValid(newUsername)} onClick={() => void changeUsername()}>修改用户名并重新登录</Button>
          </View>
          <View className="account-form">
            <Text className="account-label">修改密码</Text>
            <Input className="account-input" value={passwordCurrentPassword} password maxlength={-1} onInput={(event) => setPasswordCurrentPassword(event.detail.value)} placeholder="当前密码" />
            <Input className="account-input" value={newPassword} password maxlength={-1} onInput={(event) => setNewPassword(event.detail.value)} placeholder="新密码（含英文字母和数字）" />
            <Button className="account-secondary" disabled={busy || !passwordCurrentPassword || !isNewPasswordValid(newPassword)} onClick={() => void changePassword()}>修改密码并重新登录</Button>
          </View>
          <View className="account-session-actions">
            <Button className="account-secondary" disabled={busy} onClick={() => void logoutAll()}>退出所有设备</Button>
            <Button className="account-secondary" disabled={busy} onClick={() => void logout()}>退出当前设备</Button>
          </View>
        </View>
      </> : <View className="account-card"><Text className="account-copy">正在读取或无法读取账号资料，请重新登录后再试。</Text><Button className="account-secondary" onClick={() => void Taro.redirectTo({ url: "/pages/auth/login/index" })}>前往登录</Button></View>}
      {roles[0] !== "PARENT" && roles[0] !== "STAFF" && <Button className="account-secondary account-home" onClick={() =>
        navigateBackOrRedirect(
          Taro.getCurrentPages().length,
          accountHomeForRoles(roles),
          () => void Taro.navigateBack(),
          (url) => void Taro.redirectTo({ url }),
        )
      }>返回上一页</Button>}
    </View>
  );
}
