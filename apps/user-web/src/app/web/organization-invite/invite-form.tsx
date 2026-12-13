"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { clearOrganizationViews, licensing, requestId } from "../../organization/licensing-client";
import styles from "../../organization/organization.module.css";

async function signIn(username: string, password: string) {
  const r = await fetch("/api-local/identity/login", {
    method: "POST",
    credentials: "same-origin",
    redirect: "error",
    cache: "no-store",
    headers: { "content-type": "application/json", "x-tongxin-keep-login": "0" },
    body: JSON.stringify({ username, password }),
  });
  if (!r.ok) throw new Error(r.status === 401 ? "账号或密码不正确。" : "暂时无法登录，请重试。");
}
export function InviteForm({ initialSignedIn }: { initialSignedIn: boolean }) {
  const [token, setToken] = useState(""),
    [signed, setSigned] = useState(initialSignedIn),
    [mode, setMode] = useState<"login" | "register">("login"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [accepted, setAccepted] = useState("");
  const attempt = useRef({ fingerprint: "", id: "" });
  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const input = fragment.get("token");
    if (input) {
      setToken(input);
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget,
      fd = new FormData(form);
    const username = String(fd.get("username") ?? "").trim(),
      password = String(fd.get("password") ?? ""),
      displayName = String(fd.get("displayName") ?? "").trim();
    setBusy(true);
    setError("");
    const fingerprint = [signed ? "member" : mode, username, token].join("/");
    if (attempt.current.fingerprint !== fingerprint)
      attempt.current = { fingerprint, id: requestId() };
    try {
      if (!signed && mode === "login") {
        await signIn(username, password);
        setSigned(true);
      }
      let organizationId = accepted;
      if (!organizationId) {
        const account = !signed && mode === "register" ? { username, password, displayName } : {};
        const reply = await licensing<{ organizationId: string }>(false, "invites/accept", {
          token: token.trim(),
          requestId: attempt.current.id,
          ...account,
        });
        organizationId = reply.organizationId;
        setAccepted(organizationId);
        setToken("");
      }
      if (!signed && mode === "register") {
        await signIn(username, password);
        setSigned(true);
      }
      const selection = await licensing<{ selectedId: string }>(false, "select", {
        organizationId,
      });
      if (selection.selectedId !== organizationId)
        throw new Error("机构已绑定，请登录后选择所在机构。");
      form.reset();
      clearOrganizationViews();
      window.location.replace("/admin/licensing");
    } catch (e) {
      setError(e instanceof Error ? e.message : "暂时无法接受邀请，请重试。");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main id="main-content" className={styles.page}>
      <h1>接受机构管理员邀请</h1>
      <section className={styles.card}>
        {accepted && <p role="status">邀请已接受。完成登录后即可管理该机构的授权。</p>}
        {!signed && (
          <div className={styles.tabs}>
            <button aria-pressed={mode === "login"} type="button" onClick={() => setMode("login")}>
              使用已有账号
            </button>
            <button
              aria-pressed={mode === "register"}
              type="button"
              onClick={() => setMode("register")}
            >
              受邀注册
            </button>
          </div>
        )}
        <form onSubmit={submit}>
          <fieldset disabled={busy}>
            {!accepted && (
              <label>
                管理员邀请凭证
                <input
                  type="password"
                  name="token"
                  required
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={80}
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                />
              </label>
            )}
            {signed ? (
              <p>邀请将绑定到当前已登录的账号。</p>
            ) : (
              <>
                <label>
                  账号
                  <input
                    name="username"
                    required
                    minLength={mode === "register" ? 6 : 1}
                    maxLength={256}
                    autoComplete="username"
                  />
                </label>
                {mode === "register" && (
                  <label>
                    显示名称
                    <input required name="displayName" maxLength={80} />
                  </label>
                )}
                <label>
                  密码
                  <input
                    type="password"
                    required
                    name="password"
                    autoComplete={mode === "register" ? "new-password" : "current-password"}
                    minLength={mode === "register" ? 8 : 1}
                    maxLength={256}
                  />
                </label>
                {mode === "register" && (
                  <p>账号至少六个字符。密码至少八个字符，同时包含字母和数字。</p>
                )}
              </>
            )}
            <button data-action-kind="primary">
              {busy
                ? "正在处理…"
                : accepted
                  ? "进入机构"
                  : signed
                    ? "用当前账号接受邀请"
                    : mode === "register"
                      ? "注册并接受邀请"
                      : "登录并接受邀请"}
            </button>
          </fieldset>
        </form>
        <p role="alert">{error}</p>
        {accepted && <a href="/web/organizations">返回机构选择</a>}
      </section>
    </main>
  );
}
