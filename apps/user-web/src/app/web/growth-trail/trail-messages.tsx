"use client";

import { useEffect, useState, type MouseEvent } from "react";
import { trailDayLabel } from "../../../../../../packages/contracts/src/growth-trail";
import { trailError } from "../../../../../../packages/contracts/src/growth-trail-client";
import {
  isTrailInbox,
  trailNotificationLabel,
  type TrailInbox,
} from "../../../../../../packages/contracts/src/growth-trail-inbox";
import { request } from "./trail-dom";

const pageSize = 10;
const changed = "登录账号或校区已变化，请刷新页面后再查看。";

export function TrailMessages({ role }: { role: TrailInbox["role"] }) {
  const [cursor, setCursor] = useState<{ offset: number; scope?: string }>({ offset: 0 });
  const [page, setPage] = useState<TrailInbox>();
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    function visibility() {
      active = false;
      setPage(undefined);
      setError("");
      if (document.visibilityState === "visible") setCursor({ offset: 0 });
    }
    document.addEventListener("visibilitychange", visibility);
    function refresh() {
      if (!active || document.visibilityState !== "visible") return;
      void request("feed", { inbox: true, ...cursor }).then(
        (result) => {
          if (!active) return;
          if (!isTrailInbox(result) || result.role !== role || (cursor.scope && result.scope !== cursor.scope)) {
            setPage(undefined);
            setError(changed);
            return;
          }
          setError("");
          setPage(result);
        },
        (reason) => {
          if (!active) return;
          setPage(undefined);
          setError(trailError(reason));
        },
      );
    }
    refresh();
    const timer = window.setInterval(refresh, 60000);
    return () => {
      window.clearInterval(timer);
      active = false;
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [cursor, role]);

  function load(offset: number) {
    setPage(undefined);
    setError("");
    setCursor(page ? { offset, scope: page.scope } : { offset });
  }

  function open(event: MouseEvent<HTMLAnchorElement>) {
    const link = event.currentTarget;
    if (link.pathname !== location.pathname || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)
      return;
    // A hash-only link would leave the open dialog and the old note on screen.
    event.preventDefault();
    const intent = new CustomEvent("trail-inbox-open", {
      detail: { scope: page?.scope, id: link.hash.slice(1) },
      cancelable: true,
      bubbles: true,
    });
    if (link.dispatchEvent(intent)) {
      setPage(undefined);
      setError("当前笔记页面暂不可用，请重新打开今日成长轨迹。");
    }
  }

  return (
    <section aria-labelledby="trail-inbox-heading" aria-busy={!page && !error}>
      <h3 id="trail-inbox-heading">今日成长轨迹</h3>
      {error ? (
        <>
          <p role="alert">{error}</p>
          <button type="button" className="button button-secondary" onClick={() => load(0)}>
            重新读取成长轨迹通知
          </button>
        </>
      ) : !page ? (
        <p role="status">正在读取成长轨迹通知…</p>
      ) : (
        <>
          {!page.notifications.length && <p>暂无成长轨迹通知。</p>}
          <ul className="website-inbox-list">
            {page.notifications.map((item) => (
              <li key={item.id + item.kind} data-trail-notification={item.kind}>
                <strong>{item.className}</strong> · {trailDayLabel(item.day)}
                <p>{trailNotificationLabel(item, role)}</p>
                <p>
                  <time dateTime={item.at}>
                    {new Date(Date.parse(item.at) + 8 * 3600000).toISOString().slice(0, 16).replace("T", " ")}
                  </time>{" · "}
                  <a href={"/web/" + role + "/growth-trail#" + item.id} onClick={open}>
                    查看笔记
                  </a>
                </p>
              </li>
            ))}
          </ul>
          {cursor.offset > 0 && (
            <button type="button" className="button button-secondary" onClick={() => load(cursor.offset - pageSize)}>
              上一页通知
            </button>
          )}
          {page.more && (
            <button type="button" className="button button-secondary" onClick={() => load(cursor.offset + pageSize)}>
              下一页通知
            </button>
          )}
        </>
      )}
    </section>
  );
}
