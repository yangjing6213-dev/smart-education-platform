"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import * as React from "react";
import { teacherLeaveComponents } from "../../../../../packages/brand-assets/teacher-leaves";
import { projectIdentity } from "../../local-synthetic/invite-session";
import { InviteStaffTaskClient, type InviteStaffTaskSnapshot } from "../../local-synthetic/invite-staff-task-client";
import { ParentNoticesPanel } from "./parent/home/parent-notices-panel";
import { OperationMessages } from "./operation-messages";
import { TrailMessages } from "./growth-trail/trail-messages";

const { TeacherLeaveMessages } = teacherLeaveComponents(React);

function RoleMessages({ role }: { role: "staff" | "parent" }) {
  return (
    <>
      <TrailMessages key={role} role={role} />
      {role === "staff" ? <><OperationMessages role="staff" /><TeacherLeaveMessages /><TaskMessages /></> : <ParentNoticesPanel inInbox />}
    </>
  );
}

function TaskMessages() {
  const [snapshot, setSnapshot] = useState<InviteStaffTaskSnapshot>();
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const client = new InviteStaffTaskClient({ baseUrl: window.location.origin });
    let active = true;
    void client.restore().then(() => { if (active) setSnapshot(client.snapshot); });
    return () => { active = false; client.disconnect(); };
  }, [reload]);
  if (!snapshot) return <p role="status">正在读取工作通知…</p>;
  if (snapshot.status === "DENIED") return <p><a href="/web/login">请登录有权限的老师账号。</a></p>;
  if (snapshot.status !== "READY") {
    return (
      <div>
        <p role="alert">暂时无法读取工作通知。</p>
        <button className="button button-secondary" type="button" onClick={() => { setSnapshot(undefined); setReload(reload + 1); }}>
          重试
        </button>
      </div>
    );
  }
  const messages = snapshot.tasks.filter((task) => task.status === "ASSIGNED" || task.status === "RETURNED");
  return messages.length ? (
    <ul className="website-inbox-list" aria-label="工作通知">
      {messages.map((task) => (
        <li key={task.id}>
          <strong>{task.title}</strong>
          <p>{task.status === "RETURNED" ? "任务已退回" : "任务已分配"} · 截止 {task.dueDate}</p>
          <a href="/web/staff/workbench">进入工作台</a>
        </li>
      ))}
    </ul>
  ) : <p>暂无新的任务通知。</p>;
}

type MessageRole = "parent" | "staff" | "admin" | "guest" | "error";

function AccountMessages() {
  const [role, setRole] = useState<MessageRole>();
  useEffect(() => {
    // Read only. Restoring a login session here could clear an unrelated visitor cookie.
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 5000);
    let active = true;
    async function identify(): Promise<MessageRole> {
      try {
        const response = await fetch("/api-local/me", {
          credentials: "same-origin", cache: "no-store", redirect: "error", signal: controller.signal,
        });
        if (response.status === 401 || response.status === 403) return "guest";
        if (!response.ok) return "error";
        return projectIdentity((await response.json()).data).role ?? "guest";
      } catch {
        return "error";
      } finally {
        window.clearTimeout(timeout);
      }
    }
    void identify().then(value => { if (active) setRole(value); });
    return () => { active = false; controller.abort(); window.clearTimeout(timeout); };
  }, []);
  if (!role) return <p role="status">正在读取账号消息…</p>;
  if (role === "guest") return <p><a href="/web/login">请登录后查看站内消息。</a></p>;
  if (role === "error") return <p role="alert">暂时无法读取站内消息，请稍后重新打开。</p>;
  if (role === "admin") return <p><a href="/admin/workbench">进入机构管理工作台查看站内消息</a></p>;
  return <RoleMessages role={role} />;
}

export function UserInboxMessages() {
  const pathname = usePathname();
  if (!pathname) return <p role="status">正在打开站内消息…</p>;
  if (pathname.startsWith("/web/staff/")) return <RoleMessages role="staff" />;
  if (pathname.startsWith("/web/parent/")) return <RoleMessages role="parent" />;
  return <AccountMessages />;
}
