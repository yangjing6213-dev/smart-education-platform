"use client";

import { MessageSquare } from "lucide-react";
import { useEffect, useState } from "react";
import * as React from "react";
import { teacherLeaveComponents } from "../../../../../packages/brand-assets/teacher-leaves";
import { WebsiteInbox } from "../../../../../packages/brand-assets/website-navigation";
import { InviteSessionClient } from "../../local-synthetic/invite-session";
import { InviteStaffTaskClient, type InviteStaffTaskSnapshot } from "../../local-synthetic/invite-staff-task-client";
import { ParentNoticesPanel } from "./parent/home/parent-notices-panel";

const { TeacherLeaveMessages } = teacherLeaveComponents(React);

type Role = "parent" | "staff" | "account";

function StaffMessages() {
  return <><TeacherLeaveMessages /><TaskMessages /></>;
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

function AccountMessages() {
  const [role, setRole] = useState<"parent" | "staff" | "none">();
  useEffect(() => {
    const session = new InviteSessionClient({ baseUrl: window.location.origin });
    let active = true;
    void session.restore().then(() => {
      if (!active) return;
      const services = session.snapshot.services;
      setRole(services.some(({ href }) => href === "/web/staff/workbench")
        ? "staff" : services.some(({ href }) => href === "/web/parent/home") ? "parent" : "none");
    });
    return () => { active = false; session.disconnect(); };
  }, []);
  if (!role) return <p role="status">正在读取账号消息…</p>;
  if (role === "none") return <p><a href="/web/login">请登录后查看站内信息。</a></p>;
  return role === "staff" ? <StaffMessages /> : <ParentNoticesPanel inInbox />;
}

export function SiteUserInbox({ role }: { readonly role: Role }) {
  const [open, setOpen] = useState(false);
  return (
    <WebsiteInbox id="website-inbox" open={open} onOpenChange={setOpen}
      icon={<MessageSquare size={19} aria-hidden="true" />}>
      {role === "parent" ? <ParentNoticesPanel inInbox /> :
        role === "staff" ? <StaffMessages /> : <AccountMessages />}
    </WebsiteInbox>
  );
}
