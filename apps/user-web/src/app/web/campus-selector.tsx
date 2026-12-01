"use client";
import { useEffect, useRef, useState } from "react";
import { parseCampusCatalog, type CampusCatalog } from "@student-care/contracts";

export async function switchWebsiteCampus(admin: boolean, id: string, signal?: AbortSignal): Promise<CampusCatalog> {
  const base = admin ? "/api/admin/" : "/api-local/";
  const response = await fetch(base + "identity/campus", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ campus_id: id }),
    cache: "no-store",
    credentials: "same-origin",
    signal: signal ?? null,
  });
  if (!response.ok) throw new Error(response.status === 401 ? "登录已失效，请重新登录后选择校区。" : response.status === 403 ? "当前账号无权切换到此校区。" : "校区选择暂时无法保存，请重试。");
  const saved: unknown = await response.json();
  if (typeof saved !== "object" || saved === null || !("data" in saved) || typeof saved.data !== "object" || saved.data === null || !("saved" in saved.data) || saved.data.saved !== true || !("selected_id" in saved.data) || saved.data.selected_id !== id) throw new Error("校区保存结果不正确，请重新读取后重试。");
  const readback = await fetch(base + "identity/campuses", { cache: "no-store", credentials: "same-origin", signal: signal ?? null });
  if (!readback.ok) throw new Error("校区已提交，但暂时无法读取结果，请重新读取后重试。");
  const result: unknown = await readback.json(), verified = parseCampusCatalog(typeof result === "object" && result !== null && "data" in result ? result.data : undefined);
  if (!verified || verified.selected_id !== id) throw new Error("所选校区尚未生效，请重新选择或联系管理员。");
  return verified;
}
export function CampusSelector({ admin = false }: { admin?: boolean }) {
  const [catalog, setCatalog] = useState<CampusCatalog>(),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const base = admin ? "/api/admin/" : "/api-local/";
  const alive=useRef(false),switchRequest=useRef<AbortController|null>(null);
  useEffect(() => {
    alive.current=true;
    const abort = new AbortController();
    void fetch(base + "identity/campuses", { cache: "no-store", signal: abort.signal })
      .then(async (r) => {
        if (r.status === 404) return;
        if (!r.ok) throw new Error();
        const v: unknown = await r.json();
        const data = parseCampusCatalog(
          typeof v === "object" && v !== null && "data" in v ? v.data : undefined,
        );
        if (!data) throw new Error();
        if(!abort.signal.aborted)setCatalog(data);
      })
      .catch(() => {
        if (!abort.signal.aborted) setMessage("校区暂时无法读取");
      });
    return () => {alive.current=false;abort.abort();switchRequest.current?.abort();};
  }, [base]);
  async function select(id: string) {
    if (!catalog || busy || id === catalog.selected_id) return;
    setBusy(true);
    setMessage("");
    const abort=new AbortController();switchRequest.current=abort;
    try {
      const verified = await switchWebsiteCampus(admin, id, abort.signal);
      if(!alive.current||abort.signal.aborted)return;
      setCatalog(verified);
      window.location.reload();
    } catch (error) {
      if(alive.current&&!abort.signal.aborted){setMessage(error instanceof Error ? error.message : "校区选择未能保存，请重新选择或刷新账号资料后重试。");setBusy(false);}
    }
  }
  if (!catalog)
    return message ? (
      <span className="campus-selector-message" role="status">
        {message}
      </span>
    ) : null;
  return (
    <div className="campus-selector" data-campus-selector>
      <label>
        当前校区{" "}
        <select
          aria-label="当前校区"
          value={catalog.selected_id}
          disabled={busy || catalog.campuses.length === 1}
          onChange={(e) => void select(e.currentTarget.value)}
        >
          {catalog.campuses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      {busy ? <span role="status">正在切换…</span> : null}
      {message ? <span role="alert">{message}</span> : null}
    </div>
  );
}
