"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ProviderRecords } from "./provider-records";
import styles from "./providers.module.css";

type Capability = "chat" | "image";
export type Provider = {
  id: string;
  models: { id: string; purpose: string }[];
  updatedAt: number | null;
  name: string;
  capabilities: Capability[];
  enabled: boolean;
  hasKey: boolean;
  revision: number;
  chatModel: string;
  imageModel: string;
  workspaceId: string;
};

function readProviders(value: unknown): Provider[] {
  if (!value || typeof value !== "object" || !("providers" in value) ||
    !("tenantId" in value) || typeof value.tenantId !== "string" || !value.tenantId ||
    !Array.isArray(value.providers) || !value.providers.length) throw new Error("INVALID_RESPONSE");
  return value.providers.map((row: Provider) => {
    if (!row || typeof row.id !== "string" || !/^[a-z][a-z0-9-]*$/.test(row.id) || typeof row.name !== "string" ||
      !Array.isArray(row.models) || !row.models.length ||
      !row.models.every(m => m && typeof m.id === "string" && typeof m.purpose === "string") ||
      !(row.updatedAt === null || Number.isSafeInteger(row.updatedAt)) ||
      !Array.isArray(row.capabilities) || !row.capabilities.every(c => c === "chat" || c === "image") ||
      !Number.isSafeInteger(row.revision) || typeof row.hasKey !== "boolean" || typeof row.enabled !== "boolean" ||
      typeof row.workspaceId !== "string" || typeof row.chatModel !== "string" || typeof row.imageModel !== "string")
      throw new Error("INVALID_RESPONSE");
    const { id, name, capabilities, enabled, hasKey, revision, chatModel, imageModel, workspaceId, updatedAt } = row;
    const models = row.models.map(({ id, purpose }) => ({ id, purpose }));
    return { id, name, capabilities, enabled, hasKey, revision, chatModel, imageModel, workspaceId, updatedAt, models };
  });
}

class ApiError extends Error {
  constructor(readonly status: number) { super(); }
}
function errorMessage(error: unknown): string {
  const status = error instanceof ApiError ? error.status : 0;
  if (status === 401) return "登录状态已失效，请重新登录。";
  if (status === 403) return "当前账号没有管理模型供应商的权限。";
  if (status === 409) return "配置已变更，请重新读取后再操作。";
  if (status === 422) return "当前账号登录密码不正确，请重新输入。";
  if (status === 400) return "请检查模型名称、工作空间和密钥是否符合供应商要求。";
  if (status === 429) return "请求过于频繁，请稍后再试。";
  if (status === 502) return "服务商未返回有效结果，请检查模型、密钥和可用额度。";
  return "服务暂时不可用，请重新读取配置后再试。";
}
async function request(method: "GET" | "PUT" | "POST", body?: object, signal?: AbortSignal) {
  const response = await fetch("/api/admin/model-providers", {
    method, credentials: "same-origin", redirect: "error", cache: "no-store",
    signal: signal ?? AbortSignal.timeout(method === "POST" ? 100_000 : 30_000),
    ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    await response.arrayBuffer();
    throw new ApiError(response.status);
  }
  return (await response.json()).data as unknown;
}

export function ProviderPanel() {
  const [rows, setRows] = useState<Provider[]>([]);
  const [selected, setSelected] = useState("");
  const [message, setMessage] = useState("正在读取供应商配置…");
  const [busy, setBusy] = useState(true);
  const [load, setLoad] = useState(0);
  const [customByProvider, setCustomByProvider] = useState<Record<string, string[]>>({});
  const [needsLogin, setNeedsLogin] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setNeedsLogin(false);
    setRows([]);
    setCustomByProvider({});
    setMessage("正在读取供应商配置…");
    void request("GET", undefined, controller.signal).then(readProviders).then((providers) => {
      if (controller.signal.aborted) return;
      setRows(providers);
      setMessage("");
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      setNeedsLogin(error instanceof ApiError && error.status === 401);
      setMessage(errorMessage(error));
    }).finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [load]);
  const current = rows.find((row) => row.id === selected) ?? rows[0];
  function failed(error: unknown) {
    if (error instanceof ApiError && [401,403].includes(error.status)) {
      setRows([]);
      setCustomByProvider({});
      setNeedsLogin(error.status === 401);
    }
    setMessage(errorMessage(error));
  }
  async function reveal(row: Provider, currentPassword: string, signal: AbortSignal) {
    try {
      const data = await request("POST", {
        action: "reveal", id: row.id, revision: row.revision, currentPassword,
      }, AbortSignal.any([signal, AbortSignal.timeout(15000)]));
      if (!data || typeof data !== "object" || !("apiKey" in data) || typeof data.apiKey !== "string" || !data.apiKey)
        throw new Error("INVALID_RESPONSE");
      return { apiKey: data.apiKey };
    } catch (error) {
      if (!signal.aborted && error instanceof ApiError && [401, 403].includes(error.status)) failed(error);
      return { error: errorMessage(error) };
    }
  }
  return <section className={styles.page}>
    <header className={styles.header} data-page-hero>
      <h1>模型供应商</h1>
      <p>为本机构配置对话和图片模型。保存配置不会调用模型，手动测试会使用供应商额度。</p>
    </header>
    <div className={styles.card}>
      <div className={styles.row}>
        {current && <div className={styles.selector}>
          <label htmlFor="model-provider">供应商</label>
          <select id="model-provider" disabled={busy} value={current.id} onChange={(event) => {
            setSelected(event.target.value);
            setMessage("");
          }}>
            {rows.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
          </select>
        </div>}
        <button type="button" disabled={busy} onClick={() => setLoad(n => n+1)}>重新读取</button>
      </div>
      {current && <ProviderEditor key={current.id + ":" + current.revision} row={current} busy={busy}
        choices={customByProvider[current.id]}
        onChoices={items => setCustomByProvider(previous => ({ ...previous, [current.id]: items }))}
        setBusy={setBusy} setMessage={setMessage} onSaved={setRows} onFailure={failed} />}
      <p role="status" aria-live="polite" className={styles.status}>{message}</p>
      {needsLogin && <a className="workspace-button" href="/admin/login">前往登录</a>}
    </div>
    {current && <ProviderRecords key={current.id} rows={rows} busy={busy} reveal={reveal} />}
  </section>;
}

function ProviderEditor({ row, busy, setBusy, setMessage, onSaved, onFailure, choices, onChoices }: {
  choices: string[] | undefined; onChoices(items: string[]): void;
  row: Provider; busy: boolean; setBusy(value: boolean): void; setMessage(value: string): void;
  onSaved(rows: Provider[]): void; onFailure(error: unknown): void;
}) {
  const secret = useRef<HTMLInputElement>(null);
  const running = useRef(false);
  const [enabled, setEnabled] = useState(row.enabled);
  const [fieldsChanged, setFieldsChanged] = useState(false);
  const [stale, setStale] = useState(false);
  const isBailian = row.id === "bailian";
  const [choice, setChoice] = useState(row.chatModel);
  const dirty = fieldsChanged || choice !== row.chatModel;
  const preset = row.models.find(m => m.id === choice);
  const savedCustom = row.chatModel && !row.models.some(m => m.id === row.chatModel) ? row.chatModel : "";
  const customModels = choices ?? (savedCustom ? [savedCustom] : []);
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");

  function choose(id: string) {
    setChoice(id);
    setMessage("");
  }
  function addModel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = draft.trim();
    const segments = row.id === "siliconflow" ? id.split("/") : [id];
    if (id.length > 128 || !segments.every(part => /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(part))) {
      setError("请按供应商提供的格式填写模型编号，最多 128 个字符。");
      return;
    }
    if (row.models.some(model => model.id === id) || customModels.includes(id)) {
      setError("已有这个模型编号，请直接在下拉菜单中选用。");
      return;
    }
    onChoices([...customModels, id]);
    choose(id);
    dialog.current?.close();
  }
  function removeModel(id: string) {
    const remaining = customModels.filter(item => item !== id);
    onChoices(remaining);
    if (choice === id) choose(!savedCustom || remaining.includes(savedCustom) ? row.chatModel : "");
    setError("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (running.current || stale) return;
    const fields = new FormData(event.currentTarget);
    const apiKey = secret.current?.value ?? "";
    if (secret.current) secret.current.value = "";
    const body = {
      id: row.id, revision: row.revision, enabled,
      chatModel: String(fields.get("chatModel") ?? "").trim(),
      imageModel: String(fields.get("imageModel") ?? "").trim(),
      workspaceId: String(fields.get("workspaceId") ?? "").trim(),
      ...(apiKey ? { apiKey } : {}),
    };
    running.current = true;
    setBusy(true);
    setMessage("正在保存…");
    try {
      onSaved(readProviders(await request("PUT", body)));
      setFieldsChanged(false);
      setMessage("配置已保存。");
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) setStale(true);
      onFailure(error);
    } finally { running.current = false; setBusy(false); }
  }
  async function probe(capability: Capability) {
    const label = capability === "chat" ? "对话" : "图片";
    if (running.current || dirty || stale || !row.enabled || !row.hasKey ||
      !window.confirm(`测试${row.name}的${label}模型将使用服务商额度。继续测试？`)) return;
    running.current = true;
    setBusy(true);
    setMessage(`正在测试${label}模型…`);
    try {
      const response = await request("POST", { id: row.id, revision: row.revision, capability });
      if (!response || typeof response !== "object" || !("ok" in response) || response.ok !== true)
        throw new Error("TEST_FAILED");
      setMessage(`${label}测试成功。`);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) setStale(true);
      onFailure(error);
    } finally { running.current = false; setBusy(false); }
  }
  return <>
  <form onSubmit={save} onChange={() => { setFieldsChanged(true); setMessage(""); }}>
    <fieldset disabled={busy || stale} className={styles.fields}>
      <legend>{row.name}</legend>
      {isBailian && <label>北京地域 Workspace ID
        <input name="workspaceId" defaultValue={row.workspaceId} required={enabled} maxLength={63}
          pattern="[a-z0-9]([a-z0-9\x2D]{0,61}[a-z0-9])?" spellCheck={false} autoCapitalize="none" />
      </label>}
      {row.capabilities.includes("chat") && <>
        <div className={styles.selector}>
          <label htmlFor="chat-model">对话模型</label>
          <select id="chat-model" name="chatModel" value={choice} onChange={event => {
              event.stopPropagation();
              if (event.target.value !== "__manage") return choose(event.target.value);
              setDraft("");
              setError("");
              dialog.current?.showModal();
            }}
            required={enabled && !row.capabilities.includes("image")} aria-describedby="model-purpose">
            <option value="">请选择对话模型</option>
            {row.models.map(model => <option value={model.id} key={model.id}>
              {model.id} · {model.purpose}
            </option>)}
            {customModels.map(id => <option value={id} key={id}>
              {id} · {id === savedCustom ? "已保存的自定义模型" : "自定义模型"}
            </option>)}
            <option value="__manage">自定义模型编号</option>
          </select>
        </div>
        <p className={styles.purpose} id="model-purpose" aria-live="polite">
          {preset ? <>适用场景 <strong>{preset.purpose}</strong></> :
            choice ? "自定义模型的用途和可用范围以供应商控制台为准。" :
            "请选择已开通的模型，或填写供应商提供的模型编号。"}
        </p>
      </>}
      {row.capabilities.includes("image") && <label>图片模型
        <input name="imageModel" defaultValue={row.imageModel} maxLength={128} spellCheck={false} autoCapitalize="none" />
      </label>}
      <label>API 密钥
        <input type="password" ref={secret} minLength={8} maxLength={512} autoComplete="new-password" spellCheck={false}
          required={enabled && !row.hasKey} aria-describedby="provider-key-status" />
      </label>
      <p id="provider-key-status">{row.hasKey ? "已设置密钥。留空保留原密钥，输入新值可更换。" : "尚未设置密钥。"}</p>
      <label className={styles.toggle}><input type="checkbox" checked={enabled} onChange={event => setEnabled(event.target.checked)} />启用此供应商</label>
      <div className={styles.actions}>
        <button type="submit" className={styles.primary} disabled={!dirty}>保存配置</button>
        {row.capabilities.map(capability => <button key={capability} type="button"
          disabled={dirty || !row.enabled || !row.hasKey || !(capability === "chat" ? row.chatModel : row.imageModel)}
          onClick={() => void probe(capability)}>{capability === "chat" ? "测试对话" : "测试图片"}</button>)}
      </div>
    </fieldset>
  </form>
  {row.capabilities.includes("chat") &&
    <dialog ref={dialog} className={styles.modelDialog} aria-labelledby="custom-model-title">
      <form onSubmit={addModel}>
        <h2 id="custom-model-title">自定义模型编号</h2>
        <p>候选项只在当前页面保留。只有点击「保存配置」才会更改 {row.name} 的配置。</p>
        <label>自定义模型编号
          <input value={draft} maxLength={128} spellCheck={false} autoCapitalize="none" autoComplete="off"
            placeholder="请填写模型编号，请勿填写密钥" aria-invalid={!!error}
            onChange={event => { setDraft(event.target.value); setError(""); }} />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className={styles.actions}>
          <button type="submit" className={styles.primary} disabled={!draft.trim()}>添加并选用</button>
          <button type="button" onClick={() => dialog.current?.close()}>关闭</button>
        </div>
        {customModels.length > 0 && <ul aria-label="自定义候选项">
          {customModels.map(id => <li key={id}>
            <span>{id}{id === savedCustom && "（已保存）"}</span>
            <button type="button" aria-label={"删除 " + id} onClick={() => removeModel(id)}>删除</button>
          </li>)}
        </ul>}
      </form>
    </dialog>}
  </>;
}
