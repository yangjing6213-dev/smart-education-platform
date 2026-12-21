"use client";

import { useEffect, useRef, useState } from "react";
import {
  InviteSessionClient,
  inviteNextPath,
  type InviteService,
  type InviteSessionSnapshot,
} from "../../../local-synthetic/invite-session";
import { trailId } from "../../../../../../packages/contracts/src/growth-trail";
import { DirectionIcon } from "../direction-icon";
import styles from "./login-panel.module.css";

const initial: InviteSessionSnapshot = {
  status: "CHECKING",
  displayName: "",
  services: [],
  message: "正在核对登录状态…",
};

export function LoginPanel() {
  const clientRef = useRef<InviteSessionClient | null>(null);
  const [snapshot, setSnapshot] = useState(initial);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [noteId, setNoteId] = useState("");
  const [nextPath, setNextPath] = useState<InviteService["href"] | null>(null);

  useEffect(() => {
    const id = new URLSearchParams(window.location.hash.slice(1)).get("trail");
    if (trailId(id)) setNoteId(id);
    setNextPath(inviteNextPath(new URLSearchParams(window.location.search).get("next")));
    const client = new InviteSessionClient({ baseUrl: window.location.origin });
    clientRef.current = client;
    void client.restore().then(() => {
      if (clientRef.current === client) setSnapshot(client.snapshot);
    });
    return () => {
      if (clientRef.current === client) clientRef.current = null;
      client.disconnect();
    };
  }, []);


  const perform = async (action: (client: InviteSessionClient) => Promise<void>) => {
    const client = clientRef.current;
    if (!client) return;
    const work = action(client);
    setSnapshot(client.snapshot);
    await work;
    if (clientRef.current === client) setSnapshot(client.snapshot);
  };
  const roleLabel = snapshot.roleLabel ??
    (snapshot.services.some((service) => service.href.startsWith("/web/staff/")) ? "老师" : "家长");
  const greetingName = snapshot.displayName.endsWith(roleLabel)
    ? snapshot.displayName
    : snapshot.displayName + roleLabel;
  const busy = snapshot.status === "CHECKING" || snapshot.status === "BUSY";
  const entryLabel = snapshot.role === "parent" ? "进入同芯智慧陪伴学园" : "进入工作台";
  const trail = noteId && (snapshot.services.some(item => item.href === "/admin/institution")
    ? { href: "/admin/growth-trail" } : snapshot.services.find(item =>
    item.href === "/web/staff/growth-trail" || item.href === "/web/parent/growth-trail"));
  const unavailableTarget =
    snapshot.status === "READY" &&
    nextPath &&
    !snapshot.services.some((service) => service.href === nextPath);

  return (
    <section
      className={styles.card}
      aria-labelledby="invite-login-title"
      aria-busy={busy}
      data-invite-state={snapshot.status}
    >
      <p className={styles.eyebrow}>欢迎回来</p>
      <h2 id="invite-login-title">
        {snapshot.status === "READY" ? (snapshot.displayName ? greetingName + "，你好！" : "账号已登录") : "账号登录"}
      </h2>
      <p
        className={styles.status}
        role={
          snapshot.status === "ERROR" ||
          snapshot.status === "DENIED" ||
          snapshot.status === "LOGOUT_FAILED"
            ? "alert"
            : "status"
        }
        aria-live="polite"
      >
        {snapshot.message}
      </p>
      {snapshot.status === "READY" ? (
        <>
          {unavailableTarget ? (
            <p className={styles.notice}>当前账号无权打开刚才的页面，请选择下面已授权的服务。</p>
          ) : null}
          <div className={styles.services}>
            <a href={trail ? trail.href + "#" + noteId : snapshot.organizationHref ?? "/web/workspace"} className={styles.primary} data-invite-service>
              {trail ? "打开今日成长轨迹" : entryLabel}<DirectionIcon />
            </a>
          </div>
          <button
            type="button"
            className={styles.secondary}
            data-invite-logout
            onClick={() => void perform((client) => client.logout())}
          >
            退出登录
          </button>
        </>
      ) : snapshot.status === "LOGOUT_FAILED" ? (
        <button
          type="button"
          className={styles.secondary}
          data-invite-logout
          onClick={() => void perform((client) => client.logout())}
        >
          重试退出登录
        </button>
      ) : (
        <form
          data-invite-login
          onSubmit={(event) => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            setPassword("");
            void perform((client) => client.login(
              String(fields.get("username") ?? ""),
              String(fields.get("password") ?? ""),
              fields.has("keepLogin"),
            ));
          }}
        >
          <label htmlFor="invite-username">受邀账号</label>
          <input
            id="invite-username"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={username}
            onChange={(event) => setUsername(event.currentTarget.value)}
            required
            disabled={busy}
          />
          <label htmlFor="invite-password">密码</label>
          <input
            id="invite-password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.currentTarget.value)}
            required
            disabled={busy}
          />
          <label className={styles.keepLogin}>
            <input type="checkbox" name="keepLogin" disabled={busy} />
            在此设备保持登录
          </label>
          <button type="submit" className={styles.primary} data-invite-submit disabled={busy}>
            {busy ? "正在核对…" : "登录并进入服务"}
            <DirectionIcon />
          </button>
          <p className={styles.help}>暂不开放自主注册。如未收到邀请账号，请联系机构负责人。</p>
        </form>
      )}
    </section>
  );
}
