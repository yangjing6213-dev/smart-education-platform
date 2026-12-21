"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

function available(field: HTMLSelectElement) {
  // Include controls in overlays mounted outside the current workspace.
  const workspace = field.closest("[data-workspace-role]") ??
    field.ownerDocument.querySelector('[data-workspace-role="parent"]');
  return field.isConnected && workspace?.getAttribute("data-workspace-role") !== "parent" &&
    !field.hasAttribute("data-choice-managed") && !field.multiple && !field.matches(":disabled") &&
    field.getClientRects().length > 0;
}

function choices(field: HTMLSelectElement) {
  return Array.from(field.options).filter(option =>
    !option.hidden && !option.matches(":disabled") && !option.closest("optgroup[hidden]"));
}

// Only remember preferences for this field's lifetime. Never store people or role names on disk.
const preferred = new WeakMap<HTMLSelectElement, Set<HTMLOptionElement>>();

type Shortcut = { name: string; option: HTMLOptionElement; label: string; value: string };
const shortcuts = new WeakMap<HTMLSelectElement, Shortcut[]>();

export function SelectTools() {
  const [saved, setSaved] = useState<Shortcut[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [field, setField] = useState<HTMLSelectElement | null>(null);
  const [query, setQuery] = useState("");
  const [pinned, setPinned] = useState(new Set<HTMLOptionElement>());
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    // Finish the click before collapsing the preceding tool row under the pointer.
    let pressing = false;
    function press() { pressing = true; }
    function release() { pressing = false; }
    function identify(event: Event) {
      if (dialog.current?.open) return;
      const target = event.target;
      if (target instanceof HTMLSelectElement && available(target)) setField(target);
      else if (target !== button.current && !pressing) setField(null);
    }
    function keyboard(event: KeyboardEvent) {
      release();
      if (event.altKey && event.key === "/" && field && event.target === field) {
        event.preventDefault();
        button.current?.click();
      }
      if (event.key === "Escape" && !dialog.current?.open) setField(null);
    }
    document.addEventListener("pointerdown", press, true);
    document.addEventListener("pointerup", release, true);
    document.addEventListener("pointercancel", release, true);
    document.addEventListener("click", identify, true);
    document.addEventListener("focusin", identify);
    document.addEventListener("keydown", keyboard);
    return () => {
      document.removeEventListener("pointerdown", press, true);
      document.removeEventListener("pointerup", release, true);
      document.removeEventListener("pointercancel", release, true);
      document.removeEventListener("click", identify, true);
      document.removeEventListener("focusin", identify);
      document.removeEventListener("keydown", keyboard);
    };
  }, [field]);

  useLayoutEffect(() => {
    if (!field) return;
    field.setAttribute("data-choice-anchor", "");
    function reveal() {
      if (field && field.getBoundingClientRect().bottom + 64 > innerHeight)
        field.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
    if (document.activeElement === field) reveal();
    field.addEventListener("focus", reveal);
    function position() {
      if (!field || !available(field)) {
        dialog.current?.close();
        setField(null);
        return;
      }
      if (!button.current) return;
      const rect = field.getBoundingClientRect();
      const trigger = button.current;
      const gap = 10;
      const top = rect.bottom + gap;
      const width = trigger.offsetWidth || 128;
      const inbox = document.querySelector(".website-inbox-trigger")?.getBoundingClientRect();
      const right = inbox && top + (trigger.offsetHeight || 44) + gap > inbox.top
        ? Math.min(rect.right, inbox.left - gap) : rect.right;
      trigger.style.top = top + "px";
      trigger.style.left = Math.max(4, Math.min(innerWidth - width - 4, right - width)) + "px";
      const hidden = rect.bottom < 0 || rect.top > innerHeight || !!dialog.current?.open;
      if (button.current.hidden !== hidden) button.current.hidden = hidden;
    }
    position();
    const sizes = new ResizeObserver(position);
    sizes.observe(field);
    if (button.current) sizes.observe(button.current);
    const changes = new MutationObserver(position);
    changes.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled", "hidden", "open"] });
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      field.removeEventListener("focus", reveal);
      field.removeAttribute("data-choice-anchor");
      sizes.disconnect();
      changes.disconnect();
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [field]);

  if (!field) return null;
  function select(option: HTMLOptionElement, label: string, value: string) {
    dialog.current?.close();
    if (!field || !available(field) || !choices(field).includes(option) ||
        option.label !== label || option.value !== value) return;
    field.selectedIndex = option.index;
    field.dispatchEvent(new Event("change", { bubbles: true }));
  }
  const options = open ? choices(field) : [];
  const selected = options.find(option => option.selected && (option.value || option.dataset.choiceValid === "true"));
  const favorites = saved.filter(item => options.includes(item.option) &&
    item.option.label === item.label && item.option.value === item.value);
  const matches = options.filter(item => item.label.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => Number(pinned.has(b)) - Number(pinned.has(a)));
  return (
    <>
      <button className="choice-tools-trigger" ref={button} type="button" aria-haspopup="dialog"
        aria-keyshortcuts="Alt+/" onClick={() => {
          if (!available(field)) return;
          setPinned(preferred.get(field) ?? new Set());
          setQuery("");
          setName("");
          setError("");
          setSaved(shortcuts.get(field) ?? []);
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
        <p>可为当前选项添加常用名称，仅在本页有效。删除常用项会保留原选项。</p>
        {selected ? (
          <div className="choice-tools-editor">
            <span>当前选项 · {selected.label}</span>
            <div className="choice-tools-entry">
              <input aria-label="常用名称" placeholder="输入常用名称" maxLength={30} value={name}
                onChange={event => { setName(event.target.value); setError(""); }} />
              <button type="button" onClick={() => {
                const label = name.trim();
                if (!label || favorites.some(item => item.name === label) || options.some(item => item.label === label))
                  return setError("请输入不重复的常用名称。");
                if (favorites.length >= 30) return setError("最多添加 30 个常用项。");
                if (!available(field) || !choices(field).includes(selected) || !selected.selected)
                  return dialog.current?.close();
                const next = [...favorites, { name: label, option: selected, label: selected.label, value: selected.value }];
                shortcuts.set(field, next);
                setSaved(next);
                setName("");
                setQuery("");
              }}>添加</button>
            </div>
            {error && <p role="alert">{error}</p>}
          </div>
        ) : <p>请先选择一个有效选项，再添加常用名称。</p>}
        {favorites.filter(item => item.name.includes(query.trim())).map(item => (
          <div className="choice-tools-row" key={item.name}>
            <button type="button" onClick={() => select(item.option, item.label, item.value)}>
              {item.name} · {item.label}
            </button>
            <button type="button" aria-label={"删除" + item.name} onClick={() => {
              const next = favorites.filter(other => other !== item);
              setSaved(next);
              shortcuts.set(field, next);
            }}>删除</button>
          </div>
        ))}
        <input type="search" aria-label="查找选项" placeholder="输入关键词查找" value={query}
          onChange={event => setQuery(event.target.value)} />
        {open && !matches.length && !favorites.some(item => item.name.includes(query.trim())) && <p role="status">没有匹配的可用选项</p>}
        {matches.map(option => {
          const label = option.label;
          const value = option.value;
          return (
            <div key={option.index} className="choice-tools-row">
              <button type="button" aria-pressed={option.selected} onClick={() => select(option, label, value)}>{label}</button>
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
