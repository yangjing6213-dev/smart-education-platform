"use client";

import { useEffect, useRef, useState } from "react";

function available(field: HTMLSelectElement) {
  return field.isConnected && !field.multiple && !field.matches(":disabled") &&
    field.getClientRects().length > 0;
}

function choices(field: HTMLSelectElement) {
  return Array.from(field.options).filter(option =>
    !option.hidden && !option.matches(":disabled") && !option.closest("optgroup[hidden]"));
}

// Only remember preferences for this field's lifetime. Never store people or role names on disk.
const preferred = new WeakMap<HTMLSelectElement, Set<HTMLOptionElement>>();

export function SelectTools() {
  const [field, setField] = useState<HTMLSelectElement | null>(null);
  const [query, setQuery] = useState("");
  const [pinned, setPinned] = useState(new Set<HTMLOptionElement>());
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    function identify(event: Event) {
      if (dialog.current?.open) return;
      const target = event.target;
      if (target instanceof HTMLSelectElement && available(target)) setField(target);
      else if (target !== button.current && (event.type !== "pointerover" || document.activeElement !== field)) setField(null);
    }
    function keyboard(event: KeyboardEvent) {
      if (event.altKey && event.key === "/" && event.target instanceof HTMLSelectElement) {
        event.preventDefault();
        button.current?.click();
      }
      if (event.key === "Escape" && !dialog.current?.open) setField(null);
    }
    document.addEventListener("pointerover", identify);
    document.addEventListener("pointerdown", identify);
    document.addEventListener("focusin", identify);
    document.addEventListener("keydown", keyboard);
    return () => {
      document.removeEventListener("pointerover", identify);
      document.removeEventListener("pointerdown", identify);
      document.removeEventListener("focusin", identify);
      document.removeEventListener("keydown", keyboard);
    };
  }, [field]);

  useEffect(() => {
    if (!field) return;
    function position() {
      if (!field || !available(field)) {
        dialog.current?.close();
        setField(null);
        return;
      }
      if (!button.current) return;
      const rect = field.getBoundingClientRect();
      button.current.style.top = (rect.top >= 44 ? rect.top - 40 : rect.bottom) + "px";
      button.current.style.left = Math.max(4, Math.min(innerWidth - 132, rect.right - 128)) + "px";
      const hidden = rect.bottom < 0 || rect.top > innerHeight;
      if (button.current.hidden !== hidden) button.current.hidden = hidden;
    }
    position();
    const changes = new MutationObserver(position);
    changes.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled", "hidden", "open"] });
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      changes.disconnect();
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [field]);

  if (!field) return null;
  const matches = open ? choices(field).filter(item => item.label.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => Number(pinned.has(b)) - Number(pinned.has(a))) : [];
  return (
    <>
      <button className="choice-tools-trigger" ref={button} type="button" aria-haspopup="dialog"
        aria-keyshortcuts="Alt+/" onClick={() => {
          if (!available(field)) return;
          setPinned(preferred.get(field) ?? new Set());
          setQuery("");
          setOpen(true);
          dialog.current?.showModal();
        }}>自定义选项</button>
      <dialog className="choice-tools" ref={dialog} aria-labelledby="choice-heading" onClose={() => {
        setOpen(false);
        setPinned(new Set());
        if (available(field)) field.focus();
      }}>
        <header>
          <h2 id="choice-heading">自定义选项</h2>
          <button type="button" onClick={() => dialog.current?.close()}>关闭</button>
        </header>
        <p>置顶常用项，仅在本页有效。可选范围与原列表一致。</p>
        <input type="search" aria-label="查找选项" placeholder="输入关键词查找" value={query}
          onChange={event => setQuery(event.target.value)} />
        {open && !matches.length && <p role="status">没有匹配的可用选项</p>}
        {matches.map(option => {
          const label = option.label;
          const value = option.value;
          return (
            <div key={option.index} className="choice-tools-row">
              <button type="button" aria-pressed={option.selected} onClick={() => {
                if (!available(field) || !choices(field).includes(option) ||
                    option.label !== label || option.value !== value) {
                  dialog.current?.close();
                  return;
                }
                dialog.current?.close();
                field.selectedIndex = option.index;
                field.dispatchEvent(new Event("change", { bubbles: true }));
              }}>{label}</button>
              <button type="button" aria-label={(pinned.has(option) ? "取消置顶" : "置顶") + label}
                onClick={() => {
                  const next = new Set(pinned);
                  if (next.has(option)) next.delete(option);
                  else next.add(option);
                  preferred.set(field, next);
                  setPinned(next);
                }}>{pinned.has(option) ? "取消置顶" : "置顶"}</button>
            </div>
          );
        })}
      </dialog>
    </>
  );
}
