"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useWebsiteIdentity } from "./web/website-session-context";
import { validReportNote } from "@student-care/contracts";

type Props = {
  name: string;
  label: string;
  value: string;
  note: string;
  className: string | undefined;
  disabled: boolean;
  options: readonly (readonly [string, string])[];
  onChange: (value: string, note: string) => void;
};

export function ReportChoice(props: Props) {
  const identity = useWebsiteIdentity();
  const scope = identity?.menuKey ?? "";
  return <ScopedReportChoice key={scope} {...props} scope={scope} />;
}

function ScopedReportChoice({ name, label, value, note, className, disabled, options, onChange, scope }: Props & { scope: string }) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const storageKey = useRef("");
  useEffect(() => {
    if (!scope) return;
    storageKey.current = "report-options:v1:" + scope + ":" + window.location.pathname + ":" + name;
    try {
      const stored: unknown = JSON.parse(sessionStorage.getItem(storageKey.current) ?? "[]");
      if (Array.isArray(stored)) setItems([...new Set(stored.filter((item): item is string =>
        typeof item === "string" && item.length <= 48 && !/[\r\n]/u.test(item) && validReportNote(item, true)))].slice(0, 40));
    } catch { /* Browser storage may be unavailable. The current form still works. */ }
  }, [scope, name]);
  function saveItems(next: string[]) {
    setItems(next);
    if (!storageKey.current) return;
    try { sessionStorage.setItem(storageKey.current, JSON.stringify(next)); } catch { /* Keep this form usable. */ }
  }
  const prefix = label.replace(/：$/u, "") + "：";
  const lines = note.split("\n");
  const noteLine = lines.find(line => line.startsWith(prefix));
  const saved = value === "CUSTOM" && noteLine ? noteLine.slice(prefix.length) : "";
  const choices = saved && !items.includes(saved) ? [...items, saved] : items;
  const defaults = options.filter(([code]) => code !== "CUSTOM");
  function choose(choice: string, text = "") {
    const next = note ? [...lines] : [];
    if (value === "CUSTOM" && noteLine) next.splice(next.indexOf(noteLine), 1);
    if (text) next.push(prefix + text);
    const nextNote = next.join("\n");
    if (!validReportNote(nextNote)) {
      setError("补充说明已超出长度或包含不支持的内容，请先修改后再添加。");
      return false;
    }
    onChange(choice, nextNote);
    setError("");
    return true;
  }
  function add() {
    const text = draft.trim();
    if (!text || text.length > 48 || /[\r\n]/u.test(text) || !validReportNote(text,true) ||
      choices.includes(text) || options.some(([,caption]) => caption === text)) { setError("请填写有效且不重复的选项名称（1至48字）。"); return; }
    if (items.length >= 40) { setError("最多保存40个选项，请先删除不用的选项。"); return; }
    if (choose("CUSTOM",text)) { saveItems([...items,text]); dialog.current?.close(); }
  }
  return <div className={className}>
    <label htmlFor={id}>{label}</label>
    <select id={id} name={name} value={saved ? "item:" + saved : value} disabled={disabled} required onChange={event => {
      const key = event.currentTarget.value;
      if (key === "__manage") { setDraft(""); setError(""); dialog.current?.showModal(); }
      else if (key.startsWith("item:")) choose("CUSTOM",key.slice(5));
      else choose(key);
    }}>
      {defaults.map(([code,caption]) => <option key={code} value={code}>{caption}</option>)}
      {value === "CUSTOM" && !saved && <option value="CUSTOM">见补充说明</option>}
      {choices.map(text => <option value={"item:" + text} key={text}>{text}</option>)}
      <option value="__manage">自定义选项…</option>
    </select>
    <dialog className="choice-tools" ref={dialog} aria-labelledby={id + "-heading"}>
      <header><h3 id={id + "-heading"}>{label.replace(/：$/u,"")} · 自定义选项</h3>
        <button type="button" onClick={() => dialog.current?.close()}>关闭</button></header>
      <label>新选项<input maxLength={48} value={draft} onChange={e => setDraft(e.target.value)}
        onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); add(); } }} /></label>
      <button type="button" onClick={add}>添加并选用</button>
      {choices.map(text => <div key={text} className="choice-tools-row"><span>{text}</span>
        <button type="button" onClick={() => {
          if (text === saved && defaults[0] && !choose(defaults[0][0])) return;
          saveItems(items.filter(item => item !== text));
        }} aria-label={"删除" + text}>删除</button></div>)}
      {error && <p role="alert">{error}</p>}
    </dialog>
    {error && !dialog.current?.open && <p role="alert">{error}</p>}
  </div>;
}
