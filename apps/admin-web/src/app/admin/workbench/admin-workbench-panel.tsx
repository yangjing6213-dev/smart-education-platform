"use client";

import { CircleCheck, RefreshCw, Triangle, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { switchWebsiteCampus } from "../../../../../user-web/src/app/web/campus-selector";
import type { QueueSummary } from "./queue-summary";
import { directoryObject, directoryUuid } from "../../../../../../packages/contracts/src/campus-directory";
import styles from "./workbench.module.css";

const icons = {
  "family": "M8 3a4 4 0 1 1 0 8 4 4 0 1 1 0-8M1 19a7 7 0 0 1 14 0v2H1zm16-8a3 3 0 1 0 0-6 3 3 0 1 0 0 6m0 2a6 6 0 0 1 6 6v2h-6a11 11 0 0 0-2.5-7.3A6 6 0 0 1 17 13",
  "book": "M2 4q6-1 9 2v15q-3-3-9-2zm20 0q-6-1-9 2v15q3-3 9-2z",
  "calendar": "M4 4h2V2h2v2h8V2h2v2h2q2 0 2 2v14q0 2-2 2H4q-2 0-2-2V6q0-2 2-2M5 7v2h14V7zm1 8 4.5 4.5L18 12l-1.5-1.5-6 6-3-3z",
  "record": "M4 2h10l6 6v14H4zm9 2v5h5zM7 12v2h10v-2zm0 4v2h7v-2z",
  "box": "M2 7l10-5 10 5-10 5zm0 2 9 5v8l-9-5zm20 0-9 5v8l9-5z",
  "message": "M4 3h16q2 0 2 2v12q0 2-2 2H9l-5 4v-4q-2 0-2-2V5q0-2 2-2zm2 5v2h12V8zm0 4v2h7v-2z",
  "health": "M12 2l9 3v6q0 7-9 12-9-5-9-12V5zm-1.5 5v3H7v3h3.5v3h3v-3H17v-3h-3.5V7z",
  "house": "M1 10l11-9 11 9-2 2v9h-6v-7H9v7H3v-9z"
} as const;

function WorkIcon({ name }: { name: keyof typeof icons }) {
  return <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d={icons[name]} /></svg>;
}

const quickLinks = [
  { href: "/admin/binding-review", title: "家长关系审核", icon: "family" },
  { href: "/admin/care-record-review", title: "成长记录审核与发布", icon: "book" },
  { href: "/admin/home-content", title: "首页展示", icon: "house" },
  { href: "/admin/public-teachers", title: "教师团队", icon: "family" },
] as const;

const queues = [
  { href: "/admin/pickup-review", title: "接送异常处理", icon: "house", endpoint: "pickup-exceptions", urgent: true },
  { href: "/admin/health-incident-review", title: "健康异常审核", icon: "health", endpoint: "staff/health-incidents", urgent: true },
  { href: "/admin/binding-review", title: "家长关系审核", icon: "family", endpoint: "staff/guardian-binding/applications" },
  { href: "/admin/leave-review", title: "请假审核", icon: "calendar", endpoint: "staff/leave-requests" },
  { href: "/admin/student-transfers", title: "学生转班审核", icon: "family", endpoint: "student-transfers" },
  { href: "/admin/staff-daily-review", title: "老师工作日报", icon: "record", endpoint: "daily-reports" },
  { href: "/admin/care-record-review", title: "成长记录审核与发布", icon: "book", endpoint: "staff/care-records" },
  { href: "/admin/notice-review", title: "通知审核与发布", icon: "message", endpoint: "staff/notices/review" },
  { href: "/admin/supply-request-review", title: "物资申请审核", icon: "box", endpoint: "supply-requests" },
  { href: "/admin/parent-reviews", title: "家长评价审核", icon: "message", endpoint: "community" },
] satisfies Array<{ href: string; title: string; icon: keyof typeof icons; endpoint: string; urgent?: boolean }>;

type QueueState = QueueSummary | "UNAVAILABLE" | "FORBIDDEN";
type QueueAccess = { date: string; healthReview: boolean; healthPublish: boolean; noticeReview: boolean; noticePublish: boolean };

function validSummary(data: unknown): data is QueueSummary {
  return directoryObject(data) && Number.isSafeInteger(data.waiting) && Number(data.waiting) >= 0
    && Number.isSafeInteger(data.publish) && Number(data.publish) >= 0
    && (data.oldest === null || Number.isSafeInteger(data.oldest));
}

export function AdminWorkbenchPanel({ date, healthReview, healthPublish, noticeReview, noticePublish }: QueueAccess) {
  const [counts, setCounts] = useState<Record<string, QueueState | undefined>>({});
  const requests = useRef(new Map<string, AbortController>());

  const load = useCallback(async (queue: typeof queues[number]) => {
    const { endpoint } = queue;
    if ((endpoint === "staff/health-incidents" && !healthReview) || (endpoint === "staff/notices/review" && !noticeReview)) return;
    requests.current.get(endpoint)?.abort();
    const controller = new AbortController();
    requests.current.set(endpoint, controller);
    let outcome: QueueState = "UNAVAILABLE";
    try {
      const response = await fetch("/api/admin/" + endpoint, {
        cache: "no-store",
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
        headers: { "x-workbench-summary": "counts" },
      });
      if (response.status === 403) outcome = "FORBIDDEN";
      if (response.ok) {
        const body: unknown = await response.json();
        if (directoryObject(body) && validSummary(body.data)) {
          const include = endpoint === "staff/health-incidents" ? healthPublish
            : endpoint === "staff/notices/review" ? noticePublish : true;
          outcome = { ...body.data, publish: include ? body.data.publish : 0 };
        }
      }
    } catch {
      if (controller.signal.aborted) return;
    }
    if (!controller.signal.aborted) {
      requests.current.delete(endpoint);
      setCounts((current) => ({ ...current, [endpoint]: outcome }));
    }
  }, [healthReview, healthPublish, noticeReview, noticePublish]);

  useEffect(() => {
    const active = requests.current;
    setCounts({});
    queues.forEach(load);
    return () => active.forEach((request) => request.abort());
  }, [load]);

  const visible = queues
    .filter(({endpoint}) => endpoint !== "staff/health-incidents" || healthReview)
    .filter(({endpoint}) => endpoint !== "staff/notices/review" || noticeReview)
    .map(queue => {
      const result = counts[queue.endpoint];
      return { queue, count: typeof result === "object" ? result.waiting + result.publish : result,
        publish: typeof result === "object" ? result.publish : 0,
        oldest: typeof result === "object" ? result.oldest ?? Infinity : Infinity };
    }).filter(row => row.count !== "FORBIDDEN");
  const empty = visible.filter(row => row.count === 0);
  const amount = (count: number | string | undefined) => typeof count === "number" ? count : 0;
  const rows = visible.filter(row => row.count !== 0).sort((a, b) =>
    Number(Boolean(b.queue.urgent)) - Number(Boolean(a.queue.urgent))
      || a.oldest - b.oldest || amount(b.count) - amount(a.count));
  const total = rows.reduce((sum, row) => sum + amount(row.count), 0);
  const partial = rows.some(row => typeof row.count !== "number");
  const first = rows.find(row => typeof row.count === "number")?.queue;
  const unavailable = rows.some(row => row.count === "UNAVAILABLE");
  const shortcuts = quickLinks.filter((link) => !queues.some(
    (queue) => queue.href === link.href && counts[queue.endpoint] === "FORBIDDEN"
  ));

  return (
    <>
      <header className={`${styles.block} ${styles.hero}`} data-page-hero>
        <div>
          <div className={styles.context}><h1>管理员工作台</h1><span>{date}</span></div>
          <p className={styles.lead} aria-live="polite">
            {total > 0 ? <>{partial ? "已读取" : "有"} <strong>{total}</strong> 项待处理</>
              : unavailable ? "部分待办读取失败" : partial ? "正在读取待办…" : visible.length ? "暂无待办" : "今日校务"}
          </p>
          <div className={styles.actions}>
            {first && <Link className={styles.start} prefetch={false} href={first.href}>
              开始处理<Triangle className="tongxin-direction" fill="currentColor" aria-hidden="true" />
            </Link>}
            <Link prefetch={false} href="/admin/classes">班级清单<Triangle className="tongxin-direction" fill="currentColor" aria-hidden="true" /></Link>
          </div>
        </div>
      </header>
      <section className={`${styles.block} ${styles.inbox} ${rows.length ? "" : styles.compact}`} aria-labelledby="manager-queue">
        <header className={styles.header}>
          <h2 id="manager-queue">审核待办</h2>
          {total > 0 && <span className={styles.total}>{partial ? "已读取 " : "共 "}<b>{total}</b> 项待处理</span>}
          <button type="button" className={`${styles.action} ${styles.refresh}`} aria-label="刷新待办"
            onClick={() => { setCounts({}); queues.forEach(load); }}>
            <RefreshCw aria-hidden="true" />刷新
          </button>
        </header>
        <div className={styles.statuses} aria-live="polite">
          {!visible.length && <p className={styles.permission}>当前账号没有这些审核入口的权限。</p>}
          {rows.length > 0 && (
            <ul className={styles.rows}>
              {rows.map(({ queue, count, publish }) => (
                <li key={queue.endpoint} className={styles.row}>
                  <span className={styles.name}><WorkIcon name={queue.icon} />{queue.title}</span>
                  {typeof count === "number" ? (
                    <>
                      <span className={styles.amount}><strong>{count}</strong> 项待处理{publish > 0 && <small> · 含 {publish} 项待发布</small>}</span>
                      <Link href={queue.href} prefetch={false} className={`${styles.action} ${styles.process}`} aria-label={`去处理，${queue.title}`}>
                        <Triangle className="tongxin-direction" fill="currentColor" aria-hidden="true" />
                      </Link>
                    </>
                  ) : count === "UNAVAILABLE" ? (
                    <>
                      <span className={styles.warning}><TriangleAlert aria-hidden="true" />读取失败</span>
                      <button type="button" className={styles.action} aria-label={`重试，${queue.title}`}
                        onClick={() => {
                          setCounts((current) => ({ ...current, [queue.endpoint]: undefined }));
                          void load(queue);
                        }}>重试</button>
                    </>
                  ) : <span className={styles.reading}>读取中…</span>}
                </li>
              ))}
            </ul>
          )}
          {empty.length > 0 && (
            <details className={styles.completed}>
              <summary>
                <CircleCheck aria-hidden="true" />{rows.length ? `${empty.length} 类暂无待办` : "查看全部审核入口"}
                <Triangle className="tongxin-direction" data-direction="down" fill="currentColor" aria-hidden="true" />
              </summary>
              <ul aria-label="暂无待办的审核入口">
                {empty.map(({ queue: { href, title } }) => (
                  <li key={href}><Link href={href} prefetch={false}>{title}<Triangle className="tongxin-direction" fill="currentColor" aria-hidden="true" /></Link></li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </section>
      <section className={`${styles.block} ${styles.work}`} aria-labelledby="manager-quick-links">
        <h2 id="manager-quick-links">常用工作</h2>
        <ul className={styles.links}>
          {shortcuts.map(({ href, title, icon }) => (
            <li key={href}>
              <Link className={styles.shortcut} href={href} aria-label={title} prefetch={false}>
                <span className={styles.linkIcon}><WorkIcon name={icon} /></span>
                <span>{title === "成长记录审核与发布"
                  ? <><span className={styles.phrase}>成长记录</span><wbr /><span className={styles.phrase}>审核与发布</span></>
                  : title}</span>
                <Triangle className="tongxin-direction" fill="currentColor" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <CampusCreation />
    </>
  );
}

function CampusCreation() {
  const endpoint = "/api/admin/directory/campuses";
  const [campusId, setCampusId] = useState<string>();
  const [name, setName] = useState("");
  const [created, setCreated] = useState<string>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(endpoint, { cache: "no-store", signal: controller.signal });
        if (!response.ok) return;
        const payload: unknown = await response.json();
        if (!controller.signal.aborted && directoryObject(payload) && directoryObject(payload.data) && directoryUuid(payload.data.campus_id))
          setCampusId(payload.data.campus_id);
      } catch {
        if (!controller.signal.aborted) setMessage("暂时无法读取校区创建权限。");
      }
    })();
    return () => controller.abort();
  }, []);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!campusId || !name.trim() || busy) return;
    setBusy(true);
    setCreated(undefined);
    try {
      const response = await fetch(endpoint, {
        method: "POST", cache: "no-store", headers: { "content-type": "application/json" },
        body: JSON.stringify({ campus_id: campusId, name: name.trim() }),
      });
      if (!response.ok) throw new Error(response.status === 409
        ? "请核对是否已有同名校区，或刷新后重试。"
        : "暂时无法创建校区，请核对当前账号权限。");
      const payload: unknown = await response.json();
      if (!directoryObject(payload) || !directoryObject(payload.data) || payload.data.saved !== true ||
        !directoryUuid(payload.data.campus_id) || typeof payload.data.name !== "string") throw new Error("校区创建结果暂时无法核对，请先刷新。");
      setCreated(payload.data.campus_id);
      setMessage("已创建 " + payload.data.name + "。");
      setName("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "暂时无法创建校区。");
    } finally {
      setBusy(false);
    }
  }

  async function openCampus(id: string) {
    setBusy(true);
    try {
      await switchWebsiteCampus(true, id);
      window.location.reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "暂时无法切换校区。");
      setBusy(false);
    }
  }

  if (!campusId) return message ? <p role="status">{message}</p> : null;
  return (
    <section className="workspace-card class-directory" aria-labelledby="campus-create-heading">
      <h2 id="campus-create-heading">创建校区</h2>
      <div className="class-create">
        <form onSubmit={event => void create(event)}>
          <label>校区名称
            <input value={name} onChange={event => setName(event.target.value)} maxLength={80} required disabled={busy} />
          </label>
          <div><button type="submit" disabled={busy || !name.trim()}>创建校区</button></div>
        </form>
      </div>
      {message && <p role="status">{message}</p>}
      {created && <button type="button" disabled={busy} onClick={() => void openCampus(created)}>进入新校区</button>}
    </section>
  );
}
