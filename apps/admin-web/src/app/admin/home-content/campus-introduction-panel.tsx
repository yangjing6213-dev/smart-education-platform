"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { parseCampusIntroductionCommand, parseCampusIntroductionState, type CampusIntroductionState } from "../../../../../../packages/contracts/src/campus-content";
import type { CampusServiceInfo, CampusMediaRow } from "../../../../../../packages/contracts/src/campus-content";
import styles from "../content/content-panel.module.css";

const serviceFields = [
  ["grades", "服务年级", 80], ["schoolDays", "上课日安排", 160],
  ["holidays", "节假日安排", 160], ["fees", "费用及包含项目", 240],
  ["pickup", "接送范围与方式", 160], ["validThrough", "有效期至", 10],
] as const;

export function CampusIntroductionPanel({ media }: { media: readonly CampusMediaRow[] }) {
  const [state, setState] = useState<CampusIntroductionState>();
  const [description, setDescription] = useState("");
  const [service, setService] = useState<CampusServiceInfo>();
  const expired = service && service.validThrough < new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  const [photoId, setPhotoId] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const flight = useRef<AbortController | null>(null);
  const draft = state?.introduction;
  const photos = media.filter((row) => row.mime.startsWith("image/") && ["AVAILABLE", "PENDING", "REFERENCED"].includes(row.state));
  const selectedPhoto = photos.find((row) => row.id === photoId);
  const dirty = description !== draft?.description || photoId !== draft?.photoId ||
    serviceFields.some(([key]) => service?.[key] !== draft?.service?.[key]);

  async function request(action?: "SAVE" | "PUBLISH" | "UNPUBLISH") {
    if (flight.current) return;
    const body = action
      ? parseCampusIntroductionCommand({
          campusId: state?.campusId, version: draft?.version ?? 0, action,
          ...(action === "SAVE" ? { description: description.trim().normalize("NFC"), photoId, ...(service ? { service } : {}) } : { confirmed }),
        })
      : undefined;
    if (action && !body) {
      setMessage("请核对简介、照片和已勾选的托管服务信息。");
      return;
    }
    const operation = new AbortController();
    flight.current = operation;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/content/introductions", {
        method: body ? "POST" : "GET", cache: "no-store", signal: operation.signal,
        ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}),
      });
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) setState(undefined);
        throw new Error(response.status === 409
          ? "校区、版本或照片核对状态有变化。请刷新并核对后再操作。"
          : response.status === 401 || response.status === 403 ? "请登录有权限的校区管理员账号。" : "暂时无法读取或保存校区介绍。");
      }
      const data = parseCampusIntroductionState((await response.json()).data);
      if (!data) throw new Error("校区介绍响应格式不正确。");
      if (operation.signal.aborted) return;
      setState(data);
      setDescription(data.introduction?.description ?? "");
      setService(data.introduction?.service);
      setPhotoId(data.introduction?.photoId ?? "");
      setConfirmed(false);
      setMessage(action === "SAVE" ? "已保存草稿。" : action === "PUBLISH" ? "已发布校区介绍。" : action === "UNPUBLISH" ? "已撤下校区介绍。" : "");
    } catch (error) {
      if (!operation.signal.aborted) setMessage(error instanceof Error ? error.message : "暂时无法连接内容服务。");
    } finally {
      if (flight.current === operation) {
        flight.current = null;
        if (!operation.signal.aborted) setBusy(false);
      }
    }
  }

  useEffect(() => {
    void request();
    return () => {
      flight.current?.abort();
      flight.current = null;
    };
  }, []);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void request("SAVE");
  }

  return (
    <section className={styles.card} aria-labelledby="campus-introduction-heading" aria-busy={busy}>
      <div className={styles.row}>
        <h2 id="campus-introduction-heading">同芯校区介绍</h2>
        <button type="button" onClick={() => void request()} disabled={busy}>刷新介绍</button>
      </div>
      {message && <p role="status">{message}</p>}
      {state && (
        <>
          <p>{state.campusName} · {draft?.status === "PUBLISHED"
            ? draft.version === draft.publishedVersion ? "已发布" : "已发布，当前草稿有修改"
            : draft?.status === "UNPUBLISHED" ? "已撤下" : "待发布"}</p>
          <form className={styles.form} onSubmit={save}>
            <label>校区简介
              <textarea rows={4} maxLength={800} required value={description} disabled={busy}
                onChange={(event) => { setDescription(event.target.value); setConfirmed(false); }} />
            </label>
            <label><input type="checkbox" checked={!!service} disabled={busy} onChange={(event) => {
              setService(event.target.checked ? draft?.service ?? {
                grades: "", schoolDays: "", holidays: "", fees: "", pickup: "", validThrough: ""
              } : undefined);
              setConfirmed(false);
            }} />一并发布已核准的托管服务与费用</label>
            {service && serviceFields.map(([key, label, length]) => (
              <label key={key}>{label}
                <input type={key === "validThrough" ? "date" : "text"} maxLength={length}
                  value={service[key]} required disabled={busy} onChange={(event) => {
                    setService({ ...service, [key]: event.target.value });
                    setConfirmed(false);
                  }} />
              </label>
            ))}
            {expired && service.validThrough && <p role="status">服务资料已过期，请更新有效期后再发布。</p>}
            <label>校区照片
              <select value={photoId} required disabled={busy}
                onChange={(event) => { setPhotoId(event.target.value); setConfirmed(false); }}>
                <option value="">请选择校区照片</option>
                {photoId && !selectedPhoto && <option value={photoId} disabled>原照片暂不可用</option>}
                {photos.map((photo) => <option key={photo.id} value={photo.id}>
                  {photo.title}{photo.state === "PENDING" ? "（待核对）" : ""}
                </option>)}
              </select>
            </label>
            <a href="/admin/files">在展示文件管理中上传或核对照片</a>
            <div className={styles.actions}><button data-action-kind="primary" disabled={busy || !selectedPhoto || !description.trim()}>保存介绍草稿</button></div>
          </form>
          {draft && (
            <div className={styles.form}>
              <label><input type="checkbox" checked={confirmed} disabled={busy || dirty}
                onChange={(event) => setConfirmed(event.target.checked)} />已核对简介、照片及公开展示许可</label>
              <div className={styles.actions}>
                <button data-action-kind="primary" type="button" disabled={busy || dirty || expired || !confirmed || !selectedPhoto || selectedPhoto.state === "PENDING" || draft.version === draft.publishedVersion}
                  onClick={() => void request("PUBLISH")}>发布到首页</button>
                <button data-action-kind="danger" type="button" disabled={busy || dirty || !confirmed || draft.status !== "PUBLISHED"}
                  onClick={() => void request("UNPUBLISH")}>撤下介绍</button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
