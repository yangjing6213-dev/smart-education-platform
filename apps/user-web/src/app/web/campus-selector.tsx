"use client";
import { useEffect, useState } from "react";
import { parseCampusCatalog, type CampusCatalog } from "@student-care/contracts";
export function CampusSelector({ admin = false }: { admin?: boolean }) {
  const [catalog, setCatalog] = useState<CampusCatalog>(),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const base = admin ? "/api/admin/" : "/api-local/";
  useEffect(() => {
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
        setCatalog(data);
      })
      .catch(() => {
        if (!abort.signal.aborted) setMessage("校区暂时无法读取");
      });
    return () => abort.abort();
  }, [base]);
  async function select(id: string) {
    if (!catalog || busy || id === catalog.selected_id) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(base + "identity/campus", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ campus_id: id }),
      });
      if (!response.ok) throw new Error();
      window.location.reload();
    } catch {
      setMessage("校区切换失败，请重试");
      setBusy(false);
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
