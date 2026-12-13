"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ORGANIZATION_LOGO_MAX_BYTES,
  ORGANIZATION_LOGO_MIME,
  isOrganizationLogoMime,
} from "../../../../../../packages/contracts/src/organization-logo";
import {
  actionNames,
  beijingDate,
  featureNames,
  licensing,
  requestId,
  safePublicAsset,
  stateNames,
  type Brand,
  type HistoryRow,
  type LicenseStatus,
} from "../../../../../user-web/src/app/organization/licensing-client";
import styles from "../../../../../user-web/src/app/organization/organization.module.css";
const brandFields: readonly [keyof Brand, string, number][] = [
  ["name", "公开机构名称", 100],
  ["color", "品牌色", 7],
  ["phone", "公开联系电话", 40],
  ["address", "地址", 200],
  ["hero", "首页图资源路径", 240],
  ["shareText", "分享文案", 200],
];
export function LicensePanel({ initial, institution }: {
  initial: LicenseStatus;
  institution: { name: string; entryHref: string };
}) {
  const router = useRouter();
  const [status, setStatus] = useState(initial),
    [logs, setLogs] = useState<HistoryRow[]>([]),
    [logError, setLogError] = useState(""),
    [busy, setBusy] = useState(""),
    [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0);
  const [logoPath, setLogoPath] = useState(initial.brand?.logo ?? "");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const logoInput = useRef<HTMLInputElement>(null);
  const logoRequestId = useRef("");
  const currentLogo = safePublicAsset(status.brand?.logo);
  const pending = useRef({ value: "", id: "" });
  useEffect(() => {
    const abort = new AbortController();
    setLogError("");
    void licensing<HistoryRow[]>(true, "history", undefined, abort.signal)
      .then((v) => {
        if (!abort.signal.aborted) setLogs(v);
      })
      .catch((e) => {
        if (!abort.signal.aborted)
          setLogError(e instanceof Error ? e.message : "暂时无法读取授权记录。");
      });
    return () => abort.abort();
  }, [revision]);
  async function submit(e: FormEvent<HTMLFormElement>, type: "redeem" | "brand") {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget,
      d = new FormData(form);
    const data: Record<string, string> = {};
    if (type === "redeem") data.code = String(d.get("code") ?? "").trim();
    else {
      for (const [key] of brandFields) data[key] = String(d.get(key) ?? "").trim();
      data.logo = logoPath.trim();
    }
    const fingerprint = type + JSON.stringify(data);
    if (pending.current.value !== fingerprint)
      pending.current = { value: fingerprint, id: requestId() };
    setBusy(type);
    setMessage("");
    setError("");
    try {
      const out = await licensing<LicenseStatus | Brand>(true, type, {
        ...data,
        requestId: pending.current.id,
      });
      pending.current = { value: "", id: "" };
      if (type === "redeem") {
        form.reset();
        setStatus(out as LicenseStatus);
        setMessage("兑换成功，机构授权已更新。");
      } else {
        const brand = out as Brand;
        setStatus((s) => ({ ...s, brand }));
        setLogoPath(brand.logo ?? "");
        setMessage("品牌资料已保存，公开页面已更新。");
        router.refresh();
      }
      setRevision((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "服务暂不可用，请重试。");
    } finally {
      setBusy("");
    }
  }
  async function uploadLogo() {
    if (!logoFile || busy) return;
    setError("");
    setMessage("");
    if (!isOrganizationLogoMime(logoFile.type)) {
      setError("请选择 PNG、JPG 或 WebP 图片。");
      return;
    }
    if (!logoFile.size || logoFile.size > ORGANIZATION_LOGO_MAX_BYTES) {
      setError("请选择不超过 512 KB 的有效图片。");
      return;
    }
    logoRequestId.current ||= requestId();
    setBusy("logo");
    try {
      const response = await fetch("/api/admin/licensing/brand/logo", {
        method: "POST",
        headers: { "content-type": logoFile.type, "x-brand-request-id": logoRequestId.current },
        body: logoFile,
        credentials: "same-origin",
        cache: "no-store",
        redirect: "error",
      });
      const result = await response.json().catch(() => null) as { data?: Brand; error?: { message?: string } } | null;
      if (!response.ok || !result?.data?.logo)
        throw new Error(result?.error?.message ?? "Logo 上传失败，请重试。");
      const brand = result.data;
      setStatus((s) => ({ ...s, brand }));
      setLogoPath(brand.logo ?? "");
      setLogoFile(null);
      if (logoInput.current) logoInput.current.value = "";
      logoRequestId.current = "";
      setMessage("Logo 已上传并用于网站展示。");
      setRevision((n) => n + 1);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Logo 上传失败，请重试。");
    } finally {
      setBusy("");
    }
  }

  const locked = status.status === "SUSPENDED" || status.status === "REVOKED";
  return (
    <div className={styles.panel}>
      <h1>授权码管理</h1>
      <section className={styles.card}>
        <h2>{status.brand?.name || institution.name}</h2>
        <dl className={styles.record}>
          <dt>授权状态</dt>
          <dd>{stateNames[status.status]}</dd>
          <dt>套餐</dt>
          <dd>{status.plan === "STANDARD" ? "标准套餐" : status.plan || "尚未开通"}</dd>
          <dt>已开通功能</dt>
          <dd>{status.features?.map((v) => featureNames[v] ?? v).join("、") || "尚未开通"}</dd>
          <dt>到期时间</dt>
          <dd>{status.endsAt ? beijingDate(status.endsAt) + "（北京时间）" : "尚未设置"}</dd>
          <dt>剩余时间</dt>
          <dd>{status.endsAt ? (status.remainingDays ?? 0) + " 天" : "—"}</dd>
        </dl>
        {status.status === "ACTIVE" && (
          <>
            <a className="workspace-button" href="/admin/institution">进入工作台</a>
            {status.remainingDays !== undefined && status.remainingDays <= 30 && (
              <p className={styles.notice}>
                授权将在 {beijingDate(status.endsAt)} 到期，请及时安排续期。
              </p>
            )}
          </>
        )}
        {locked ? (
          <p className={styles.notice}>
            {status.status === "SUSPENDED"
              ? "机构授权已暂停，请联系产品方恢复。"
              : "机构授权已撤销，需要产品方重新授权。"}
          </p>
        ) : (
          <form onSubmit={(e) => void submit(e, "redeem")}>
            <fieldset disabled={!!busy}>
              <label>
                激活码 / 续期码
                <input
                  type="password"
                  autoComplete="off"
                  maxLength={80}
                  required
                  name="code"
                  spellCheck={false}
                />
              </label>
              <button data-action-kind="primary">{busy === "redeem" ? "正在兑换…" : "提交授权码"}</button>
            </fieldset>
          </form>
        )}
        {status.contact ? (
          <p>产品方联系方式 {status.contact}</p>
        ) : (
          <p>如需开通或续期，请联系为本机构发放授权码的产品方。</p>
        )}
      </section>
      <p role="status">{message}</p>
      <p role="alert">{error}</p>
      {status.status === "ACTIVE" && (
        <section className={styles.card}>
          <h2>机构品牌资料</h2>
          <a className="workspace-button" href={institution.entryHref}>查看公开页</a>
          <form onSubmit={(e) => void submit(e, "brand")}>
            <fieldset disabled={!!busy}>
              <label>
                Logo 资源路径
                <input name="logo" maxLength={240} value={logoPath} onChange={(e) => setLogoPath(e.target.value)} placeholder="/assets/…" />
              </label>
              <div className={styles.brandLogoControls}>
                {currentLogo && <img className={styles.brandLogoPreview} src={currentLogo} alt="当前 Logo" />}
                <label>
                  从电脑选择 Logo
                  <input
                    ref={logoInput}
                    type="file"
                    accept={Object.values(ORGANIZATION_LOGO_MIME).join(",")}
                    aria-describedby="brand-logo-upload-hint"
                    onChange={(e) => {
                      setLogoFile(e.target.files?.[0] ?? null);
                      logoRequestId.current = "";
                    }}
                  />
                </label>
                <button type="button" disabled={!logoFile || !!busy} onClick={() => void uploadLogo()}>
                  {busy === "logo" ? "正在上传…" : "上传 Logo"}
                </button>
              </div>
              <p id="brand-logo-upload-hint" className={styles.brandLogoHint}>PNG、JPG 或 WebP，最大 512 KB。上传后用于网站展示。</p>
              <div className={styles.grid}>
                {brandFields.map(([key, label, max]) => (
                  <label key={key}>
                    {label}
                    <input
                      name={key}
                      maxLength={max}
                      defaultValue={status.brand?.[key] ?? ""}
                      {...(key === "color"
                        ? { placeholder: "#286243", pattern: "#[0-9A-Fa-f]{6}" }
                        : key === "hero"
                          ? { placeholder: "/assets/…" }
                          : {})}
                    />
                  </label>
                ))}
              </div>
              <p>Logo 和首页图也可填写平台已批准的公开素材路径。</p>
              <button data-action-kind="primary">{busy === "brand" ? "正在保存…" : "保存品牌资料"}</button>
            </fieldset>
          </form>
        </section>
      )}
      <section className={styles.card}>
        <h2>本机构授权记录</h2>
        {logError ? (
          <>
            <p role="alert">{logError}</p>
            <button onClick={() => setRevision((n) => n + 1)}>重新读取</button>
          </>
        ) : !logs.length ? (
          <p>暂无授权记录。</p>
        ) : (
          <ul className={styles.rows}>
            {logs.map((e) => (
              <li key={e.id}>
                <div>
                  <strong>
                    {actionNames[e.action] ??
                      (e.action === "INITIAL_GRANT" ? "首次开通" : e.action)}
                  </strong>
                  <small>
                    {beijingDate(e.createdAt)}（北京时间）
                    {e.after?.endsAt ? " · 到期 " + beijingDate(e.after.endsAt) : ""}
                  </small>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
