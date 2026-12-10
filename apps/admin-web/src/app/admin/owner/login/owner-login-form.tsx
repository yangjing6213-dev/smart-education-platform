"use client";

import { useEffect, useState, type FormEvent } from "react";
import styles from "../owner.module.css";

export function OwnerLoginForm() {
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => setReady(true), []);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setMessage("");

    try {
      const response = await fetch("/api/admin/licensing/owner/login", {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
        redirect: "error",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          username: String(fields.get("username") ?? "").trim(),
          password: String(fields.get("password") ?? ""),
        }),
      });
      if (response.ok) {
        window.location.replace("/admin/owner");
        return;
      }

      if (response.status === 401 || response.status === 403) {
        setMessage("请核对平台所有者账号和密码。");
      } else if (response.status === 429) {
        setMessage("登录尝试过于频繁，请稍后重试。");
      } else if (response.status === 400) {
        setMessage("请输入有效的账号和密码。");
      } else {
        setMessage("平台登录暂不可用，请稍后重试。");
      }
    } catch {
      setMessage("暂时无法连接平台，请检查网络后重试。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={styles.signInForm} method="post" aria-busy={busy} onSubmit={(event) => void signIn(event)}>
      <label htmlFor="platform-username">
        账号
        <input id="platform-username" name="username" autoComplete="username" maxLength={128} required disabled={!ready || busy} />
      </label>
      <label htmlFor="platform-password">
        密码
        <input id="platform-password" name="password" type="password" autoComplete="current-password" maxLength={1024} required disabled={!ready || busy} />
      </label>
      {message && <p className={styles.signInError} role="alert">{message}</p>}
      <button className={styles.primary} type="submit" disabled={!ready || busy}>
        {busy ? "正在登录…" : "进入平台后台"}
      </button>
    </form>
  );
}
