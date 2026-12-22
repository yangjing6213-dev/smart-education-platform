import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { Provider } from "./provider-panel";
import styles from "./providers.module.css";

type Reveal = (
  row: Provider, password: string, signal: AbortSignal,
) => Promise<{ apiKey: string } | { error: string }>;

function KeyAccess({ row, reveal, close }: { row: Provider; reveal: Reveal; close(): void }) {
  const password = useRef<HTMLInputElement>(null);
  const pending = useRef<AbortController | null>(null);
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    password.current?.focus();
    const hide = () => {
      pending.current?.abort();
      if (password.current) password.current.value = "";
      setKey("");
      close();
    };
    const onVisibility = () => { if (document.hidden) hide(); };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", hide);
    const timer = key ? window.setTimeout(hide, 20000) : undefined;
    return () => {
      pending.current?.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", hide);
    };
  }, [close, key]);

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!password.current?.value || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    const result = reveal(row, password.current.value, controller.signal);
    password.current.value = "";
    setChecking(true);
    setError("");
    const value = await result;
    if (controller.signal.aborted || document.hidden) return;
    pending.current = null;
    setChecking(false);
    if ("apiKey" in value) setKey(value.apiKey);
    else setError(value.error);
  }

  if (key) return <div className={styles.private}>
    <p>{row.name} 密钥将在 20 秒后自动隐藏。</p>
    <code dir="ltr">{key}</code>
    <button type="button" onClick={close}>隐藏密钥</button>
  </div>;

  return <form className={styles.private} onSubmit={verify} autoComplete="off">
    <label>当前账号登录密码
      <input ref={password} type="password" autoComplete="off" required disabled={checking}
        aria-describedby="model-password-hint" />
    </label>
    <p id="model-password-hint">验证通过后，仅显示 {row.name} 的密钥，20 秒后自动隐藏。</p>
    {error && <p role="alert">{error}</p>}
    <div className={styles.actions}>
      <button type="submit" className={styles.primary} disabled={checking}>
        {checking ? "正在验证…" : "验证并显示"}
      </button>
      <button type="button" onClick={close}>取消</button>
    </div>
  </form>;
}

const dateFormat = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export function ProviderRecords({ rows, busy, reveal }: { rows: Provider[]; busy: boolean; reveal: Reveal }) {
  const [active, setActive] = useState("");
  const close = useCallback(() => setActive(""), []);
  const records = rows.filter(row => row.revision > 0)
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  useEffect(() => { if (busy) setActive(""); }, [busy]);
  return <section className={styles.card} aria-labelledby="provider-records">
    <div className={styles.recordHeader}>
      <h2 id="provider-records">配置记录</h2>
      <p>每家供应商显示最近保存的配置，时间为北京时间。</p>
    </div>
    {!records.length ? <p className={styles.empty}>暂无配置记录。保存后将在这里显示。</p> :
      <ul className={styles.records}>
        {records.map(row => <li key={row.id}>
          <dl className={styles.summary}>
            <div>
              <dt>供应商</dt>
              <dd><strong>{row.name}</strong>
                <span className={row.enabled ? styles.enabled : styles.disabled}>{row.enabled ? "已启用" : "未启用"}</span>
              </dd>
            </div>
            <div>
              <dt>对话模型</dt>
              <dd>{row.chatModel || "未设置"}</dd>
              {row.imageModel && <><dt>图片模型</dt><dd>{row.imageModel}</dd></>}
            </div>
            <div><dt>保存时间</dt><dd>{row.updatedAt ? dateFormat.format(row.updatedAt) : "暂无时间"}</dd></div>
            <div>
              <dt>API 密钥</dt>
              <dd>{row.hasKey ? <>
                <span aria-label="已设置，密钥已隐藏">••••••••</span>
                {active !== row.id && <button type="button" disabled={busy}
                  onClick={() => setActive(row.id)}>查看密钥</button>}
              </> : "未设置"}</dd>
            </div>
          </dl>
          {!busy && active === row.id && <KeyAccess row={row} reveal={reveal} close={close} />}
        </li>)}
      </ul>}
  </section>;
}
