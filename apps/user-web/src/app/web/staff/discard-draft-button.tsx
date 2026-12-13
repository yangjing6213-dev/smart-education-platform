"use client";

import { useRef, useState } from "react";

type WorkbenchDraft = "daily-reports" | "monthly-feedback" | "child-monthly-reports";

export function DiscardDraftButton({ kind, id, version, disabled, onDiscarded, className }: {
  kind: WorkbenchDraft; id: string; version: number; disabled: boolean;
  onDiscarded: () => void; className?: string | undefined;
}) {
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function discard() {
    if (locked.current || disabled || !window.confirm("删除这份草稿？删除后可重新填写。")) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api-local/staff/" + kind + "/" + encodeURIComponent(id), {
        method: "PATCH", headers: { "content-type": "application/json" },
        body: JSON.stringify({ version, discard: true }), cache: "no-store", redirect: "error",
      });
      if (!response.ok || (await response.json())?.data?.discarded !== true)
        throw new Error("删除未完成，请刷新后核对记录。");
      onDiscarded();
    } catch (error) {
      setError(error instanceof Error ? error.message : "删除未完成，请重试。");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return <>
    <button data-action-kind="danger" type="button" className={className} disabled={disabled || busy} onClick={() => void discard()}>
      删除草稿
    </button>
    {!!error && <span role="status">{error}</span>}
  </>;
}
