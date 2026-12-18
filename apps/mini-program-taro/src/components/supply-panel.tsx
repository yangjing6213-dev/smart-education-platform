import Taro, { useDidShow } from "@tarojs/taro";
import { Button, Input, Picker, Text, View } from "@tarojs/components";
import { useEffect, useRef, useState } from "react";
import { useOrganizationPageSession } from "../auth/runtime-session";
import { hasRoleAccess } from "../auth/role-gate";
import { loadSupplies, saveSupply, actSupply } from "../supplies/supply-workflow";
import { resolveWebsiteIdentity } from "../../../../packages/contracts/src/website-role";
import {
  SUPPLY_ACTION_LABELS,
  SHARED_SUPPLY_LABEL,
  validSupplyOption,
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
import "./supply-panel.css";
const catalogs = Object.keys(SUPPLY_CATALOG_LABELS) as SupplyDraft["catalog"][],
  purposes = Object.keys(SUPPLY_PURPOSE_LABELS) as SupplyDraft["purpose"][];
function ChoiceEditor({ label, items, disabled, select, remove, add }: {
  label: "物资" | "用途";
  items: string[];
  disabled: boolean;
  select: (index: number) => void;
  remove: (index: number) => void;
  add: (name: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  function create() {
    const key = name.trim();
    if (!validSupplyOption(key, label === "用途" ? "purpose" : "catalog")) return setError("请填写有效名称，不能与内置选项重名。");
    if (items.length >= 40) return setError("最多添加 40 个自定义项。");
    if (items.some(x => x.toLowerCase() === key.toLowerCase())) return setError("名称已存在。");
    add(key);
    setOpen(false);
    setError("");
    setName("");
  }
  return <View className="mini-choice-editor">
    <Button size="mini" disabled={disabled} onClick={() => setOpen(!open)}>{open ? "收起" : "自定义"}{label}选项</Button>
    {open && <>
      <Text>仅本页常用，删除不影响已保存的申请。{label === "用途" ? "新增时使用上方的用途分类。" : ""}请勿填写个人信息。</Text>
      <Input className="mini-field" ariaLabel={"新增" + label} placeholder={"输入" + label + "名称"} value={name}
        maxlength={label === "用途" ? 40 : 80} disabled={disabled} onInput={e => setName(e.detail.value)} />
      {error && <Text>{error}</Text>}
      <Button disabled={disabled} onClick={create}>添加</Button>
      {items.map((item, i) => <View className="mini-choice-row" key={item}>
        <Button disabled={disabled} onClick={() => { select(i); setOpen(false); }}>{item}</Button>
        <Button disabled={disabled} className="mini-danger" onClick={() => remove(i)}>删除</Button>
      </View>)}
    </>}
  </View>;
}
function className(ref: string, shared?: boolean) {
  return ref === SHARED_SUPPLY_LABEL && !shared ? ref + "（班级）" : ref;
}
export function SupplyPanel({ admin = false }: { admin?: boolean }) {
  const inviteSession = useOrganizationPageSession();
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
    [quantity, setQuantity] = useState("1"),
    [editing, setEditing] = useState<SupplyView | null>(null);
  const active = useRef(false),
    inFlight = useRef(false),
    shown = useRef(false),
    session = useRef(inviteSession.snapshot);
  const current = () =>
    active.current &&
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
    if (session.current !== inviteSession.snapshot) { setSavedItems([]); setSavedPurposes([]); }
    session.current = inviteSession.snapshot;
    const identity = resolveWebsiteIdentity(await inviteSession.getAuthenticated("/me"));
    if (identity?.role !== (admin ? "admin" : "staff"))
      throw Object.assign(new Error(), { statusCode: 403 });
    return loadSupplies((path) => inviteSession.getAuthenticated(path), admin);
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
    if (shown.current) void refresh();
    shown.current = true;
  });
  async function save() {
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
    });
    if (!draft) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const answer = await Taro.showModal({
        title: editing ? "保存申请修改" : "保存物资草稿",
        content:
          className(draft.classRef, draft.campusShared) +
          " · " +
          supplyItemLabel(draft) +
          " · " +
          draft.quantity +
          "份。保存草稿后需要另行提交审核。",
        confirmText: "确认保存",
      });
      if (!answer.confirm || !current()) return;
      await saveSupply(
        (path, body) => inviteSession.postAuthenticated(path, body),
        draft,
        editing ? { id: editing.id, version: editing.version } : undefined,
      );
      if (!current()) return;
      const value = await loadSupplies((path) => inviteSession.getAuthenticated(path));
      if (current()) {
        reset(value);
        setMessage("草稿已保存，请核对后提交审核。");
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
  async function command(row: SupplyView, action: SupplyAction) {
    if (inFlight.current || !current()) return;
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
          "份。请确认已核对申请及本次操作。",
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
  return (
    <View className="mini-supply-page">
      <View className="mini-home-header">
        <Button className="mini-home-return" onClick={() => void Taro.redirectTo({ url: inviteSession.publicHome })}>
          返回首页
        </Button>
      </View>
      <View className="mini-supply-heading">
        <Text className="mini-supply-title">{admin ? "物资申请审核" : "物资申请"}</Text>
        <Text>
          {admin
            ? "核对当前校区申请，人工确认、退回或标记缺货。"
            : "为负责班级或所在校区申请物资，审核通过后由申请老师领取。"}
        </Text>
      </View>
      <Text className="mini-supply-message">{message}</Text>
      <Button className="mini-refresh-button" disabled={busy} onClick={() => void refresh()}>
        刷新物资申请
      </Button>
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
          <Picker
            mode="selector"
            range={catalogs.map((k) => SUPPLY_CATALOG_LABELS[k])}
            value={catalog}
            disabled={busy}
            onChange={(e) => {
              const next = Number(e.detail.value);
              setCatalog(next);
              if (catalogs[next] !== "CUSTOM") setCustomName("");
            }}
          >
            <View className="mini-field">物资：{SUPPLY_CATALOG_LABELS[catalogs[catalog]!]}</View>
          </Picker>
          <ChoiceEditor label="物资" items={savedItems} disabled={busy}
            add={name => { setSavedItems([...savedItems, name]); setCatalog(catalogs.indexOf("CUSTOM")); setCustomName(name); }}
            select={i => { setCatalog(catalogs.indexOf("CUSTOM")); setCustomName(savedItems[i]!); }}
            remove={i => {
              if (customName === savedItems[i]) { setCatalog(0); setCustomName(""); }
              setSavedItems(savedItems.filter((_, n) => n !== i));
            }} />
          {catalogs[catalog] === "CUSTOM" ? (
            <>
              <Text>自定义物资名称（1至80字）</Text>
              <Input
                className="mini-field"
                ariaLabel="自定义物资名称"
                maxlength={80}
                placeholder="例如彩色卡纸"
                placeholderStyle="color:#53685a;text-align:left"
                value={customName}
                disabled={busy}
                onInput={(e) => setCustomName(e.detail.value)}
              />
            </>
          ) : null}
          <Text>数量（1至20份）</Text>
          <Input
            className="mini-field"
            ariaLabel="物资数量"
            type="number"
            value={quantity}
            disabled={busy}
            onInput={(e) => setQuantity(e.detail.value)}
          />
          <Picker
            mode="selector"
            range={purposes.map((k) => SUPPLY_PURPOSE_LABELS[k])}
            value={purpose}
            disabled={busy}
            onChange={(e) => { setPurpose(Number(e.detail.value)); setCustomPurpose(""); }}
          >
            <View className="mini-field">用途：{customPurpose ? customPurpose + " · " : ""}{SUPPLY_PURPOSE_LABELS[purposes[purpose]!]}</View>
          </Picker>
          <ChoiceEditor label="用途" disabled={busy} items={savedPurposes.map(item => item.label)}
            add={label => { setSavedPurposes([...savedPurposes, { label, group: purpose }]); setCustomPurpose(label); }}
            select={i => { setPurpose(savedPurposes[i]!.group); setCustomPurpose(savedPurposes[i]!.label); }}
            remove={i => {
              if (customPurpose === savedPurposes[i]?.label && savedPurposes[i]?.group === purpose) setCustomPurpose("");
              setSavedPurposes(savedPurposes.filter((_, n) => n !== i));
            }} />
          <Button
            className="mini-supply-primary"
            disabled={busy || !classRef || !validQuantity || !validName}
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
              申请老师：{row.authorLabel} · 版本{row.version}
            </Text>
            {row.reviewerLabel ? <Text>审核人：{row.reviewerLabel}</Text> : null}
            {row.claimerLabel ? <Text>领取人：{row.claimerLabel}</Text> : null}
            {!admin && ["DRAFT", "RETURNED"].includes(row.status) ? (
              <Button
                disabled={busy}
                onClick={() => {
                  setEditing(row);
                  setClassRef(row.classRef);
                  setShared(!!row.campusShared);
                  setCustomPurpose(row.customPurpose ?? "");
                  setCatalog(catalogs.indexOf(row.catalog));
                  setCustomName(row.catalog === "CUSTOM" ? row.customName : "");
                  setPurpose(purposes.indexOf(row.purpose));
                  setQuantity(String(row.quantity));
                  void Taro.pageScrollTo({ scrollTop: 0, duration: 180 });
                }}
              >
                修改申请
              </Button>
            ) : null}
            {actions.map((action) => (
              <Button className={action === "CANCEL" ? "mini-danger" :
                ["SUBMIT", "CONFIRM", "CLAIM"].includes(action) ? "mini-primary" : "mini-secondary"} key={action} disabled={busy} onClick={() => void command(row, action)}>
                {action === "CANCEL" && row.status === "DRAFT" ? "删除草稿" : SUPPLY_ACTION_LABELS[action]}
              </Button>
            ))}
          </View>
        );
      })}
      {data && !data.records.length ? (
        <Text>当前校区暂无{admin ? "待处理及历史" : "本人"}物资申请。</Text>
      ) : null}
      <View className="mini-supply-footer">
        <Button
          onClick={() =>
            void Taro.redirectTo({
              url: admin ? "/pages/admin/community/index" : "/pages/staff/workbench/index",
            })
          }
        >
          {admin ? "机构管理工作台" : "老师工作台"}
        </Button>
        <Button onClick={() => void Taro.navigateTo({ url: "/pages/account/index" })}>
          我的账号
        </Button>
      </View>
    </View>
  );
}
