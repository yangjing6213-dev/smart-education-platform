"use client";

import { File as FileIcon, Triangle } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  CAMPUS_FILE_PART_BYTES, campusFileHeadings, isCampusFileId, parseCampusFile,
  parseCampusFileEdit, parseCampusFileStart, type CampusFile, type CampusFileFolder,
} from "../../../../../../packages/contracts/src/campus-files";
import { StaffLibraryPanel } from "../staff-library-panel";
import styles from "./campus-files.module.css";

const fileSize = (size: number) =>
  size < 1024 ? size + " B" : size < 1048576 ? (size / 1024).toFixed(1) + " KB" : (size / 1048576).toFixed(1) + " MB";

export function CampusFilesPanel({ folder }: { folder: CampusFileFolder }) {
  const [publishing, setPublishing] = useState<boolean | null>(null);
  const [files, setFiles] = useState<CampusFile[] | null>(null);
  const [opened, setOpened] = useState<string>();
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const action = useRef<AbortController | null>(null);
  const fileCampus = useRef<string | null>(null);
  const uploadInput = useRef<HTMLInputElement>(null);
  const base = "/api/admin/content/files/" + folder;
  const publisherLabel = folder === "resources" ? "校区资源发布" : "培训指南发布";

  async function request(signal: AbortSignal, path = "", method = "GET", value?: unknown) {
    const part = value instanceof Blob;
    const headers: Record<string, string> = {};
    if (method !== "GET") {
      if (!fileCampus.current) throw new Error("请刷新后核对当前校区。");
      headers["x-file-campus"] = fileCampus.current;
    }
    if (value !== undefined) headers["content-type"] = part ? "application/octet-stream" : "application/json";
    const response = await fetch(base + path, {
      method, signal, headers, cache: "no-store", redirect: "error",
      ...(value === undefined ? {} : { body: part ? value : JSON.stringify(value) }),
    });
    const payload = await response.json();
    if (!response.ok) throw Object.assign(new Error(payload?.error?.message ?? "文件暂时无法处理，请重试。"), {
      status: response.status,
    });
    return payload.data;
  }

  async function run(operation: (signal: AbortSignal) => Promise<void>) {
    if (action.current) return;
    const controller = new AbortController();
    action.current = controller;
    setPending(true);
    setMessage("");
    try { await operation(controller.signal); }
    catch (error) {
      if (!controller.signal.aborted)
        setMessage(error instanceof Error ? error.message : "文件暂时无法处理，请重试。");
    } finally {
      if (action.current === controller) {
        action.current = null;
        if (!controller.signal.aborted) {
          setPending(false);
          setProgress(null);
        }
      }
    }
  }

  async function load(signal: AbortSignal) {
    const value = await request(signal);
    if (!isCampusFileId(value?.campusId) || !Array.isArray(value.files)) throw new Error("无法读取文件列表，请刷新。");
    const list = value.files.map(parseCampusFile) as (CampusFile | null)[];
    if (list.some(file => file === null)) throw new Error("无法读取文件列表，请刷新。");
    if (fileCampus.current !== value.campusId) {
      setOpened(undefined);
      setEditing(false);
    }
    fileCampus.current = value.campusId;
    setFiles(list.filter((file): file is CampusFile => file !== null));
  }

  useEffect(() => {
    void run(load);
    return () => {
      action.current?.abort();
      action.current = null;
    };
  }, [base]);

  async function upload(signal: AbortSignal, file: File, replacement?: CampusFile) {
    const draft = parseCampusFileStart({
      name: file.name, sizeBytes: file.size,
      ...(replacement ? { replace: { id: replacement.id, version: replacement.version } } : {}),
    });
    if (!draft) throw new Error("请选择非空文件，文件名最多 180 个字符。");
    setProgress(0);
    const { id } = await request(signal, "", "POST", draft);
    if (!isCampusFileId(id)) throw new Error("未取得上传回执，请刷新后重试。");
    try {
      for (let start = 0, part = 0; start < file.size; start += CAMPUS_FILE_PART_BYTES, part++) {
        const end = Math.min(file.size, start + CAMPUS_FILE_PART_BYTES);
        const body = file.slice(start, end);
        const path = "/" + id + "/parts/" + part;
        const receipt = await request(signal, path, "POST", body).catch(error => {
          if (signal.aborted || (!(error instanceof TypeError) && ![408, 502, 503, 504].includes(error?.status))) throw error;
          return request(signal, path, "POST", body);
        });
        if (receipt?.receivedBytes !== end) throw new Error("上传进度未确认，请重新上传。");
        setProgress(Math.floor(100 * (end / file.size)));
      }
      const finish = "/" + id + "/finish";
      const saved = parseCampusFile(await request(signal, finish, "POST").catch(error => {
        if (signal.aborted || (!(error instanceof TypeError) && ![408, 502, 503, 504].includes(error?.status))) throw error;
        return request(signal, finish, "POST");
      }));
      if (!saved || saved.id !== id || saved.sizeBytes !== file.size)
        throw new Error("保存结果未确认，请刷新文件列表。");
      setFiles(previous => [saved, ...(previous ?? []).filter(item => item.id !== replacement?.id && item.id !== id)]);
      setOpened(saved.id);
      setEditing(false);
      setMessage(replacement ? "文件内容已替换。" : "文件已上传。");
    } catch (error) {
      if (!signal.aborted) await request(signal, "/" + id + "/remove", "POST", { version: 1, draftOnly: true }).catch(() => {});
      throw error;
    }
  }

  function uploadNew() {
    const input = uploadInput.current;
    const file = input?.files?.[0];
    if (!input || !file) {
      setMessage("请先选择文件。");
      return;
    }
    void run(async signal => {
      await upload(signal, file);
      input.value = "";
    });
  }

  function saveDetails(event: FormEvent<HTMLFormElement>, file: CampusFile) {
    event.preventDefault();
    const inputs = new FormData(event.currentTarget);
    const draft = parseCampusFileEdit({ title: inputs.get("title"), description: inputs.get("description"), version: file.version });
    if (!draft) {
      setMessage("请填写文件名称，说明最多 500 个字符。");
      return;
    }
    void run(async signal => {
      const saved = parseCampusFile(await request(signal, "/" + file.id, "PATCH", draft));
      if (!saved || saved.id !== file.id || saved.version !== file.version + 1)
        throw new Error("修改结果未确认，请刷新文件列表。");
      setFiles(previous => previous?.map(item => item.id === saved.id ? saved : item) ?? null);
      setEditing(false);
      setMessage("文件信息已保存。");
    });
  }

  function deleteFile(file: CampusFile) {
    if (!window.confirm("删除「" + file.title + "」？删除后将无法恢复。")) return;
    void run(async signal => {
      const result = await request(signal, "/" + file.id + "/remove", "POST", { version: file.version });
      if (result?.deleted !== true) throw new Error("删除结果未确认，请刷新文件列表。");
      setFiles(previous => previous?.filter(item => item.id !== file.id) ?? null);
      setOpened(undefined);
      setEditing(false);
      setMessage("文件已删除。");
    });
  }

  return (
    <section id="campus-files" className={styles.page} aria-labelledby="campus-files-title">
      <header className={styles.heading} data-page-hero>
        <div>
          <h1 id="campus-files-title">{campusFileHeadings[folder]}</h1>
          <p>上传的文件仅供管理员使用。点击「{publisherLabel}」，选择文件、可见范围和有效期并确认发布，老师才能查看。</p>
        </div>
        <div className={styles.actions}>
          <button type="button" disabled={pending} onClick={() => void run(load)}>刷新文件</button>
          <button
            type="button"
            className={styles.primary}
            aria-expanded={!!publishing}
            aria-controls="staff-publications"
            onClick={() => setPublishing(!publishing)}
          >
            {publishing ? "收起发布区" : publisherLabel}
          </button>
        </div>
      </header>
      <div id="staff-publications" hidden={!publishing}>
        {publishing !== null && (
          <StaffLibraryPanel key={folder + ":" + fileCampus.current} files={files ?? []} kind={folder === "resources" ? "RESOURCE" : "GUIDE"} />
        )}
      </div>
      <div className={styles.upload} role="group" aria-label="上传文件">
        <label>
          <span>选择文件</span>
          <input ref={uploadInput} type="file" disabled={pending || files === null} />
        </label>
        <button data-action-kind="upload" className={styles.primary} type="button" onClick={uploadNew} disabled={pending || files === null}>
          上传文件
        </button>
      </div>
      {(message || progress !== null) && (
        <p className={styles.status} role="status">{progress === null ? message : "正在上传 " + progress + "%"}</p>
      )}
      {files === null && pending && <p role="status">正在读取文件…</p>}
      {files?.length === 0 && <p className={styles.empty}>当前校区暂无文件。</p>}
      {files?.map(file => {
        const visible = opened === file.id;
        const preview = base + "/" + file.id + "/file";
        const isText = file.name.toLowerCase().endsWith(".txt");
        return (
          <article className={styles.card} key={file.id}>
            <button
              className={styles.cardHeader} type="button" aria-expanded={visible} disabled={pending}
              aria-controls={"file-" + file.id}
              onClick={() => { setOpened(visible ? undefined : file.id); setEditing(false); }}
            >
              <FileIcon size={22} aria-hidden="true" />
              <span><strong>{file.title}</strong><small>{file.name === file.title ? "" : file.name + " · "}{fileSize(file.sizeBytes)}</small></span>
              <Triangle className={`tongxin-direction ${styles.chevron}`} data-direction="down" fill="currentColor" size={12} aria-hidden="true" />
            </button>
            {visible && (
              <div id={"file-" + file.id} className={styles.details}>
                {file.description && <p>{file.description}</p>}
                {file.mime.startsWith("image/")
                  ? <img className={styles.image} alt={file.title} src={preview} />
                  : file.mime === "application/pdf" || isText
                    ? <iframe className={styles.preview} title={"预览 " + file.title} src={isText ? base + "/" + file.id + "/text" : preview} />
                    : <p>此格式可下载后用本机应用打开。</p>}
                <div className={styles.actions}>
                  <a href={preview} download={file.name}>下载文件</a>
                  <button type="button" disabled={pending} onClick={() => setEditing(!editing)}>{editing ? "收起编辑" : "编辑文件"}</button>
                  <button data-action-kind="danger" className={styles.danger} type="button" disabled={pending} onClick={() => deleteFile(file)}>删除文件</button>
                </div>
                {editing && (
                  <div className={styles.edit}>
                    <form onSubmit={event => saveDetails(event, file)}>
                      <label>文件名称<input name="title" maxLength={180} required defaultValue={file.title} disabled={pending} /></label>
                      <label>文件说明<input name="description" maxLength={500} defaultValue={file.description} disabled={pending} /></label>
                      <button data-action-kind="confirm" className={styles.primary} type="submit" disabled={pending}>保存文件信息</button>
                    </form>
                    <form onSubmit={event => {
                      event.preventDefault();
                      const replace = new FormData(event.currentTarget).get("replacement");
                      if (replace instanceof File && window.confirm("用所选文件替换原文件内容？"))
                        void run(signal => upload(signal, replace, file));
                    }}>
                      <label>选择替换文件<input name="replacement" type="file" required disabled={pending} /></label>
                      <button type="submit" disabled={pending}>替换文件内容</button>
                    </form>
                  </div>
                )}
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}
