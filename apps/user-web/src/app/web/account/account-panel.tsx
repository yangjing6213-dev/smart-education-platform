"use client";

import { useActiveOrganization } from "../../organization/context-panel";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import styles from "./account-panel.module.css";
import { SiteBreadcrumb } from "../visitor/site-header";
import { ParentContactSettings } from "../directory-panel";
import {CampusSelector} from "../campus-selector";
import {useWebsiteIdentity} from "../website-session-context";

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

type ApiPayload = { readonly data?: unknown; readonly error?: { readonly code?: string } };

function isAccount(value: unknown): value is Account {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as Account).actor_id === "string" &&
    typeof (value as Account).username === "string" &&
    typeof (value as Account).display_name === "string" &&
    Array.isArray((value as Account).memberships)
  );
}

function requestMessage(status: number): string {
  if (status === 401) return "登录状态已失效，请重新登录。";
  if (status === 403) return "当前账号无权执行此操作。";
  if (status === 409) return "账号信息已变化或申请正在等待处理，请刷新后重试。";
  if (status === 429) return "验证次数过多，请稍后再试。";
  return "账号服务暂时无法完成请求，请稍后重试。";
}

async function accountRequest(
  path: string,
  method: "GET" | "POST" | "PATCH",
  body?: Record<string, unknown>,
): Promise<unknown> {
  const response = await fetch(`/api-local/${path}`, {
    method,
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    ...(path === "guardian-relationships" ? { headers: { "x-guardian-display": "1" } } : {}),
    ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const payload = (await response.json().catch(() => ({}))) as ApiPayload;
  if (!response.ok) throw Object.assign(new Error(requestMessage(response.status)), { status: response.status });
  return payload.data;
}

function BoundChildren() {
  const [labels, setLabels] = useState<string[] | null>();
  useEffect(() => {
    let active = true;
    void accountRequest("guardian-relationships", "GET").then((rows) => {
      if (!active) return;
      if (!Array.isArray(rows)) throw new Error();
      const children = new Map<string, string>();
      for (const row of rows) {
        if (row?.status !== "ACTIVE" || typeof row.student_id !== "string") continue;
        const name = typeof row.student_display_ref === "string" && row.student_display_ref.trim();
        const group = typeof row.class_ref === "string" && row.class_ref.trim();
        if (name) children.set(row.student_id, group ? name + " · " + group : name);
      }
      setLabels([...children.values()]);
    }).catch(() => { if (active) setLabels(null); });
    return () => { active = false; };
  }, []);
  return (
    <div>
      <dt>已绑定孩子</dt>
      <dd aria-live="polite">
        {labels === undefined ? "正在读取…" : labels === null ? "暂时无法读取绑定信息" :
          labels.length ? labels.map((label, index) => <span key={index}>{index > 0 && <br />}{label}</span>) : "当前校区暂无已绑定孩子"}
      </dd>
    </div>
  );
}

export function AccountPanel() {
  const organization = useActiveOrganization();
  const organizationName = organization?.name || "暂时无法读取机构名称";
  const identity=useWebsiteIdentity();
  const [account, setAccount] = useState<Account | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [tenantId, setTenantId] = useState("");
  const [usernameCurrentPassword, setUsernameCurrentPassword] = useState("");
  const [passwordCurrentPassword, setPasswordCurrentPassword] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState("正在读取账号资料…");
  const [busy, setBusy] = useState(false);

  const memberships = useMemo(
    () => account?.memberships.filter((membership) => membership.status === "ACTIVE") ?? [],
    [account],
  );
  const isParent = memberships.some((membership) =>
    membership.capabilities.some((capability) => ["binding:apply", "learning:summary", "leave:apply"].includes(capability)),
  );
  const hasOrganizationRole = memberships.some((membership) =>
    membership.capabilities.some((capability) => ["care:write", "daily:create", "memberships:manage"].includes(capability)),
  );
  const canEditOwnName = isParent && !hasOrganizationRole;

  async function loadAccount() {
    setBusy(true);
    try {
      const value = await accountRequest("identity/account", "GET");
      if (!isAccount(value)) throw new Error("账号资料格式不正确，请稍后重试。");
      const current = value.memberships.filter(item => item.status === "ACTIVE" && item.tenant_id === organization?.id);
      if (!current.length) {
        setAccount(null);
        setTenantId("");
        throw new Error("所属机构已变更，请重新进入工作台。");
      }
      setAccount({ ...value, memberships: current });
      setDisplayName(value.display_name);
      setTenantId(organization?.id ?? "");
      setMessage("账号资料已更新。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "账号服务暂时无法连接。");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void loadAccount();
  }, []);

  async function submitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      await accountRequest("identity/account/profile", "PATCH", { display_name: displayName.trim() });
      await loadAccount();
      setMessage("姓名已更新。其他设备将在下次读取时显示新姓名。");
    } catch (error) {
      setMessage(error instanceof Error && "status" in error && error.status === 403
        ? "当前身份不能直接改名。兼任老师或管理员时，请切换到对应机构提交更名申请。"
        : error instanceof Error ? error.message : "姓名未能更新。");
    } finally {
      setBusy(false);
    }
  }

  async function requestOrganizationName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!tenantId) return;
    setBusy(true);
    try {
      await accountRequest("identity/account/profile-change-requests", "POST", {
        tenant_id: tenantId,
        display_name: displayName.trim(),
      });
      setMessage("更名申请已提交，机构管理员审核后生效。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "更名申请未能提交。");
    } finally {
      setBusy(false);
    }
  }

  async function changeUsername(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      await accountRequest("identity/account/username", "PATCH", {
        current_password: usernameCurrentPassword,
        new_username: newUsername.trim(),
      });
      setUsernameCurrentPassword("");
      await endAllSessions("用户名已更新，请使用新用户名重新登录。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "用户名未能更新。");
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      await accountRequest("identity/account/password", "POST", {
        current_password: passwordCurrentPassword,
        new_password: newPassword,
      });
      setPasswordCurrentPassword("");
      setNewPassword("");
      await endAllSessions("密码已更新，请使用新密码重新登录。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "密码未能更新。");
    } finally {
      setBusy(false);
    }
  }

  async function endAllSessions(successMessage: string) {
    try {
      await accountRequest("identity/account/logout-all", "POST", {});
    } catch {
      // Credential changes already revoke the sessions in the API transaction.
    }
    setMessage(successMessage);
    window.location.replace("/web/login");
  }

  async function logout() {
    setBusy(true);
    try {
      await accountRequest("identity/logout", "POST", {});
      window.location.replace("/web/login");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "退出未能确认，请重试。");
      setBusy(false);
    }
  }

  async function logoutAll() {
    setBusy(true);
    try {
      await accountRequest("identity/account/logout-all", "POST", {});
      try {
        await accountRequest("identity/logout", "POST", {});
      } catch {
        // The current session is already revoked; the next login page request clears its cookie.
      }
      window.location.replace("/web/login");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "退出其他设备未能完成。");
      setBusy(false);
    }
  }

  return (
    <section className={styles.account} aria-labelledby="account-title" aria-busy={busy}>
      {identity?.role !== "staff" && <SiteBreadcrumb current="我的账号" />}
      <header className={styles.header} data-page-hero>
        <p className={styles.eyebrow}>账号安全</p>
        <h1 id="account-title">我的账号</h1>
        <p role="status" aria-live="polite">{message}</p>
      </header>

      {!account ? (
        <div className={styles.card}>
          <a className={styles.buttonSecondary} href="/web/login">前往登录</a>
          <button className={styles.buttonSecondary} type="button" onClick={() => void loadAccount()} disabled={busy}>
            重新读取
          </button>
        </div>
      ) : (
        <>
          <section className={styles.card} aria-labelledby="account-profile-heading">
            <h2 id="account-profile-heading">账号资料</h2>
            {identity?.campusDirectory?<CampusSelector/>:null}
            <dl className={styles.details}>
              <div><dt>登录用户名</dt><dd>{account.username}</dd></div>
              {account.staff_start_date !== undefined && <div><dt>上岗日期</dt><dd>{account.staff_start_date ?? "未设置"}</dd></div>}
              <div><dt>账号编号</dt><dd>{account.actor_id}</dd></div>
              <div><dt>账号状态</dt><dd>{account.account_status === "ACTIVE" ? "正常" : "不可用"}</dd></div>
              <div><dt>当前角色</dt><dd>{identity?.roleLabel??"已登录账号"}</dd></div>
              <div><dt>所属机构</dt><dd>{organizationName}</dd></div>
              {identity?.role === "parent" && account.account_status === "ACTIVE" &&
                memberships.some(m => m.tenant_id === organization?.id && m.capabilities.includes("binding:read")) &&
                <BoundChildren key={account.actor_id + ":" + organization?.id} />}
            </dl>
          </section>

          {identity?.role === "parent" && account.account_status === "ACTIVE" &&
            <p><a href="/web/usage-guide">使用指导</a></p>}
          {identity?.role === "parent" && account.account_status === "ACTIVE" && identity.campusDirectory &&
            <section className={styles.card} aria-labelledby="account-contact-heading">
              <h2 id="account-contact-heading">联系电话</h2>
              <ParentContactSettings key={account.actor_id + ":" + organization?.id} />
            </section>}

          <section className={styles.card} aria-labelledby="account-name-heading">
            <h2 id="account-name-heading">展示姓名</h2>
            <p>更名生效后，使用此账号的各机构都会显示新姓名。</p>
            <form onSubmit={(event) => void (canEditOwnName ? submitProfile(event) : requestOrganizationName(event))}>
              <label htmlFor="account-display-name">显示姓名</label>
              <input id="account-display-name" autoComplete="name" maxLength={80} value={displayName} onChange={(event) => setDisplayName(event.currentTarget.value)} required />
              {canEditOwnName ? (
                <button className={styles.buttonPrimary} type="submit" disabled={busy}>保存姓名</button>
              ) : (
                <>
                  <label htmlFor="account-tenant">所属机构</label>
                  <input id="account-tenant" readOnly value={organizationName} />
                  <button className={styles.buttonPrimary} type="submit" disabled={busy || !tenantId}>提交更名申请</button>
                </>
              )}
            </form>
          </section>

          <section className={styles.card} aria-labelledby="account-security-heading">
            <h2 id="account-security-heading">登录与安全</h2>
            <form onSubmit={(event) => void changeUsername(event)}>
              <label htmlFor="account-current-password-username">当前密码</label>
              <input id="account-current-password-username" type="password" autoComplete="current-password" value={usernameCurrentPassword} onChange={(event) => setUsernameCurrentPassword(event.currentTarget.value)} required />
              <label htmlFor="account-new-username">新用户名</label>
              <input id="account-new-username" autoComplete="username" autoCapitalize="none" pattern="\s*\S.{4,}\S\s*" title="用户名至少 6 个字符" value={newUsername} onChange={(event) => setNewUsername(event.currentTarget.value)} required />
              <button className={styles.buttonSecondary} type="submit" disabled={busy}>修改用户名</button>
            </form>
            <form onSubmit={(event) => void changePassword(event)}>
              <label htmlFor="account-current-password-password">当前密码</label>
              <input id="account-current-password-password" type="password" autoComplete="current-password" value={passwordCurrentPassword} onChange={(event) => setPasswordCurrentPassword(event.currentTarget.value)} required />
              <label htmlFor="account-new-password">新密码</label>
              <input id="account-new-password" type="password" autoComplete="new-password" pattern="(?=.*[A-Za-z])(?=.*[0-9]).+" title="密码须包含英文字母和数字" value={newPassword} onChange={(event) => setNewPassword(event.currentTarget.value)} required />
              <button className={styles.buttonSecondary} type="submit" disabled={busy}>修改密码</button>
            </form>
            <p className={styles.help}>用户名或密码变更后，所有设备都需要重新登录。忘记凭据时，请联系机构管理员重置账号凭据。</p>
            <div className={styles.actions}>
              <button className={styles.buttonSecondary} type="button" onClick={() => void logout()} disabled={busy}>退出当前设备</button>
              <button className={styles.buttonSecondary} type="button" onClick={() => void logoutAll()} disabled={busy}>退出所有设备</button>
            </div>
          </section>
        </>
      )}
    </section>
  );
}
