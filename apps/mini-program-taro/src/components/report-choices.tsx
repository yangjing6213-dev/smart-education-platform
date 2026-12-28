import { Button, Input, Picker, Text, View } from "@tarojs/components";
import { useState } from "react";
import { selectedCampus } from "../campus/current-campus";
import { reportNoteIssue } from "../staff-daily/report-note";
import "./report-choices.css";

type Session = { preferenceScope(): object | null; organization?: { selected?: { id: string } | null } };
type Area = "daily" | "monthly" | "child";
type Field = { key: string; label: string };
type Option<T> = { value: T; label: string };
type Editor = { owner: object; key: string; draft: string; error: string; open: boolean };

// Only option names live here. A new login gets a new opaque owner even on a shared phone.
const menus = new WeakMap<object, Map<string, string[]>>();
const manage = "自定义选项";

export function useReportChoices(session: Session, area: Area, disabled: boolean) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const owner = disabled ? null : session.preferenceScope();
  const campus = selectedCampus();
  const organization = session.organization?.selected?.id;
  const noteTitle = area === "child" ? "学园反馈" : "补充说明";
  const current = () => owner && owner === session.preferenceScope() &&
    campus === selectedCampus() && organization === session.organization?.selected?.id;

  return function picker<T extends string>(
    field: Field, options: readonly Option<T>[], value: string, note = "",
    change: (code: T, reportNote?: string) => void,
  ) {
    const key = JSON.stringify([organization, campus, area, field.key]);
    const state = editor && editor.owner === owner && editor.key === key ? editor : null;
    const items = owner ? menus.get(owner)?.get(key) ?? [] : [];
    const manual = options.find(option => option.value === "CUSTOM");
    const standard = options.map(option => option === manual ? "填写" + noteTitle : option.label);
    const prefix = field.label + "：";
    const lines = note ? note.split("\n") : [];
    const position = value === "CUSTOM" ? lines.findIndex(line => line.startsWith(prefix)) : -1;
    const saved = position >= 0 ? lines[position]!.slice(prefix.length) : "";
    const selected = items.indexOf(saved);
    const range = [...standard, ...items, manage];
    const index = selected < 0 ? Math.max(0, options.findIndex(option => option.value === value))
      : standard.length + selected;

    function store(next: string[]) {
      if (!owner || !current()) return;
      const group = menus.get(owner) ?? new Map<string, string[]>();
      group.set(key, next);
      menus.set(owner, group);
    }
    function error(message: string) {
      if (owner && current()) setEditor({ owner, key, draft: state?.draft ?? "", open: !!state?.open, error: message });
    }
    function apply(option: Option<T>, name = "") {
      if (!current()) return false;
      // Keep hand-written text and unrecognised legacy CUSTOM values intact.
      const next = [...lines];
      if (selected >= 0) next.splice(position, 1);
      if (name) next.splice(position < 0 ? next.length : position, 0, prefix + name);
      const text = next.join("\n");
      const issue = name && reportNoteIssue(text, true, noteTitle);
      if (issue) { error(issue); return false; }
      change(option.value, text || undefined);
      return true;
    }
    function add() {
      if (!state?.open || !manual || !current()) return;
      const name = state.draft.trim();
      if (!name || name.length > 48 || /[\r\n\t]/u.test(name) || reportNoteIssue(name, true, "选项"))
        return error("请输入 1 至 48 字的选项名称，不含联系方式、链接或换行。");
      if (range.some(label => label.toLowerCase() === name.toLowerCase()) || name === manual.label)
        return error("此选项已存在，请勿重复添加。");
      if (items.length >= 40) return error("最多可添加 40 个选项，请先删除不用的选项。");
      if (apply(manual, name)) {
        store([...items, name]);
        setEditor(null);
      }
    }

    return (
      <View className="report-choice">
        <Picker
          mode="selector"
          data-daily-field={area === "daily" ? field.key : undefined}
          data-monthly-field={area === "monthly" ? field.key : undefined}
          data-child-monthly-field={area === "child" ? field.key : undefined}
          range={range} value={index} disabled={!owner}
          onChange={event => {
            if (!owner || !current()) return;
            const i = Number(event.detail.value);
            if (!Number.isSafeInteger(i) || i < 0 || i >= range.length) return;
            if (i === range.length - 1) {
              setEditor({ owner, key, draft: "", error: "", open: true });
              return;
            }
            const option = options[i] ?? manual;
            if (option && apply(option, items[i - standard.length])) setEditor(null);
          }}
        >
          <View className={area === "daily" ? "daily-picker-value" : area === "child" ? "child-monthly-picker" : "staff-monthly-picker"}>
            <Text className="report-choice-caption">{saved || range[index]}</Text>
            <Text className={area === "daily" ? "daily-picker-chevron" : ""}>⌄</Text>
          </View>
        </Picker>
        {state?.open ? (
          <View className="report-choice-shade">
            <View className="report-choice-dialog" ariaRole="dialog" ariaLabel={field.label + manage}>
              <View className="report-choice-row">
                <Text>{field.label} · 自定义选项</Text>
                <Button size="mini" onClick={() => setEditor(null)}>关闭</Button>
              </View>
              <Input className="mini-field" ariaLabel={"新增" + field.label + "选项"}
                placeholder="新选项名称，最多 48 字" value={state.draft} maxlength={48}
                onInput={event => setEditor({ ...state, draft: event.detail.value, error: "" })} />
              {state.error && <Text aria-live="polite">{state.error}</Text>}
              <Button onClick={add}>添加并选用</Button>
              <Text>选项在本次登录期间可用，选中内容会写入{noteTitle}。</Text>
              {items.map(item => (
                <View className="report-choice-row" key={item}>
                  <Text>{item}</Text>
                  <Button className="mini-danger" ariaLabel={"删除" + item} onClick={() => {
                    if (!current() || (item === saved && (!options[0] || !apply(options[0])))) return;
                    store(items.filter(other => other !== item));
                    setEditor({ ...state, error: "" });
                  }}>删除</Button>
                </View>
              ))}
            </View>
          </View>
        ) : state?.error ? <Text aria-live="polite">{state.error}</Text> : null}
      </View>
    );
  };
}
