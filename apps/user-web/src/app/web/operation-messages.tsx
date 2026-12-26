"use client";

import { useEffect, useRef, useState } from "react";

type Message = { id: string; kind: string; title: string; at: string };
type Feed = { messages: Message[]; more: boolean };
const timeFormat = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", dateStyle: "short", timeStyle: "short" });

export function OperationMessages({ role }: { role: "parent" | "staff" | "admin" }) {
  const [pages, setPages] = useState([0]);
  const [feed, setFeed] = useState<Feed>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const scope = useRef<unknown>(undefined);
  const offset = pages[pages.length - 1]!;
  useEffect(() => {
    let current: AbortController | undefined;
    let leftDuringRead = false;
    let checkAgain = false;
    const base = role === "admin" ? "/api/admin" : "/api-local";
    async function read() {
      if (current) {
        if (leftDuringRead) checkAgain = true;
        return;
      }
      leftDuringRead = false;
      const controller = new AbortController();
      current = controller;
      try {
        const res = await fetch(base + "/growth-trail/feed", { method: "POST", credentials: "same-origin",
          cache: "no-store", redirect: "error", headers: { "content-type": "application/json" },
          body: JSON.stringify({ inbox: "operations", offset }),
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]) });
        if (!res.ok) throw new Error(res.status === 401 ? "请登录后查看消息。" : "业务消息暂时无法读取。");
        const result = (await res.json()).data;
        if (result?.role !== role || !Array.isArray(result.messages) || typeof result.more !== "boolean" ||
          !result.messages.every((m: Message) => m && typeof m.id === "string" && typeof m.title === "string" && Number.isFinite(Date.parse(m.at))))
          throw new Error("业务消息无法核对，请重新读取。");
        if (controller.signal.aborted || checkAgain) return;
        const identity = JSON.stringify([role, result.scope]);
        if (scope.current !== identity && offset > 0) {
          scope.current = identity;
          setError(""); setFeed(undefined); setPages([0]);
          return;
        }
        scope.current = identity;
        setError(""); setFeed(result);
      } catch (reason) {
        if (!controller.signal.aborted && !checkAgain) { setFeed(undefined); setError(reason instanceof Error ? reason.message : "消息读取失败。"); }
      } finally {
        current = undefined;
        if (checkAgain && !controller.signal.aborted) {
          checkAgain = false;
          void read();
        }
      }
    }
    const refresh = () => { if (!document.hidden) void read(); };
    const markAway = () => { if (current) leftDuringRead = true; };
    void read();
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    window.addEventListener("blur", markAway);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("blur", markAway);
      current?.abort();
    };
  }, [role, offset, retry]);
  function change(next: number[]) { setError(""); setFeed(undefined); setPages(next); }
  return <section aria-label="业务消息">
    <h3>业务消息</h3>
    {error ? <p role="alert">{error}</p> : !feed ? <p role="status">正在读取消息…</p> :
      feed.messages.length ? <ul className="website-inbox-list">{feed.messages.map(m =>
        <li key={m.id}><strong>{m.title}</strong> <time dateTime={m.at}>{timeFormat.format(new Date(m.at))}</time></li>)}</ul> : <p>暂无业务消息。</p>}
    <div className="workspace-actions">
      {pages.length > 1 && <button type="button" onClick={() => change(pages.slice(0,-1))}>上一页</button>}
      {feed?.more && feed.messages.length > 0 && <button type="button" onClick={() => change([...pages, offset + feed.messages.length])}>下一页</button>}
      <button type="button" onClick={() => { change([0]); setRetry(n => n + 1); }}>刷新消息</button>
    </div>
  </section>;
}
