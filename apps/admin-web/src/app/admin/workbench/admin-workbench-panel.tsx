"use client";

import { ClipboardCheck, Files, NotebookPen, UsersRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { switchWebsiteCampus } from "../../../../../user-web/src/app/web/campus-selector";
import { parseTransferListing } from "../student-transfers/student-transfers-client";
import { directoryObject, directoryUuid } from "../../../../../../packages/contracts/src/campus-directory";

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
  const [counts, setCounts] = useState<Record<string, QueueState>>({});
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    for (const queue of queues) {
      void (async () => {
        let outcome: QueueState = "UNAVAILABLE";
        try {
          const response = await fetch("/api/admin/" + queue.endpoint, {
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
        if (!controller.signal.aborted) setCounts((current) => ({ ...current, [queue.endpoint]: outcome }));
      })();
    }
    return () => controller.abort();
  }, [revision]);

  return (
    <>
      <header data-page-hero>
        <h1>管理员工作台</h1>
        <p>查看当前授权范围内的待办，进入常用管理页面。</p>
      </header>
      <section className="workspace-card" aria-labelledby="manager-queue">
        <div className="workspace-card-heading">
          <h2 id="manager-queue">审核待办</h2>
          <button type="button" onClick={() => { setCounts({}); setRevision((value) => value + 1); }}>刷新待办</button>
        </div>
        <ul className="manager-queue-list" aria-live="polite">
          {queues.filter((queue) => counts[queue.endpoint] !== "FORBIDDEN").map((queue) => {
            const count = counts[queue.endpoint];
            return (
              <li key={queue.endpoint}>
                <Link href={queue.href} prefetch={false}>{queue.title}</Link>
                <span>{count === undefined ? "读取中" : count === "UNAVAILABLE" ? "暂时无法读取" : count === 0 ? "暂无待办" : count + " 项待处理"}</span>
              </li>
            );
          })}
          {queues.every((queue) => counts[queue.endpoint] === "FORBIDDEN") && <li>当前账号没有这些审核入口的权限。</li>}
        </ul>
      </section>
      <CampusCreation />
      <section className="institution-overview-work" aria-labelledby="manager-quick-links">
        <div className="institution-overview-section-heading"><h2 id="manager-quick-links">常用工作</h2></div>
        <ul className="institution-overview-links">
          {quickLinks.map(({ href, title, icon: Icon }) => (
            <li key={href}>
              <Link className="institution-overview-link" href={href} prefetch={false}>
                <Icon aria-hidden="true" className="institution-overview-icon" size={22} />
                <strong>{title}</strong>
              </Link>
            </li>
          ))}
        </ul>
      </section>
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
