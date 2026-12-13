"use client";
import { STAFF_CREDENTIAL_IMAGE_BYTES } from "../../../../../../packages/contracts/src/staff-credentials";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  STAFF_CREDENTIAL_CATEGORY_LABELS,
  STAFF_CREDENTIAL_RESPONSIBLE_LABELS,
  STAFF_CREDENTIAL_EXPIRY_LABELS,
  parseStaffCredentialCreate,
  parseStaffCredentialEdit,
  parseStaffCredentialProjection,
  type StaffCredentialProjection,
  type StaffCredentialRow,
} from "../../../../../../packages/contracts/src/staff-credentials";
import styles from "./staff-credentials.module.css";
const photoMimes = ["image/png", "image/jpeg", "image/webp"];
const photoFits = (file: File) => file.size > 0 && file.size <= STAFF_CREDENTIAL_IMAGE_BYTES && photoMimes.includes(file.type);
const photoFormatMessage = "请选择不超过 10 MB 的 PNG、JPEG 或 WebP 照片。";

function fields(form: HTMLFormElement) {
  const v = new FormData(form);
  return {
    issueDate: String(v.get("issueDate") ?? ""),
    expiryDate: String(v.get("expiryDate") ?? ""),
    responsibleRole: String(v.get("responsibleRole") ?? ""),
  };
}
function DateFields({ row, disabled = false }: { row?: StaffCredentialRow; disabled?: boolean }) {
  return (
    <>
      <label>
        签发日期
        <input
          name="issueDate"
          type="date"
          required
          disabled={disabled}
          defaultValue={row?.issueDate}
        />
      </label>
      <label>
        到期日期
        <input
          name="expiryDate"
          type="date"
          required
          disabled={disabled}
          defaultValue={row?.expiryDate}
        />
      </label>
      <label>
        责任岗位
        <select
          name="responsibleRole"
          required
          disabled={disabled}
          defaultValue={row?.responsibleRole ?? "CAMPUS_OWNER"}
        >
          {Object.entries(STAFF_CREDENTIAL_RESPONSIBLE_LABELS).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
export function PersistentStaffCredentialsPanel() {
  const [data, setData] = useState<StaffCredentialProjection | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("正在读取当前校区资格材料…"),
    [preview, setPreview] = useState<{ id: string; failed: boolean }>();
  const active = useRef(false),
    inFlight = useRef(false);
  async function run(tail = "", body?: unknown, photo?: { file: File; version?: number }) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setPreview(undefined);
    setMessage(photo ? "正在上传证照照片…" : body ? "正在保存…" : "正在读取…");
    try {
      const response = await fetch("/api/admin/staff-credentials" + tail, {
        method: body || photo ? "POST" : "GET",
        cache: "no-store",
        ...(photo
          ? {
            headers: photo.version === undefined
              ? { "content-type": photo.file.type, "x-credential-draft": JSON.stringify(body) }
              : { "content-type": photo.file.type, "x-photo-version": String(photo.version) },
            body: photo.file,
          }
          : body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}),
      });
      if (!response.ok)
        throw new Error(
          response.status === 409
            ? "材料已更新或已有同类材料，请刷新后编辑现有记录。"
            : response.status === 403
              ? "当前账号没有此校区或人员的管理权限。"
              : response.status === 401
                ? "登录已过期，请重新登录。"
                : "资格材料暂时无法处理，请刷新后重试。",
        );
      const payload: unknown = await response.json();
      const value = parseStaffCredentialProjection(
        typeof payload === "object" && payload !== null && "data" in payload
          ? payload.data
          : undefined,
      );
      if (!value) throw new Error("材料响应不正确，请刷新核对。");
      if (active.current) {
        setData(value);
        setMessage(tail.endsWith("/void") ? "资格材料已作废。" : photo && body ? "资格材料及照片已保存。" : photo ? "证照照片已保存。" : body ? "资格材料已保存，修改历史已保留。" : "");
        return true;
      }
    } catch (error) {
      if (active.current) {
        if (!body && !photo) setData(null);
        setMessage(error instanceof Error ? error.message : "暂时无法处理。");
      }
    } finally {
      inFlight.current = false;
      if (active.current) setBusy(false);
    }
  }
  useEffect(() => {
    active.current = true;
    void run();
    return () => {
      active.current = false;
    };
  }, []);
  function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      v = new FormData(form),
      input = parseStaffCredentialCreate({
        staffId: String(v.get("staffId") ?? ""),
        category: String(v.get("category") ?? ""),
        ...fields(form),
      });
    if (!input) {
      setMessage("请选择有效人员和日期，到期日期不能早于签发日期。");
      return;
    }
    const chosen = v.get("photo");
    const photo = chosen instanceof File && chosen.name ? chosen : undefined;
    if (photo && !photoFits(photo)) {
      setMessage(photoFormatMessage);
      return;
    }
    if (window.confirm("确认登记这项资格材料？期限仅作提醒，不会改变人员权限。"))
      void run("", input, photo ? { file: photo } : undefined).then((saved) => {
        if (saved) form.reset();
      });
  }
  function edit(e: FormEvent<HTMLFormElement>, row: StaffCredentialRow) {
    e.preventDefault();
    const input = parseStaffCredentialEdit({ version: row.version, ...fields(e.currentTarget) });
    if (!input) {
      setMessage("请填写有效日期，到期日期不能早于签发日期。");
      return;
    }
    if (window.confirm("确认保存修改并保留原版本？")) void run("/" + row.id + "/edit", input);
  }
  function uploadPhoto(event: FormEvent<HTMLFormElement>, row: StaffCredentialRow) {
    event.preventDefault();
    const file = new FormData(event.currentTarget).get("photo");
    if (!(file instanceof File) || !photoFits(file)) {
      setMessage(photoFormatMessage);
      return;
    }
    void run("/" + row.id + "/photo", undefined, { file, version: row.version });
  }
  const available = data?.staff.filter((s) => s.status === "ACTIVE") ?? [];
  return (
    <main className={styles.page} data-staff-credentials>
      <header className={styles.header} data-page-hero>
        <h1>资格证管理</h1>
        <p>按当前校区管理老师资格材料、责任岗位与日期，保留每次修改历史。</p>
      </header>
      <section className={styles.panel}>
        <div className={styles.toolbar}>
          <h2>资格材料</h2>
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={busy}
            onClick={() => void run()}
          >
            刷新
          </button>
        </div>
        <p className={styles.notice}>
          到期状态只作提醒；材料真伪和实际从业资格由机构人工核实，不会自动停用账号或改变服务权限。
        </p>
        <p role="status" aria-live="polite" className={styles.message}>
          {message}
        </p>
        {data ? (
          <>
            <p>日期口径：北京时间 {data.asOf}</p>
            <div className={styles.counts}>
              {Object.entries(STAFF_CREDENTIAL_EXPIRY_LABELS).map(([v, l]) => (
                <div className={styles.count} key={v}>
                  <span>{l}</span>
                  <strong data-credential-count={v}>
                    {data.records.filter((r) => r.expiryStatus === v).length}
                  </strong>
                </div>
              ))}
            </div>
            {available.length ? (
              <details className="workspace-disclosure">
                <summary><strong>登记资格材料</strong></summary>
                <form className={styles.createForm} onSubmit={create} data-credential-create>
                <label>
                  所属老师
                  <select name="staffId" required disabled={busy}>
                    {available.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  材料类别
                  <select name="category" required disabled={busy}>
                    {Object.entries(STAFF_CREDENTIAL_CATEGORY_LABELS).map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </label>
                <DateFields disabled={busy} />
                <label>
                  资格证照片（选填，最大 10 MB）
                  <input type="file" name="photo" accept={photoMimes.join(",")} disabled={busy} />
                </label>
                <button className={styles.primaryButton} disabled={busy} type="submit">
                  登记材料
                </button>
                </form>
              </details>
            ) : (
              <p className={styles.empty}>当前校区没有可登记材料的有效老师账号。</p>
            )}
            <div className={styles.records}>
              {data.records.map((row) => (
                <article
                  className={styles.record}
                  key={row.id + "/" + row.version}
                  data-credential-id={row.id}
                >
                  <details className="workspace-disclosure" onToggle={event => {
                    if (!event.currentTarget.open && preview?.id === row.id) setPreview(undefined);
                  }}>
                    <summary>
                      <strong>{row.staffLabel} · {STAFF_CREDENTIAL_CATEGORY_LABELS[row.category]}</strong>
                      <span className={styles.status} data-credential-status={row.expiryStatus}>
                        {STAFF_CREDENTIAL_EXPIRY_LABELS[row.expiryStatus]}
                      </span>
                    </summary>
                  <dl className={styles.details}>
                    <div>
                      <dt>签发日期</dt>
                      <dd>{row.issueDate}</dd>
                    </div>
                    <div>
                      <dt>到期日期</dt>
                      <dd>{row.expiryDate}</dd>
                    </div>
                    <div>
                      <dt>责任岗位</dt>
                      <dd>{STAFF_CREDENTIAL_RESPONSIBLE_LABELS[row.responsibleRole]}</dd>
                    </div>
                    <div>
                      <dt>当前版本</dt>
                      <dd>第 {row.version} 版</dd>
                    </div>
                  </dl>
                  {available.some((s) => s.id === row.staffId) ? (
                    <details className={styles.edit}>
                      <summary>编辑资格材料</summary>
                      <form onSubmit={(e) => edit(e, row)}>
                        <DateFields row={row} disabled={busy} />
                        <button className={styles.primaryButton} disabled={busy} type="submit">
                          保存修改
                        </button>
                      </form>
                    </details>
                  ) : (
                    <p>所属人员当前未启用，保留历史供核对。</p>
                  )}
                  <button data-action-kind="danger" className={styles.secondaryButton} type="button" disabled={busy} onClick={() => {
                    if (window.confirm("作废这份资格材料？该材料会从有效列表移除，机构操作记录保留。"))
                      void run("/" + row.id + "/void", { discard: true, version: row.version });
                  }}>作废材料</button>
                  <details className={styles.edit} onToggle={(event) => {
                    if (!event.currentTarget.open && preview?.id === row.id) setPreview(undefined);
                  }}>
                    <summary>证照照片</summary>
                    {available.some((person) => person.id === row.staffId) && (
                      <form onSubmit={(event) => uploadPhoto(event, row)}>
                        <label>选择照片（最大 10 MB）<input type="file" name="photo" accept="image/png,image/jpeg,image/webp" required disabled={busy} /></label>
                        <button className={styles.primaryButton} disabled={busy} type="submit">保存照片</button>
                      </form>
                    )}
                    <button className={styles.secondaryButton} disabled={busy} type="button"
                      onClick={() => setPreview(preview?.id === row.id ? undefined : { id: row.id, failed: false })}>
                      {preview?.id === row.id ? "关闭照片" : "查看照片"}
                    </button>
                    {preview?.id === row.id && (preview.failed ? <p role="status">证照照片尚未上传或暂时无法读取。</p> :
                      <img src={"/api/admin/staff-credentials/" + row.id + "/photo"} alt="证照照片"
                        style={{ display: "block", maxWidth: "100%", maxHeight: 480, objectFit: "contain" }}
                        onError={() => setPreview((current) => current?.id === row.id ? { id: row.id, failed: true } : current)} />)}
                  </details>
                  <details className={styles.history}>
                    <summary>修改历史（{row.history.length}）</summary>
                    <ol>
                      {row.history.map((h) => (
                        <li key={h.version}>
                          第 {h.version} 版 · {h.action === "CREATED" ? "登记" : "修改"} ·{" "}
                          {h.issueDate} 至 {h.expiryDate} ·{" "}
                          {STAFF_CREDENTIAL_RESPONSIBLE_LABELS[h.responsibleRole]} · {h.byLabel} ·{" "}
                          {new Date(h.updatedAt).toLocaleString("zh-CN", {
                            timeZone: "Asia/Shanghai",
                            hour12: false,
                          })}
                        </li>
                      ))}
                    </ol>
                  </details>
                  </details>
                </article>
              ))}
              {!data.records.length ? <p className={styles.empty}>当前校区暂无资格材料。</p> : null}
            </div>
          </>
        ) : null}
      </section>
    </main>
  );
}
