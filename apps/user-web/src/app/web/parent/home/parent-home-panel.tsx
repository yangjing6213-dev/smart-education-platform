"use client";

import { CarePhoto } from "../../../../../../../packages/brand-assets/care-photo";

import { FamilyServices } from "./family-services";
import { beijingDate, schoolDayLabel } from "../../staff/business-date";
import { TongxinIcon } from "../../tongxin-icon";
import { ParentHealthPanel } from "./parent-health-panel";
import { ParentNoticesPanel } from "./parent-notices-panel";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  InviteSessionClient,
  type InviteSessionSnapshot,
} from "../../../../local-synthetic/invite-session";
import {
  ParentCareInviteClient,
  type ParentCareInviteAction,
  type ParentCareInviteSnapshot,
} from "../../../../local-synthetic/parent-care-invite-client";
import { ParentHomeAction } from "./parent-home-action";
import styles from "./parent-home.module.css";

const initialInvite: InviteSessionSnapshot = {
  status: "CHECKING",
  displayName: "",
  services: [],
  message: "正在核对登录状态…",
};
const initialCare: ParentCareInviteSnapshot = {
  status: "IDLE",
  records: [],
  message: "请先登录家长账号。",
};
const receiptLabels = {
  UNREAD: "未读",
  READ: "已读",
  ACKNOWLEDGED: "已确认知悉",
} as const;
const detailFields = [
  ["arrival", "到离状态"],
  ["homework", "作业整理"],
  ["meal", "餐食情况"],
  ["rest", "午休情况"],
  ["activity", "活动参与"],
  ["wellbeing", "一般状态"],
] as const;
type CurrentClients = {
  readonly invite: InviteSessionClient;
  readonly care: ParentCareInviteClient;
  busy: boolean;
};

function canReadCare(snapshot: InviteSessionSnapshot): boolean {
  return (
    snapshot.status === "READY" &&
    snapshot.services.some((service) => service.href === "/web/parent/home")
  );
}

export function ParentHomePanel() {
  const [showHealth, setShowHealth] = useState(false);
  useEffect(() => {
    function showTarget() {
      if (location.hash === "#parent-health") setShowHealth(true);
    }
    showTarget();
    window.addEventListener("hashchange", showTarget);
    return () => window.removeEventListener("hashchange", showTarget);
  }, []);
  useEffect(() => {
    if (showHealth) document.getElementById("parent-health")?.focus();
  }, [showHealth]);
  const clientsRef = useRef<CurrentClients | null>(null);
  const [inviteSnapshot, setInviteSnapshot] = useState(initialInvite);
  const [careSnapshot, setCareSnapshot] = useState(initialCare);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [filter, setFilter] = useState("");

  useEffect(() => {
    const current: CurrentClients = {
      invite: new InviteSessionClient({ baseUrl: window.location.origin }),
      care: new ParentCareInviteClient({ baseUrl: window.location.origin }),
      busy: false,
    };
    clientsRef.current = current;
    void (async () => {
      await current.invite.restore();
      if (clientsRef.current !== current) return;
      setInviteSnapshot(current.invite.snapshot);
      if (canReadCare(current.invite.snapshot)) {
        setCareSnapshot({
          ...initialCare,
          status: "CONNECTING",
          message: "正在读取已发布的成长记录…",
        });
        await current.care.refresh();
        if (clientsRef.current === current) setCareSnapshot(current.care.snapshot);
      }
    })();
    return () => {
      current.invite.disconnect();
      current.care.disconnect();
      if (clientsRef.current === current) clientsRef.current = null;
    };
  }, []);

  const login = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const current = clientsRef.current;
    if (!current || current.busy) return;
    current.busy = true;
    const fields = new FormData(event.currentTarget);
    const loginRequest = current.invite.login(
      String(fields.get("username") ?? ""),
      String(fields.get("password") ?? ""),
      fields.has("keepLogin"),
    );
    setInviteSnapshot(current.invite.snapshot);
    await loginRequest;
    if (clientsRef.current !== current) return;
    setInviteSnapshot(current.invite.snapshot);
    setPassword("");
    if (canReadCare(current.invite.snapshot)) {
      setCareSnapshot({
        ...initialCare,
        status: "CONNECTING",
        message: "正在读取已发布的成长记录…",
      });
      await current.care.refresh();
      if (clientsRef.current === current) setCareSnapshot(current.care.snapshot);
    } else {
      current.care.disconnect();
      setCareSnapshot({
        ...initialCare,
        status: "DENIED",
        message: "当前账号没有成长记录查看权限。",
      });
    }
    if (clientsRef.current === current) current.busy = false;
  };

  const logout = async () => {
    const current = clientsRef.current;
    if (!current || current.busy) return;
    current.busy = true;
    current.care.disconnect();
    setFilter("");
    setCareSnapshot(initialCare);
    await current.invite.logout();
    if (clientsRef.current !== current) return;
    setInviteSnapshot(current.invite.snapshot);
    current.busy = false;
  };

  const refresh = async () => {
    const current = clientsRef.current;
    if (!current || current.busy || !canReadCare(current.invite.snapshot)) return;
    current.busy = true;
    setCareSnapshot({ ...current.care.snapshot, status: "BUSY", message: "正在刷新成长记录…" });
    await current.care.refresh();
    if (clientsRef.current === current) {
      setCareSnapshot(current.care.snapshot);
      current.busy = false;
    }
  };

  const receipt = async (recordId: string, action: ParentCareInviteAction) => {
    const current = clientsRef.current;
    if (!current || current.busy || !canReadCare(current.invite.snapshot)) return;
    current.busy = true;
    setCareSnapshot({ ...current.care.snapshot, status: "BUSY", message: "正在更新成长记录…" });
    await current.care.receipt(recordId, action);
    if (clientsRef.current === current) {
      setCareSnapshot(current.care.snapshot);
      current.busy = false;
    }
  };

  const busy =
    inviteSnapshot.status === "CHECKING" ||
    inviteSnapshot.status === "BUSY" ||
    careSnapshot.status === "CONNECTING" ||
    careSnapshot.status === "BUSY";
  const hasCareAccess = canReadCare(inviteSnapshot);
  const retryableInvite = ["READY", "DENIED", "ERROR", "LOGOUT_FAILED"].includes(
    inviteSnapshot.status,
  );

  const [today, setToday] = useState<string>();
  useEffect(() => {
    const update = () => setToday(beijingDate());
    update();
    const interval = window.setInterval(update, 30_000);
    window.addEventListener("focus", update);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", update);
    };
  }, []);
  const ready = hasCareAccess && careSnapshot.status === "READY";
  const records = ready ? careSnapshot.records : [];
  const labels = [...new Set(records.map(row => row.studentLabel))];
  const filtered = filter && labels.includes(filter) ? filter : "";
  const visible = records.filter(row => !filtered || row.studentLabel === filtered)
    .sort((a, b) => b.date.localeCompare(a.date));
  const daily = visible.filter(row => row.date === today);
  const unread = daily.filter(row => row.receipt === "UNREAD").length;
  const headline = !ready || !today
    ? "孩子的今天"
    : unread ? `今天有 ${unread} 条新记录`
    : daily.length ? `今天已发布 ${daily.length} 条记录` : "今天还没有已发布记录";

  return (
    <>
    <FamilyServices>
      <div className="school-day-meta">
        {labels.length > 1 ? (
          <select aria-label="按成长记录中的孩子名称筛选" value={filtered}
            onChange={event => setFilter(event.currentTarget.value)}>
            <option value="">全部孩子</option>
            {labels.map(label => <option key={label} value={label}>{label}</option>)}
          </select>
        ) : <span>{labels[0] ?? "家长首页"}</span>}
        {today && <time dateTime={today}>{schoolDayLabel(today)}</time>}
      </div>
      <h1>{headline}</h1>
      {(careSnapshot.status === "ERROR" || careSnapshot.status === "DENIED") &&
        <p role="status">暂时无法读取成长记录，请在下方重试。</p>}
    </FamilyServices>
    <div className={styles.services}>
    <section
      aria-labelledby="parent-care-title"
      aria-busy={busy}
      className={styles.panel}
      data-parent-care-state={hasCareAccess ? careSnapshot.status : inviteSnapshot.status}
      id="parent-care"
      tabIndex={-1}
    >
      <div className={styles.sectionHeading}>
        <h2 id="parent-care-title">
          <TongxinIcon name="leaf" size={21} />
          成长记录
        </h2>
      </div>

      {!hasCareAccess ? (
        <div className={styles.stateCard}>
          {inviteSnapshot.status === "IDLE" ? (
            <>
              <h3>账号登录</h3>
              <p role="status" aria-live="polite">
                {inviteSnapshot.message}
              </p>
              <form onSubmit={(event) => void login(event)}>
                <label>
                  登录账号
                  <input
                    autoComplete="username"
                    name="username"
                    maxLength={120}
                    onChange={(event) => setUsername(event.currentTarget.value)}
                    required
                    value={username}
                  />
                </label>
                <label>
                  密码
                  <input
                    autoComplete="current-password"
                    name="password"
                    onChange={(event) => setPassword(event.currentTarget.value)}
                    required
                    type="password"
                    value={password}
                  />
                </label>
                <label className={styles.keepLogin}>
                  <input type="checkbox" name="keepLogin" disabled={busy} />
                  在此设备保持登录
                </label>
                <ParentHomeAction disabled={busy} icon="user" type="submit">
                  {busy ? "正在验证…" : "登录并查看成长记录"}
                </ParentHomeAction>
              </form>
            </>
          ) : inviteSnapshot.status === "CHECKING" || inviteSnapshot.status === "BUSY" ? (
            <p role="status" aria-live="polite">
              {inviteSnapshot.message}
            </p>
          ) : (
            <>
              <h3>当前账号无法查看成长记录</h3>
              <p role="status" aria-live="polite">
                {inviteSnapshot.status === "READY"
                  ? "此账号暂时无法查看成长记录，请联系老师。"
                  : inviteSnapshot.message}
              </p>
              {retryableInvite ? (
                <ParentHomeAction
                  disabled={busy}
                  icon="user"
                  onClick={() => void logout()}
                  variant="secondary"
                >
                  使用其他账号
                </ParentHomeAction>
              ) : null}
            </>
          )}
        </div>
      ) : (
        <>
          <div className={styles.toolbar}>
            <p className={styles.status} role="status" aria-live="polite">
              {careSnapshot.message}
            </p>
            <ParentHomeAction
              data-parent-care-refresh
              onClick={() => void refresh()}
              pending={busy}
              variant="secondary"
            >
              {busy ? "正在更新…" : "刷新成长记录"}
            </ParentHomeAction>
            <ParentHomeAction
              data-parent-care-logout
              disabled={busy}
              icon="user"
              onClick={() => void logout()}
              variant="secondary"
            >
              退出登录
            </ParentHomeAction>
          </div>

          {careSnapshot.status === "ERROR" || careSnapshot.status === "DENIED" ? (
            <div className={styles.stateCard} role="alert">
              <h3>
                {careSnapshot.status === "DENIED" ? "暂时无法查看成长记录" : "成长记录暂不可用"}
              </h3>
              <p>{careSnapshot.message}</p>
            </div>
          ) : careSnapshot.status !== "READY" ? (
            <p className={styles.stateCard} role="status">
              {careSnapshot.message}
            </p>
          ) : careSnapshot.records.length === 0 ? (
            <p className={styles.stateCard}>当前没有已发布的成长记录。</p>
          ) : (
            <div className={styles.recordList}>
              {visible.map((record) => (
                <article
                  className={styles.recordCard}
                  data-parent-care-row
                  data-record-id={record.id}
                  data-receipt={record.receipt}
                  key={record.id}
                >
                  <div className={styles.recordHeading}>
                    <h3>
                      {record.studentLabel} · <time dateTime={record.date}>{record.date}</time>
                    </h3>
                    <span className={styles.receipt}>{receiptLabels[record.receipt]}</span>
                  </div>
                  {record.receipt === "UNREAD" ? (
                    <>
                      <p className={styles.summary} data-parent-care-alert role="status">
                        新成长记录已发布，打开后可查看当日摘要。
                      </p>
                      <ParentHomeAction
                        data-parent-care-action="read"
                        disabled={busy}
                        icon="book"
                        onClick={() => void receipt(record.id, "read")}
                      >
                        打开成长记录
                      </ParentHomeAction>
                    </>
                  ) : (
                    <>
                      <dl className={styles.details}>
                        {detailFields.map(([field, label]) => (
                          <div className={styles.detailItem} key={field}>
                            <dt>{label}</dt>
                            <dd>{record.values[field]}</dd>
                          </div>
                        ))}
                      </dl>
                      <CarePhoto record={record} scope="parent"/>
                      {record.receipt === "READ" ? (
                        <ParentHomeAction
                          data-parent-care-action="acknowledge"
                          disabled={busy}
                          icon="check"
                          onClick={() => void receipt(record.id, "acknowledge")}
                        >
                          确认知悉
                        </ParentHomeAction>
                      ) : (
                        <p className={styles.acknowledged}>
                          <TongxinIcon name="check" size={17} />
                          已确认知悉这条成长记录。
                        </p>
                      )}
                    </>
                  )}
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </section>
      <ParentNoticesPanel />
        {showHealth && <ParentHealthPanel />}
    </div>
    </>
  );
}
