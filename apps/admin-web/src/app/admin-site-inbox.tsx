"use client";

import { MessageSquare } from "lucide-react";
import { useEffect, useState } from "react";
import { parseWebContactInbox, WEB_CONTACT_TOPICS, type WebContactMessage } from "../../../../packages/contracts/src/web-contact";
import { WebsiteInbox } from "../../../../packages/brand-assets/website-navigation";

const formatTime = new Intl.DateTimeFormat("zh-CN", {
  dateStyle: "short", timeStyle: "short", timeZone: "Asia/Shanghai",
});

function ContactMessages() {
  const [state, setState] = useState<"loading" | "denied" | "error" | "ready">("loading");
  const [messages, setMessages] = useState<readonly WebContactMessage[]>([]);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const cancel = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/admin/contact-inbox", {
          credentials: "same-origin",
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.any([cancel.signal, AbortSignal.timeout(8000)]),
        });
        if (cancel.signal.aborted) return;
        if (response.status === 401 || response.status === 403) {
          setState("denied");
          return;
        }
        if (!response.ok) throw new Error("Inbox unavailable");
        const payload = await response.json();
        const result = parseWebContactInbox(payload?.data);
        if (!result) throw new Error("Invalid inbox response");
        if (cancel.signal.aborted) return;
        setMessages(result);
        setState("ready");
      } catch {
        if (!cancel.signal.aborted) setState("error");
      }
    }
    void load();
    return () => cancel.abort();
  }, [reload]);

  return (
    <>
      {state === "loading" ? <p role="status">正在读取联系留言…</p> : null}
      {state === "denied" ? <p>请使用有当前校区管理权限的账号查看联系留言。</p> : null}
      {state === "error" ? <p role="alert">暂时无法读取联系留言。</p> : null}
      {state === "ready" && !messages.length ? <p>暂无联系留言。</p> : null}
      {state === "ready" && messages.length ? (
        <ul className="website-inbox-list" aria-label="访客联系留言">
          {messages.map((message) => (
            <li key={message.id}>
              <strong>{message.contact_name}</strong>
              <p><a href={`tel:${message.phone}`}>{message.phone}</a></p>
              <p>
                {message.topic ? WEB_CONTACT_TOPICS[message.topic] + " · " : ""}
                <time dateTime={message.received_at}>{formatTime.format(new Date(message.received_at))}</time>
              </p>
            </li>
          ))}
        </ul>
      ) : null}
      {state === "ready" || state === "error" ? (
        <button type="button" className="button button-secondary"
          onClick={() => { setMessages([]); setState("loading"); setReload(reload + 1); }}>
          刷新消息
        </button>
      ) : null}
    </>
  );
}

export function AdminSiteInbox() {
  const [open, setOpen] = useState(false);
  return (
    <WebsiteInbox id="website-inbox" open={open} onOpenChange={setOpen}
      icon={<MessageSquare size={19} aria-hidden="true" />}>
      <ContactMessages />
    </WebsiteInbox>
  );
}
