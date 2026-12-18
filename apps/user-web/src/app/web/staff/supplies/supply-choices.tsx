"use client";

import { useId, useRef, useState } from "react";
import { SUPPLY_CATALOG_LABELS, SUPPLY_PURPOSE_LABELS, validSupplyOption } from "../../../../../../../packages/contracts/src/supply-workflow";
import styles from "./supply-panel.module.css";

type Category = keyof typeof SUPPLY_PURPOSE_LABELS;
type Choice = { name: string; category: Category };
type Props = {
  scope: string;
  disabled: boolean;
  selectedName: string;
} & (
  | { kind: "catalog"; value: keyof typeof SUPPLY_CATALOG_LABELS;
      onChange: (value: keyof typeof SUPPLY_CATALOG_LABELS, customName?: string) => void }
  | { kind: "purpose"; value: Category;
      onChange: (value: Category, customPurpose?: string) => void }
);

function loadOptions(key: string, kind: Props["kind"]): Choice[] {
  if (!key) return [];
  try {
    const data: unknown = JSON.parse(sessionStorage.getItem(key) ?? "[]");
    if (!Array.isArray(data) || data.length > 40) return [];
    return data.filter((item): item is Choice => item && validSupplyOption(item.name, kind) &&
      Object.hasOwn(SUPPLY_PURPOSE_LABELS, item.category));
  } catch {
    return [];
  }
}

export function SupplyChoices(props: Props) {
  const { kind, scope, value, selectedName, disabled } = props;
  const storage = scope ? "supply:v1:" + scope + ":" + kind : "";
  const [items, setItems] = useState(() => loadOptions(storage, kind));
  const [name, setName] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<Category>("DAILY_OPERATION");
  const [error, setError] = useState("");
  const [temporary, setTemporary] = useState(!scope);
  const [pinned, setPinned] = useState<string[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const title = kind === "catalog" ? "物资" : "用途";
  const labels = kind === "catalog" ? SUPPLY_CATALOG_LABELS : SUPPLY_PURPOSE_LABELS;
  const current = items.find(item => item.name === selectedName && (kind === "catalog" || item.category === value));
  const active = current ? "saved:" + current.name : kind === "purpose" && selectedName ? "historical" : value;
  const options = [
    ...Object.entries(labels).map(([key, label]) => ({ key, label })),
    ...items.map(item => ({ key: "saved:" + item.name, label: item.name })),
  ];
  // An earlier request remains editable even if the original shortcut has since been removed.
  if (active === "historical" && props.kind === "purpose") {
    const previous = items.some(item => item.name === selectedName)
      ? selectedName + "（原用途 · " + SUPPLY_PURPOSE_LABELS[props.value] + "）" : selectedName;
    options.push({ key: active, label: previous });
  }
  function change(key: string) {
    const item = items.find(entry => key === "saved:" + entry.name);
    if (props.kind === "catalog") {
      if (item) props.onChange("CUSTOM", item.name);
      else if (Object.hasOwn(SUPPLY_CATALOG_LABELS, key)) props.onChange(key as keyof typeof SUPPLY_CATALOG_LABELS);
    } else if (item) props.onChange(item.category, item.name);
    else if (Object.hasOwn(SUPPLY_PURPOSE_LABELS, key)) props.onChange(key as Category);
  }
  function save(next: Choice[]) {
    setItems(next);
    if (storage) {
      try {
        if (next.length) sessionStorage.setItem(storage, JSON.stringify(next));
        else sessionStorage.removeItem(storage);
      } catch {
        setTemporary(true);
      }
    }
  }
  function add() {
    const label = name.trim();
    if (!validSupplyOption(label, kind)) return setError("请输入有效名称，不能与内置选项重名。");
    if (items.length >= 40) return setError("最多添加 40 个选项，请先删除不用的选项。");
    if (items.some(item => item.name.toLowerCase() === label.toLowerCase()))
      return setError("已存在同名选项。");
    save([...items, { name: label, category }]);
    if (props.kind === "catalog") props.onChange("CUSTOM", label);
    else props.onChange(category, label);
    dialog.current?.close();
  }
  function remove(key: string) {
    save(items.filter(item => key !== "saved:" + item.name));
    setPinned(old => old.filter(item => item !== key));
    if (active === key) {
      if (props.kind === "catalog") props.onChange("STATIONERY_SET");
      else props.onChange(props.value);
    }
    setError("");
  }
  function open() {
    if (disabled) return;
    setName("");
    setSearch("");
    setError("");
    if (props.kind === "purpose") setCategory(props.value);
    dialog.current?.showModal();
  }
  const matches = options.filter(item => item.label.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => Number(pinned.includes(b.key)) - Number(pinned.includes(a.key)));
  return (
    <div className={styles.choice}>
      <div className={styles.choiceTitle}>
        <label htmlFor={id}>{title}</label>
        <button type="button" aria-label={"自定义选项 · " + title} aria-haspopup="dialog"
          onClick={open}>自定义选项</button>
      </div>
      <select id={id} value={active} data-choice-managed="" aria-keyshortcuts="Alt+/"
        onKeyDown={event => { if (event.altKey && event.key === "/") { event.preventDefault(); open(); } }}
        onChange={event => change(event.target.value)}>
        {options.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
      </select>
      <dialog ref={dialog} className="choice-tools" aria-labelledby={id + "-title"}>
        <header>
          <h2 id={id + "-title"}>{title} · 自定义选项</h2>
          <button type="button" onClick={() => dialog.current?.close()}>关闭</button>
        </header>
        <p>{temporary ? "仅本页有效。" : "本标签页刷新后保留。"}删除自定义项不影响已保存的申请。请勿输入个人信息。</p>
        <div className="choice-tools-editor">
          {kind === "purpose" && <label>用途分类
            <select value={category} data-choice-managed="" onChange={event => setCategory(event.target.value as Category)}>
              {Object.entries(SUPPLY_PURPOSE_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>}
          <div className="choice-tools-entry">
            <input aria-label={"新增" + title} placeholder={"输入新" + title + "名称"} maxLength={kind === "catalog" ? 80 : 40}
              value={name} onChange={event => { setError(""); setName(event.target.value); }}
              onKeyDown={event => { if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); add(); } }}/>
            <button type="button" onClick={add}>添加</button>
          </div>
          {error && <p role="alert">{error}</p>}
        </div>
        <input type="search" value={search} aria-label="查找选项" placeholder="输入关键词查找"
          onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }}
          onChange={event => setSearch(event.target.value)} />
        {!matches.length && <p role="status">没有匹配的可用选项</p>}
        {matches.map(({ key, label }) => (
          <div className="choice-tools-row" key={key}>
            <button type="button" aria-pressed={active === key}
              onClick={() => { change(key); dialog.current?.close(); }}>{label}</button>
            <button type="button" aria-label={(pinned.includes(key) ? "取消置顶" : "置顶") + label}
              onClick={() => setPinned(old => old.includes(key) ? old.filter(k => k !== key) : [...old, key])}>
              {pinned.includes(key) ? "取消置顶" : "置顶"}
            </button>
            {key.startsWith("saved:") && <button type="button" aria-label={"删除" + label}
              onClick={() => remove(key)}>删除</button>}
          </div>
        ))}
      </dialog>
    </div>
  );
}
