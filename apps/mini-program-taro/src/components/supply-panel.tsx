import Taro, { useDidShow } from "@tarojs/taro";
import { Button, Input, Picker, Text, View } from "@tarojs/components";
import { useEffect, useRef, useState } from "react";
import { useOrganizationPageSession } from "../auth/runtime-session";
import { menuKey } from "./staff-menu";
import { selectedCampus } from "../campus/current-campus";
import { hasRoleAccess } from "../auth/role-gate";
import { loadSupplies, saveSupply, actSupply } from "../supplies/supply-workflow";
import { resolveWebsiteIdentity } from "../../../../packages/contracts/src/website-role";
import {
  validSupplyOption, sameSupplyDraft, supplyCostLabel,
  SUPPLY_ACTION_LABELS,
  SHARED_SUPPLY_LABEL,
  SUPPLY_CATALOG_LABELS,
  SUPPLY_PURPOSE_LABELS,
  SUPPLY_STATUS_LABELS,
  parseSupplyDraft,
  supplyItemLabel,
  type SupplyAction,
  type SupplyDraft,
  type SupplyProjection,
  type SupplyView,
} from "../../../../packages/contracts/src/supply-workflow";
import { CustomChoicePicker } from "./custom-choice-picker";
import { purchaseCents } from "../supplies/supply-workflow";
import "./supply-panel.css";
const catalogs = Object.keys(SUPPLY_CATALOG_LABELS) as SupplyDraft["catalog"][],
  purposes = Object.keys(SUPPLY_PURPOSE_LABELS) as SupplyDraft["purpose"][];
function className(ref: string, shared?: boolean) {
  return ref === SHARED_SUPPLY_LABEL && !shared ? ref + "（班级）" : ref;
}
export function SupplyPanel({ admin = false }: { admin?: boolean }) {
  const inviteSession = useOrganizationPageSession();
  const preference = useRef("");
  const campus = useRef(selectedCampus());
  const [history, setHistory] = useState(false);
  const [data, setData] = useState<SupplyProjection | null>(null),
    [message, setMessage] = useState("正在核对账号和物资记录…"),
    [busy, setBusy] = useState(false);
  const [shared, setShared] = useState(false);
  const [savedItems, setSavedItems] = useState<string[]>([]);
  const [savedPurposes, setSavedPurposes] = useState<{ label: string; group: number }[]>([]);
  const [customPurpose, setCustomPurpose] = useState("");
  const [classRef, setClassRef] = useState(""),
    [catalog, setCatalog] = useState(0),
    [customName, setCustomName] = useState(""),
    [purpose, setPurpose] = useState(0),
    [amount, setAmount] = useState(""),
    [quantity, setQuantity] = useState("1"),
    [editing, setEditing] = useState<SupplyView | null>(null);
  const active = useRef(false),
    inFlight = useRef(false),
    shown = useRef(false),
    session = useRef(inviteSession.snapshot);
  const current = () =>
    active.current && campus.current === selectedCampus() &&
    session.current === inviteSession.snapshot &&
    hasRoleAccess(inviteSession.snapshot, admin ? "ADMIN" : "STAFF");
  function errorMessage(error: unknown) {
    const code =
      typeof error === "object" && error !== null && "statusCode" in error
        ? Number(error.statusCode)
        : 0;
    return code === 401
      ? "登录已过期，请重新登录。"
      : code === 403
        ? "当前账号没有此物资操作权限。"
        : code === 409
          ? "申请已更新或已有相同待办，请刷新核对。"
          : "物资操作暂未完成，请刷新确认后重试。";
  }
  function reset(value: SupplyProjection) {
    setData(value);
    setClassRef(value.classes[0] ?? SHARED_SUPPLY_LABEL);
    setShared(!value.classes.length);
    setCustomPurpose("");
    setCatalog(0);
    setCustomName("");
    setPurpose(0);
    setAmount("");
    setQuantity("1");
    setEditing(null);
  }
  async function read() {
    const restored = await inviteSession.restore();
    if (!active.current) return null;
    if (!hasRoleAccess(restored, admin ? "ADMIN" : "STAFF")) {
      setData(null);
      void Taro.redirectTo({ url: "/pages/auth/login/index" });
      return null;
    }
    session.current = inviteSession.snapshot;
    campus.current = selectedCampus();
    const me = await inviteSession.getAuthenticated("/me");
    const identity = resolveWebsiteIdentity(me);
    if (identity?.role !== (admin ? "admin" : "staff"))
      throw Object.assign(new Error(), { statusCode: 403 });
    if (!current()) return null;
    const organization = inviteSession.organization?.selected?.id;
    const actor = me && typeof me === "object" && "actor_id" in me && typeof me.actor_id === "string" ? me.actor_id : "";
    const key = !admin && actor && organization ? menuKey(actor, organization + "/" + (campus.current ?? "default")) + ".supply" : "";
    preference.current = key;
    let saved: {items?: unknown; purposes?: unknown} = {};
    try { saved = (key && Taro.getStorageSync(key)) || {}; } catch { /* Device storage is optional. */ }
    const items: string[] = [];
    const groups: {label:string;group:number}[] = [];
    if (Array.isArray(saved.items)) {
      for (const value of saved.items.slice(0,40)) if (typeof value === "string" && validSupplyOption(value,"catalog") && !items.includes(value)) items.push(value);
    }
    if (Array.isArray(saved.purposes)) {
      for (const value of saved.purposes.slice(0,40)) {
        if (typeof value?.label === "string" && validSupplyOption(value.label,"purpose") && Number.isInteger(value.group) && purposes[value.group] && !groups.some(x=>x.label===value.label))
          groups.push({label:value.label,group:value.group});
      }
    }
    setSavedItems(items); setSavedPurposes(groups);
    return loadSupplies((path) => inviteSession.getAuthenticated(path), admin);
  }
  function saveOptions(items: string[], groups: {label:string;group:number}[]) {
    if (!current()) return;
    setSavedItems(items); setSavedPurposes(groups);
    if (preference.current) {
      try { Taro.setStorageSync(preference.current, {items,purposes:groups}); }
      catch { setMessage("设备空间不足，选项仅在本页生效。"); }
    }
  }
  async function refresh() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setData(null);
    setEditing(null);
    try {
      const value = await read();
      if (value && current()) {
        reset(value);
        setMessage("");
      }
    } catch (error) {
      if (active.current) setMessage(errorMessage(error));
    } finally {
      inFlight.current = false;
      if (active.current) setBusy(false);
    }
  }
  useEffect(() => {
    active.current = true;
    void refresh();
    return () => {
      active.current = false;
    };
  }, []);
  useDidShow(() => {
    if (shown.current && (!editing || !current())) void refresh();
    shown.current = true;
  });
  async function save(send = false) {
    if (
      inFlight.current ||
      !current() ||
      !data?.canCreate ||
      !classRef ||
      !Number.isSafeInteger(Number(quantity)) ||
      Number(quantity) < 1 ||
      Number(quantity) > 20
    )
      return;
    const draft = parseSupplyDraft({
      classRef,
      ...(shared && { campusShared: true }),
      ...(customPurpose && { customPurpose }),
      catalog: catalogs[catalog]!,
      ...(catalogs[catalog] === "CUSTOM" ? { customName: customName.trim() } : {}),
      purpose: purposes[purpose]!,
      quantity: Number(quantity),
      ...(amount.trim() ? { purchaseAmountCents: purchaseCents(amount) } : editing?.purchaseAmountCents != null ? { purchaseAmountCents: null } : {}),
    });
    if (!draft || !validAmount) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const answer = await Taro.showModal({
        title: send ? "保存并送审" : editing ? "保存申请修改" : "保存物资草稿",
        content:
          className(draft.classRef, draft.campusShared) +
          " · " +
          supplyItemLabel(draft) +
          " · " +
          draft.quantity +
          "份 · 采购金额：" + supplyCostLabel(draft.purchaseAmountCents) + " · " +
          (draft.customPurpose || SUPPLY_PURPOSE_LABELS[draft.purpose]) +
          (send ? "。本次将直接提交审核。" : "。保存草稿后需要另行提交审核。"),
        confirmText: send ? "确认送审" : "确认保存",
      });
      if (!answer.confirm || !current()) return;
      const saved = await saveSupply(
        (path, body) => inviteSession.postAuthenticated(path, body),
        draft,
        editing ? { id: editing.id, version: editing.version } : undefined,
      );
      if (!current()) return;
      if (send) {
        setEditing(saved);
        setData(previous => previous && { ...previous, records: previous.records.map(row => row.id === saved.id ? saved : row) });
        const submitted = await actSupply(
          (path, body) => inviteSession.postAuthenticated(path, body), saved.id,
          { action: "SUBMIT", version: saved.version },
        );
        if (!current()) return;
        if (!sameSupplyDraft(saved, submitted)) throw new Error("送审内容不匹配，请重新核对。");
      }
      const value = await loadSupplies((path) => inviteSession.getAuthenticated(path));
      if (current()) {
        reset(value);
        setMessage(send ? "物资申请已提交审核。" : "草稿已保存，请核对后提交审核。");
      }
    } catch (error) {
      if (active.current) {
        const code = Number((error as { statusCode?: number })?.statusCode);
        if (!current() || code === 401 || code === 403) setData(null);
        setMessage(errorMessage(error));
      }
    } finally {
      inFlight.current = false;
      if (active.current) setBusy(false);
    }
  }
  async function command(row: SupplyView, action: SupplyAction) {
    if (inFlight.current || editing || !current()) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const answer = await Taro.showModal({
        title: SUPPLY_ACTION_LABELS[action],
        content:
          className(row.classRef, row.campusShared) +
          " · " +
          supplyItemLabel(row) +
          " · " +
          row.quantity +
          "份 · 采购金额：" + supplyCostLabel(row.purchaseAmountCents) + "。请确认已核对申请及本次操作。",
        confirmText: "确认操作",
      });
      if (!answer.confirm || !current()) return;
      await actSupply(
        (path, body) => inviteSession.postAuthenticated(path, body),
        row.id,
        { version: row.version, action },
        admin,
      );
      if (!current()) return;
      const value = await loadSupplies((path) => inviteSession.getAuthenticated(path), admin);
      if (current()) {
        reset(value);
        setMessage("操作已保存，列表已更新。");
      }
    } catch (error) {
      if (active.current) {
        setData(null);
        setMessage(errorMessage(error));
      }
    } finally {
      inFlight.current = false;
      if (active.current) setBusy(false);
    }
  }
  const validQuantity =
    Number.isSafeInteger(Number(quantity)) && Number(quantity) >= 1 && Number(quantity) <= 20;
  const validName = catalogs[catalog] !== "CUSTOM" ||
    !!parseSupplyDraft({ classRef, catalog: "CUSTOM", customName: customName.trim(), quantity: 1, purpose: purposes[purpose]! });
  const standardItems = catalogs.filter(key => key !== "CUSTOM").map(key => SUPPLY_CATALOG_LABELS[key]);
  const standardPurposes = purposes.map(key => SUPPLY_PURPOSE_LABELS[key]);
  const validAmount = !amount.trim() || purchaseCents(amount) !== undefined;
  return (
    <View className="mini-supply-page">
      {admin && <View className="mini-home-header">
        <Button className="mini-home-return" onClick={() => void Taro.redirectTo({ url: inviteSession.publicHome })}>
          返回首页
        </Button>
      </View>}
      <View className="mini-supply-heading">
        <Text className="mini-supply-title">{admin ? "物资申请审核" : "物资申请"}</Text>
        <Text>
          {admin
            ? "核对当前校区申请，选择通过、不通过或退回补充。"
            : "为负责班级或所在校区申请物资，审核通过后由申请老师领取。"}
        </Text>
      </View>
      <Text className="mini-supply-message">{message}</Text>
      {admin && <Button className="mini-refresh-button" disabled={busy} onClick={() => void refresh()}>
        刷新物资申请
      </Button>}
      {data?.canCreate ? (
        <View className="mini-supply-card">
          <Text className="mini-supply-subtitle">{editing ? "修改物资申请" : "新增物资申请"}</Text>
          <Picker
            mode="selector"
            range={[...data.classes.map(name => className(name)), SHARED_SUPPLY_LABEL]}
            value={shared ? data.classes.length : Math.max(0, data.classes.indexOf(classRef))}
            disabled={busy || !!editing}
            onChange={(e) => {
              const next = Number(e.detail.value);
              if (next === data.classes.length || data.classes[next]) {
                setShared(next === data.classes.length);
                setClassRef(data.classes[next] ?? SHARED_SUPPLY_LABEL);
              }
            }}
          >
            <View className="mini-field">班级：{className(classRef, shared)}</View>
          </Picker>
          <CustomChoicePicker label="物资" standard={standardItems} custom={savedItems} disabled={busy}
            value={catalogs[catalog] === "CUSTOM" ? customName : SUPPLY_CATALOG_LABELS[catalogs[catalog]!]}
            choose={name => {
              const index = catalogs.findIndex(key => key !== "CUSTOM" && SUPPLY_CATALOG_LABELS[key] === name);
              setCatalog(index < 0 ? catalogs.indexOf("CUSTOM") : index);
              setCustomName(index < 0 ? name : "");
            }}
            add={name => { saveOptions([...savedItems, name], savedPurposes); setCatalog(catalogs.indexOf("CUSTOM")); setCustomName(name); }}
            remove={name => {
              if (customName === name) { setCatalog(0); setCustomName(""); }
              saveOptions(savedItems.filter(item => item !== name),savedPurposes);
            }} />
          <Text>数量（1至20份）</Text>
          <Input
            className="mini-field"
            ariaLabel="物资数量"
            type="number"
            value={quantity}
            disabled={busy}
            onInput={(e) => setQuantity(e.detail.value)}
          />
          <Text>采购金额（元，可选）</Text>
          <Input className="mini-field" ariaLabel="采购金额" type="digit" value={amount} disabled={busy}
            placeholder="留空待核价，0 表示免费" onInput={e => setAmount(e.detail.value)} />
          {!validAmount && <Text aria-live="polite">请输入 0 至 21474836.47 元的金额，最多两位小数。</Text>}
          <CustomChoicePicker label="用途" standard={standardPurposes} custom={savedPurposes.map(item => item.label)}
            value={customPurpose || standardPurposes[purpose]!} disabled={busy}
            choose={label => {
              const saved = savedPurposes.find(item => item.label === label);
              setPurpose(saved?.group ?? standardPurposes.findIndex(item => item === label)); setCustomPurpose(saved ? label : "");
            }}
            add={label => { saveOptions(savedItems, [...savedPurposes, { label, group: purpose }]); setCustomPurpose(label); }}
            remove={label => {
              if (customPurpose === label) setCustomPurpose("");
              saveOptions(savedItems, savedPurposes.filter(item => item.label !== label));
            }} />
          {editing && (
            <Button className="mini-supply-primary" disabled={busy || !classRef || !validQuantity || !validName || !validAmount}
              onClick={() => void save(true)}>保存并送审</Button>
          )}
          <Button
            className="mini-supply-primary"
            disabled={busy || !classRef || !validQuantity || !validName || !validAmount}
            onClick={() => void save()}
          >
            {editing ? "保存修改" : "保存草稿"}
          </Button>
          {editing ? (
            <Button
              disabled={busy}
              onClick={() => {
                reset(data);
              }}
            >
              取消修改
            </Button>
          ) : null}
        </View>
      ) : null}
      {!admin && data?.records.some(row => row.status === "CANCELLED") && (
        <Button onClick={() => setHistory(!history)}>{history ? "收起取消记录" : "查看取消记录"}</Button>
      )}
      {data?.records.filter(row => admin || history || row.status !== "CANCELLED").map((row) => {
        const actions: SupplyAction[] = admin
          ? row.status === "SUBMITTED"
            ? ["CONFIRM", "RETURN", "OUT_OF_STOCK"]
            : []
          : row.status === "DRAFT"
            ? ["SUBMIT", "CANCEL"]
            : row.status === "SUBMITTED" || row.status === "RETURNED"
              ? ["CANCEL"]
              : row.status === "READY"
                ? ["CLAIM"]
                : [];
        return (
          <View className="mini-supply-card" key={row.id} data-supply-id={row.id}>
            <Text className="mini-supply-subtitle">
              {supplyItemLabel(row)} · {SUPPLY_STATUS_LABELS[row.status]}
            </Text>
            <Text>
              {className(row.classRef, row.campusShared)} · {row.quantity}份 · {row.customPurpose ? row.customPurpose + " · " : ""}{SUPPLY_PURPOSE_LABELS[row.purpose]}
            </Text>
            <Text>
              申请老师：{row.authorLabel}
            </Text>
            <Text>采购金额：{supplyCostLabel(row.purchaseAmountCents)}</Text>
            {row.reviewerLabel ? <Text>审核人：{row.reviewerLabel}</Text> : null}
            {row.claimerLabel ? <Text>领取人：{row.claimerLabel}</Text> : null}
            {!admin && ["DRAFT", "RETURNED"].includes(row.status) ? (
              <Button
                disabled={busy || !!editing}
                onClick={() => {
                  setEditing(row);
                  setClassRef(row.classRef);
                  setShared(!!row.campusShared);
                  setCustomPurpose(row.customPurpose ?? "");
                  setCatalog(catalogs.indexOf(row.catalog));
                  setCustomName(row.catalog === "CUSTOM" ? row.customName : "");
                  setPurpose(purposes.indexOf(row.purpose));
                  if (row.catalog === "CUSTOM" && !savedItems.includes(row.customName)) setSavedItems([...savedItems, row.customName]);
                  if (row.customPurpose && !savedPurposes.some(item => item.label === row.customPurpose))
                    setSavedPurposes([...savedPurposes, { label: row.customPurpose, group: purposes.indexOf(row.purpose) }]);
                  setAmount(row.purchaseAmountCents == null ? "" : (row.purchaseAmountCents / 100).toFixed(2));
                  setQuantity(String(row.quantity));
                  void Taro.pageScrollTo({ scrollTop: 0, duration: 180 });
                }}
              >
                修改申请
              </Button>
            ) : null}
            {actions.map((action) => (
              <Button className={action === "CANCEL" ? "mini-danger" :
                ["SUBMIT", "CONFIRM", "CLAIM"].includes(action) ? "mini-primary" : "mini-secondary"} key={action} disabled={busy || !!editing} onClick={() => void command(row, action)}>
                {action === "CANCEL" && row.status === "DRAFT" ? "删除草稿" : SUPPLY_ACTION_LABELS[action]}
              </Button>
            ))}
          </View>
        );
      })}
      {data && !data.records.length ? (
        <Text>当前校区暂无{admin ? "待处理及历史" : "本人"}物资申请。</Text>
      ) : null}
      {admin && (
        <View className="mini-supply-footer">
          <Button onClick={() => void Taro.redirectTo({ url: "/pages/admin/community/index" })}>机构管理工作台</Button>
          <Button onClick={() => void Taro.navigateTo({ url: "/pages/account/index" })}>我的账号</Button>
        </View>
      )}
    </View>
  );
}
