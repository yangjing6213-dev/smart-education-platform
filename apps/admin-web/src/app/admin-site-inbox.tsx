"use client";
import { OperationMessages } from "../../../user-web/src/app/web/operation-messages";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { CONTACT_STATES, type WebContactUpdate, parseWebContactInbox, WEB_CONTACT_TOPICS, type WebContactMessage } from "../../../../packages/contracts/src/web-contact";
import * as React from "react";
import { teacherLeaveComponents } from "../../../../packages/brand-assets/teacher-leaves";

const { TeacherLeaveMessages } = teacherLeaveComponents(React);

const formatTime = new Intl.DateTimeFormat("zh-CN", {
  dateStyle: "short", timeStyle: "short", timeZone: "Asia/Shanghai",
});

function ContactMessages() {
  const [state, setState] = useState<"loading" | "denied" | "error" | "ready">("loading");
  const [messages, setMessages] = useState<readonly WebContactMessage[]>([]);
  const [reload, setReload] = useState(0);
  const [cursors,setCursors]=useState<string[]>([]);
  const [feedback,setFeedback]=useState("");
  const [busy,setBusy]=useState(false);
  const cursor=cursors[cursors.length-1];
  async function change(item:WebContactMessage,action:WebContactUpdate["action"]){
    if(!item.key || !item.version || busy) return;
    if((action==="CLOSED" || action==="BOOKED") && !window.confirm(action==="BOOKED"?"已和家长确认预约？":"确认结束这条咨询？"))return;
    setBusy(true);
    try{
      const res=await fetch("/api/admin/contact-inbox",{method:"POST",headers:{"content-type":"application/json"},
        body:JSON.stringify({key:item.key,action,version:item.version}),redirect:"error",signal:AbortSignal.timeout(8000)});
      setFeedback(res.ok?"已更新跟进记录。":res.status===409?"记录已变化，请核对最新状态。":"更新结果待核实，请查看最新记录。");
    }catch{setFeedback("连接中断，请先核对最新记录。")}
    finally{setBusy(false);setState("loading");setReload(n=>n+1)}
  }
  useEffect(() => {
    const cancel = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/admin/contact-inbox"+(cursor?"?before="+cursor:""), {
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
  }, [reload,cursor]);

  return (
    <>
      {feedback && <p role="status">{feedback}</p>}
      {state === "loading" ? <p role="status">正在读取联系留言…</p> : null}
      {state === "denied" ? <p>请使用有当前校区管理权限的账号查看联系留言。</p> : null}
      {state === "error" ? <p role="alert">暂时无法读取联系留言。</p> : null}
      {state === "ready" && !messages.length ? <p>暂无联系留言。</p> : null}
      {state === "ready" && messages.length ? (
        <ul className="website-inbox-list" aria-label="访客联系留言">
          {messages.map((message) => (
            <li key={message.key ?? message.id}>
              <strong>{message.contact_name}</strong>
              <p><a href={`tel:${message.phone}`}>{message.phone}</a></p>
              <p>
                {message.topic ? WEB_CONTACT_TOPICS[message.topic] + " · " : ""}
                <time dateTime={message.received_at}>{formatTime.format(new Date(message.received_at))}</time>
              </p>
              {message.status && <>
                <p>{message.campus_name}收件 · 意向校区 {message.campus_preference ?? "还不确定"}</p>
                <p>{CONTACT_STATES[message.status]} · {message.owner==="SELF"?"由我跟进":message.owner==="FREE"?"待认领":"同事跟进中"}</p>
                {message.owner==="FREE" && <button className="button" disabled={busy} onClick={()=>void change(message,"CLAIM")}>认领</button>}
                {message.owner==="SELF" && message.status!=="CLOSED" && <>
                  {message.status==="PENDING" && <button className="button" disabled={busy} onClick={()=>void change(message,"CONTACTED")}>标记已联系</button>}
                  {message.status==="CONTACTED" && <button className="button" disabled={busy} onClick={()=>void change(message,"BOOKED")}>确认已预约</button>}
                  <button className="button button-secondary" disabled={busy} onClick={()=>void change(message,"CLOSED")}>结束跟进</button>
                </>}
              </>}
            </li>
          ))}
        </ul>
      ) : null}
      {state==="ready" && cursors.length>0 && <button className="button button-secondary" disabled={busy} onClick={()=>{setState("loading");setCursors(c=>c.slice(0,-1))}}>上一页</button>}
      {state==="ready" && messages.length===50 && messages[49]?.key && <button className="button button-secondary" disabled={busy} onClick={()=>{setState("loading");setCursors(c=>[...c,messages[49]!.key!])}}>下一页</button>}
      {state === "ready" || state === "error" ? (
        <button type="button" className="button button-secondary"
          disabled={busy} onClick={() => { setMessages([]); setState("loading"); setReload(reload + 1); }}>
          刷新消息
        </button>
      ) : null}
    </>
  );
}

export function AdminInboxMessages() {
  const pathname = usePathname();
  if (!pathname) return <p role="status">正在打开站内消息…</p>;
  if (pathname === "/admin/login") return <p>请先在本页登录机构管理员账号，再查看站内消息。</p>;
  if (pathname === "/admin/owner" || pathname.startsWith("/admin/owner/")) {
    return <p>机构消息请前往<a href="/admin/login">机构管理端</a>查看。</p>;
  }
  return (
    <>
      <OperationMessages role="admin" />
      <TeacherLeaveMessages manager />
      <ContactMessages />
    </>
  );
}
