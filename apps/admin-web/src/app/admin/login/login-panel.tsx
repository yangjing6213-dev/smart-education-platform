"use client";

import { useEffect, useState, type FormEvent } from "react";
import styles from "./login-panel.module.css";
import { licensing, type OrganizationContext } from "../../../../../user-web/src/app/organization/licensing-client";
import { resolveWebsiteIdentity } from "../../../../../../packages/contracts/src/website-role";
import { WEBSITE_KEEP_LOGIN_HEADER } from "../../../../../../packages/contracts/src/website-session";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function AdminLoginPanel() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/identity/login", {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          [WEBSITE_KEEP_LOGIN_HEADER]: fields.has("keepLogin") ? "1" : "0",
        },
        body: JSON.stringify({
          username: String(fields.get("username") ?? "").trim(),
          password: String(fields.get("password") ?? ""),
        }),
      });
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => undefined);
        const error = isRecord(payload) && isRecord(payload.error) ? payload.error : undefined;
        setMessage(
          response.status === 401
            ? "账号或密码不正确，请重试。"
            : typeof error?.message === "string"
              ? error.message
              : "登录未完成，请检查账号信息后重试。",
        );
        return;
      }
      await response.json();
      setPassword("");
      const context=await licensing<OrganizationContext>(true,"context");
      if (!context.selectedId) {window.location.replace("/web/organizations");return;}
      if (context.organizations.some(org=>org.id===context.selectedId && org.role==="INSTITUTION_ADMIN")) {
        const state=await licensing<{status:string}>(true,"status");
        if (state.status!=="ACTIVE") {window.location.replace("/admin/licensing");return;}
      }
      const current = await fetch("/api/admin/me", { credentials: "same-origin", cache: "no-store", redirect: "error" });
      if (!current.ok) throw new Error("Identity unavailable");
      const payload: unknown = await current.json();
      const identity = resolveWebsiteIdentity(isRecord(payload) ? payload.data : undefined);
      if (!identity) throw new Error("Identity unavailable");
      if (identity.role !== "admin") {
        window.location.replace(identity.workbenchHref);
        return;
      }

      const requested = new URLSearchParams(window.location.search).get("next");
      const nextPath =
        requested === "/admin/account" ||
        requested === "/admin/accounts" ||
        requested === "/admin/learning" ||
        requested === "/admin/licensing" ||
        requested === "/admin/home-content" ||
        requested === "/admin/institution" ||
        requested === "/admin/staff-daily-review" ||
        requested === "/admin/monthly-feedback-review" ||
        requested === "/admin/child-monthly-review" ||
        requested === "/admin/staff-tasks" ||
        requested === "/admin/care-record-review" ||
        requested === "/admin/binding-review" ||
        requested === "/admin/notice-review" ||
        requested === "/admin/student-transfers" ||
        requested === "/admin/meals" ||
        requested === "/admin/fees" ||
        requested === "/admin/leave-review" ||
        requested === "/admin/health-incident-review" ||
        requested === "/admin/resources" ||
        requested === "/admin/guides"
          ? requested
          : "/admin/institution";
      window.location.replace(nextPath);
    } catch {
      setMessage("暂时无法连接登录服务，请稍后重试。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      aria-busy={!ready || busy}
      className={styles.form}
      onSubmit={(event) => void submit(event)}
    >
      <label className={styles.field} htmlFor="admin-login-username">
        账号
        <input
          autoComplete="username"
          disabled={!ready || busy}
          id="admin-login-username"
          name="username"
          onChange={(event) => setUsername(event.currentTarget.value)}
          required
          type="text"
          value={username}
        />
      </label>
      <label className={styles.field} htmlFor="admin-login-password">
        密码
        <input
          autoComplete="current-password"
          disabled={!ready || busy}
          id="admin-login-password"
          name="password"
          onChange={(event) => setPassword(event.currentTarget.value)}
          required
          type="password"
          value={password}
        />
      </label>
      <label className={styles.keepLogin}>
        <input type="checkbox" name="keepLogin" aria-label="在此设备保持登录" aria-describedby="keep-login-hint" disabled={!ready || busy} />
        <span>在此设备保持登录<small id="keep-login-hint">公用设备请勿勾选</small></span>
      </label>
      <p aria-live="polite" className={styles.message} role="status">
        {message}
      </p>
      <button className={styles.submit} disabled={!ready || busy} type="submit">
        {busy ? "正在登录…" : "登录"}
      </button>
    </form>
  );
}
