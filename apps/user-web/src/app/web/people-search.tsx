"use client";

import { Search } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { parseDirectoryPayload } from "../../../../../packages/contracts/src/campus-directory";
import { findDirectoryPeople, type DirectoryPersonMatch } from "../../../../../packages/contracts/src/directory-search";
import "../../../../../packages/brand-assets/website-people-search.css";

const scopes = {
  admin: ["/api/admin/directory", "搜索老师、家长或学生"],
  staff: ["/api-local/staff/directory", "搜索负责班级学生"],
  parent: ["/api-local/parent/directory", "搜索已绑定孩子"],
} as const;

export function WebsitePeopleSearch({ role }: { role: keyof typeof scopes }) {
  const [endpoint, label] = scopes[role];
  const [query, setQuery] = useState("");
  const [campus, setCampus] = useState("");
  const [results, setResults] = useState<DirectoryPersonMatch[]>();
  const [status, setStatus] = useState("");
  const request = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => () => request.current?.abort(), []);

  function clearResults() {
    request.current?.abort();
    setResults(undefined);
    setCampus("");
    setStatus("");
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearResults();
    if (!query.trim()) return;
    const controller = new AbortController();
    request.current = controller;
    setStatus("正在查找…");
    try {
      const response = await fetch(endpoint, { cache: "no-store", signal: controller.signal });
      if (!response.ok) {
        if (!controller.signal.aborted) setStatus(response.status === 403 ? "当前账号无权查看校区名单。" : "名单暂时无法读取。");
        return;
      }
      const directory = parseDirectoryPayload((await response.json()).data);
      if (!directory) throw new Error();
      if (controller.signal.aborted) return;
      const matches = findDirectoryPeople(directory, query).filter((match) => role === "admin" || match.role === "学生");
      setCampus(directory.campus.name);
      setResults(matches.slice(0, 30));
      setStatus(matches.length > 30 ? "找到 " + matches.length + " 人，显示前 30 人。请缩小搜索范围。" : "找到 " + matches.length + " 人。");
    } catch {
      if (!controller.signal.aborted) setStatus("名单暂时无法读取，请重试。");
    }
  }

  return (
    <div className="workspace-people-search" onKeyDown={(event) => { if (event.key === "Escape") { clearResults(); input.current?.focus(); } }}>
      <form role="search" aria-label="搜索校区人员" onSubmit={(event) => void search(event)}>
        <input ref={input} type="search" value={query} maxLength={80} aria-label={label} placeholder={label} onChange={(event) => { clearResults(); setQuery(event.target.value); }} />
        <button type="submit" disabled={!query.trim()} aria-label="搜索校区人员"><Search aria-hidden="true" size={18} /></button>
      </form>
      {status && (
        <section className="workspace-people-results workspace-card" aria-label="人员搜索结果">
          <div className="workspace-card-heading"><strong>{campus || "人员搜索"}</strong><button type="button" onClick={() => { clearResults(); input.current?.focus(); }}>关闭</button></div>
          <p role="status">{status}</p>
          {results?.map((result) => (
            <details key={result.key}>
              <summary>{result.name} · {result.role}</summary>
              <dl>{result.fields.map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
            </details>
          ))}
        </section>
      )}
    </div>
  );
}
