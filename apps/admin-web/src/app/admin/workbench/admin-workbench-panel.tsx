"use client";

import { ArrowRight, ChevronDown, ChevronRight, CircleCheck, ClipboardCheck, Files, NotebookPen, RefreshCw, TriangleAlert, UsersRound } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { switchWebsiteCampus } from "../../../../../user-web/src/app/web/campus-selector";
import { parseTransferListing } from "../student-transfers/student-transfers-client";
import { directoryObject, directoryUuid } from "../../../../../../packages/contracts/src/campus-directory";
import styles from "./workbench.module.css";

const quickLinks = [
  { href: "/admin/binding-review", title: "家长关系审核", icon: ClipboardCheck },
  { href: "/admin/care-record-review", title: "成长记录审核与发布", icon: NotebookPen },
  { href: "/admin/home-content", title: "首页展示", icon: Files },
  { href: "/admin/public-teachers", title: "教师团队", icon: UsersRound },
];

const queues = [
  {
    href: "/admin/binding-review",
    title: "家长关系审核",
    endpoint: "staff/guardian-binding/applications",
    count: (data: unknown) => Array.isArray(data) && data.every((row) => directoryObject(row) && typeof row.id === "string") ? data.length : undefined,
  },
  {
    href: "/admin/leave-review",
    title: "请假审核",
    endpoint: "staff/leave-requests",
    count: (data: unknown) => Array.isArray(data) && data.every((row) => directoryObject(row) && typeof row.id === "string") ? data.length : undefined,
  },
  {
    href: "/admin/student-transfers",
    title: "学生转班审核",
    endpoint: "student-transfers",
    count: (data: unknown) => parseTransferListing(data)?.requests.filter((row) => row.canReview).length,
  },
];

type QueueState = number | "UNAVAILABLE" | "FORBIDDEN";

export function AdminWorkbenchPanel() {
  const [counts, setCounts] = useState<Record<string, QueueState | undefined>>({});
  const requests = useRef(new Map<string, AbortController>());

  const load = useCallback(async (queue: typeof queues[number]) => {
    const { endpoint } = queue;
    requests.current.get(endpoint)?.abort();
    const controller = new AbortController();
    requests.current.set(endpoint, controller);
    let outcome: QueueState = "UNAVAILABLE";
    try {
      const response = await fetch("/api/admin/" + endpoint, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (response.status === 403) outcome = "FORBIDDEN";
      if (response.ok) {
        const body: unknown = await response.json();
        if (directoryObject(body)) outcome = queue.count(body.data) ?? "UNAVAILABLE";
      }
    } catch {
      if (controller.signal.aborted) return;
    }
    if (!controller.signal.aborted) {
      requests.current.delete(endpoint);
      setCounts((current) => ({ ...current, [endpoint]: outcome }));
    }
  }, []);

  useEffect(() => {
    const active = requests.current;
    queues.forEach(load);
    return () => active.forEach((request) => request.abort());
  }, [load]);

  const visible = queues
    .map((queue) => ({ queue, count: counts[queue.endpoint] }))
    .filter((queue) => queue.count !== "FORBIDDEN");
  const empty = visible.filter((queue) => queue.count === 0);
  const amount = (value: QueueState | undefined) => typeof value === "number" ? value : 0;
  const rows = visible.filter((queue) => queue.count !== 0).sort((a, b) => amount(b.count) - amount(a.count));
  const total = rows.reduce((sum, row) => sum + amount(row.count), 0);
  const partial = rows.some((row) => typeof row.count !== "number");
  const shortcuts = quickLinks.filter((link) => !queues.some(
    (queue) => queue.href === link.href && counts[queue.endpoint] === "FORBIDDEN"
  ));

  return (
    <>
      <header data-page-hero>
        <h1>管理员工作台</h1>
        <p>查看当前授权范围内的待办，进入常用管理页面。</p>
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
              {rows.map(({ queue, count }) => (
                <li key={queue.endpoint} className={styles.row}>
                  <span className={styles.name}>{queue.title}</span>
                  {typeof count === "number" ? (
                    <>
                      <span className={styles.amount}><strong>{count}</strong> 项待处理</span>
                      <Link href={queue.href} prefetch={false} className={`${styles.action} ${styles.process}`} aria-label={`去处理，${queue.title}`}>
                        去处理<ArrowRight aria-hidden="true" />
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
                <CircleCheck aria-hidden="true" />{rows.length ? `${empty.length} 类暂无待办` : "当前暂无待办"}
                <ChevronDown aria-hidden="true" />
              </summary>
              <ul aria-label="暂无待办的审核入口">
                {empty.map(({ queue: { href, title } }) => (
                  <li key={href}><Link href={href} prefetch={false}>{title}<ChevronRight aria-hidden="true" /></Link></li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </section>
      <section className={`${styles.block} ${styles.work}`} aria-labelledby="manager-quick-links">
        <h2 id="manager-quick-links">常用工作</h2>
        <ul className={styles.links}>
          {shortcuts.map(({ href, title, icon: Icon }) => (
            <li key={href}>
              <Link className={styles.shortcut} href={href} aria-label={title} prefetch={false}>
                <span className={styles.linkIcon}><Icon aria-hidden="true" /></span>
                <span>{title === "成长记录审核与发布"
                  ? <><span className={styles.phrase}>成长记录</span><wbr /><span className={styles.phrase}>审核与发布</span></>
                  : title}</span>
                <ChevronRight aria-hidden="true" />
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
