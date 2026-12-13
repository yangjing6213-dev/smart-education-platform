"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  CAMPUS_MEDIA_STATE_LABELS,
  parseCampusActivityDraft,
  parseCampusActivityRow,
  parseCampusContentProjection,
  parseCampusMediaRow,
  parseCampusMediaMetadata,
  type CampusContentProjection,
  type CampusMediaRow,
  type CampusActivityRow,
  type CampusActivityDraft,
  type CampusMediaCommand,
} from "../../../../../../packages/contracts/src/campus-content";
import { statisticsToday } from "../../../../../../packages/contracts/src/campus-statistics";
import styles from "./content-panel.module.css";
import {GalleryPanel} from "./gallery-panel";
import { CampusIntroductionPanel } from "../home-content/campus-introduction-panel";
type Mode = "files" | "activities" | "publishing";
type Confirmation =
  | { kind: "media"; row: CampusMediaRow; action: CampusMediaCommand["action"] }
  | {
      kind: "activity";
      row: CampusActivityRow;
      action: "PUBLISH" | "UNPUBLISH";
    };
const labels = {
  APPROVE: "核对通过",
  ARCHIVE: "归档",
  REVOKE: "撤回",
  SOFT_DELETE: "软删除",
  RESTORE: "恢复待核对",
  PUBLISH: "发布",
  UNPUBLISH: "下架",
};
const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
class ContentFailure extends Error {}
function errorMessage(status: number) {
  return status === 401
    ? "登录已失效，请重新登录。"
    : status === 403
      ? "当前账号无权管理所选校区的内容。"
      : status === 409
        ? "内容、版本或引用已变化，请刷新后核对。"
        : status === 400
          ? "请核对填写内容和文件格式。"
          : status === 413
            ? "文件不能超过5MB。"
            : status === 404
              ? "内容不存在或服务尚未开通。"
              : "内容服务暂时无法连接，请检查网络后重试。";
}
export function ContentPanel({ mode, heading: customHeading, embedded = false }: { mode: Mode; heading?: string; embedded?: boolean }) {
  const pathname = usePathname() ?? (mode === "files" ? "/admin/resources" : "/admin/home-content");
  const [data, setData] = useState<CampusContentProjection | null>(null),
    [busy, setBusy] = useState(true),
    [message, setMessage] = useState("正在读取当前校区的内容…"),
    [requiresLogin, setRequiresLogin] = useState(false),
    [confirmation, setConfirmation] = useState<Confirmation | null>(null),
    [confirmed, setConfirmed] = useState(false),
    [edit, setEdit] = useState<CampusActivityDraft | null>(null),
    [dirty, setDirty] = useState(false),
    [mediaEdit, setMediaEdit] = useState<{
      id: string;
      version: number;
      title: string;
      expiresOn: string;
    } | null>(null),
    [file, setFile] = useState<File | null>(null),
    [title, setTitle] = useState(""),
    [expiry, setExpiry] = useState("");
  const mounted = useRef(false),
    flight = useRef(false),
    controller = useRef<AbortController | null>(null),
    downloads = useRef(new Set<string>()),
    fileInput = useRef<HTMLInputElement>(null);
  const current = (operation: AbortController) =>
    mounted.current &&
    controller.current === operation &&
    !operation.signal.aborted;
  const available =
    data?.media.filter(
      (m) =>
        (m.mime.startsWith("image/") || m.mime === "video/mp4") &&
        ["PENDING", "AVAILABLE", "REFERENCED"].includes(m.state),
    ) ?? [];
  function clearPrivate() {
    setData(null);
    setEdit(null);
    setDirty(false);
    setMediaEdit(null);
    setConfirmation(null);
    setConfirmed(false);
    setFile(null);
    setTitle("");
  }
  async function call(
    path = "",
    init: RequestInit = {},
    operation = controller.current,
  ) {
    const response = await fetch("/api/admin/content" + path, {
      ...init,
      cache: "no-store",
      signal: operation?.signal ?? null,
    });
    if (!response.ok) {
      if (response.status === 401 && operation && current(operation)) {
        clearPrivate();
        setRequiresLogin(true);
      }
      throw new ContentFailure(errorMessage(response.status));
    }
    return response;
  }
  async function load(note = "") {
    if (flight.current) return;
    flight.current = true;
    const operation = new AbortController();
    controller.current = operation;
    setBusy(true);
    setData(null);
    setMessage("正在读取…");
    try {
      const payload: unknown = await (await call("", {}, operation)).json(),
        parsed = parseCampusContentProjection(
          record(payload) ? payload.data : undefined,
        );
      if (!parsed) throw new ContentFailure("内容响应未能核对，请刷新重试。");
      if (current(operation)) {
        setData(parsed);
        setRequiresLogin(false);
        setMessage(note || "");
      }
    } catch (error) {
      if (current(operation))
        setMessage(
          error instanceof ContentFailure ? error.message : errorMessage(503),
        );
    } finally {
      if (controller.current === operation) flight.current = false;
      if (current(operation)) setBusy(false);
    }
  }
  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
      controller.current?.abort();
      flight.current = false;
      for (const url of downloads.current) URL.revokeObjectURL(url);
      downloads.current.clear();
    };
  }, []);
  async function write(
    path: string,
    value: unknown,
    kind: "media" | "activity",
    method = "POST",
    headers?: HeadersInit,
    body?: BodyInit,
    attachToActivity = false,
  ) {
    if (flight.current || !data) return;
    flight.current = true;
    const operation = new AbortController();
    controller.current = operation;
    setBusy(true);
    setMessage("正在保存…");
    let success = false;
    try {
      const response = await call(
          path,
          {
            method,
            headers: headers ?? { "content-type": "application/json" },
            body: body ?? JSON.stringify(value),
          },
          operation,
        ),
        payload: unknown = await response.json(),
        parsed =
          kind === "media"
            ? parseCampusMediaRow(record(payload) ? payload.data : undefined)
            : parseCampusActivityRow(
                record(payload) ? payload.data : undefined,
              );
      if (!parsed) throw new ContentFailure("保存响应未能核对，请刷新后确认。");
      if (current(operation)) {
        if (kind === "activity" && "draft" in parsed) {
          setEdit(mode === "activities" ? parsed.draft : null);
          setDirty(false);
        }
        if (attachToActivity && kind === "media" && "title" in parsed) {
          setEdit((draft) => draft ? { ...draft, images: [...draft.images, { id: parsed.id, alt: parsed.title }] } : null);
          setDirty(true);
        }
        setMediaEdit(null);
        setConfirmation(null);
        setConfirmed(false);
        if (body) {
          setFile(null);
          setTitle("");
          setExpiry("");
          if (fileInput.current) fileInput.current.value = "";
        }
        success = true;
      }
    } catch (error) {
      if (current(operation)) {
        setData(null);
        setConfirmation(null);
        setConfirmed(false);
        setMessage(
          error instanceof ContentFailure ? error.message : errorMessage(503),
        );
      }
    } finally {
      if (controller.current === operation) flight.current = false;
      if (current(operation)) setBusy(false);
    }
    if (success && current(operation))
      await load("已保存，已重新读取当前校区的内容。");
  }
  function choose(row: CampusActivityRow) {
    setEdit({ ...row.draft, images: row.draft.images.map((i) => ({ ...i })) });
    setDirty(false);
  }
  function newActivity() {
    const day = statisticsToday();
    setEdit({
      id: crypto.randomUUID(),
      version: 0,
      title: "",
      summary: "",
      body: "",
      startDate: day,
      endDate: day,
      location: "",
      images: [],
      privateNotes: "",
    });
    setDirty(false);
  }
  function update<K extends keyof CampusActivityDraft>(
    key: K,
    value: CampusActivityDraft[K],
  ) {
    setEdit((current) => (current ? { ...current, [key]: value } : null));
    setDirty(true);
  }
  async function upload(event: FormEvent) {
    event.preventDefault();
    if (!file || !title.trim()) return;
    if (
      file.size < 1 ||
      file.size > 5242880 ||
      !["image/png", "image/jpeg", "image/webp", "application/pdf"].includes(
        file.type,
      )
    ) {
      setMessage("请选择不超过5MB的PNG、JPEG、静态WebP或PDF文件。");
      return;
    }
    await write(
      "/media",
      null,
      "media",
      "POST",
      {
        "content-type": file.type,
        "x-content-metadata": encodeURIComponent(
          JSON.stringify({
            id: crypto.randomUUID(),
            title: title.trim().normalize("NFC"),
            expiresOn: expiry || null,
          }),
        ),
      },
      file,
    );
  }
  async function attachActivityMedia(photo: File) {
    if (!edit || edit.images.length >= 8) return;
    if (!["image/png", "image/jpeg", "image/webp", "video/mp4"].includes(photo.type) || photo.size < 1 || photo.size > 5242880) {
      setMessage("请选择不超过 5 MB 的 PNG、JPEG、静态 WebP 或 MP4。");
      return;
    }
    if (photo.type === "video/mp4" && edit.images.some(item => data?.media.find(row => row.id === item.id)?.mime === "video/mp4")) {
      setMessage("一条动态可添加一个视频。");
      return;
    }
    const title = photo.name.replace(/\.[^.]+$/u, "").trim().normalize("NFC").slice(0, 120) || "学园动态素材";
    await write("/media", null, "media", "POST", {
      "content-type": photo.type,
      "x-content-metadata": encodeURIComponent(JSON.stringify({ id: crypto.randomUUID(), title, expiresOn: null })),
    }, photo, true);
  }
  function saveActivity(event: FormEvent) {
    event.preventDefault();
    const parsed = parseCampusActivityDraft(edit);
    if (!parsed) {
      setMessage("请核对活动标题、日期、内容及图片说明；内容不能含HTML。");
      return;
    }
    void write("/activities", parsed, "activity");
  }
  function ask(value: Confirmation) {
    setConfirmation(value);
    setConfirmed(false);
  }
  async function confirm() {
    if (!confirmation || !confirmed) return;
    await write(
      "/" +
        (confirmation.kind === "media" ? "media" : "activities") +
        "/" +
        confirmation.row.id +
        "/command",
      {
        version: confirmation.row.version,
        action: confirmation.action,
        confirmed: true,
      },
      confirmation.kind,
    );
  }
  async function download(row: CampusMediaRow) {
    if (flight.current || !data) return;
    flight.current = true;
    const operation = new AbortController();
    controller.current = operation;
    setBusy(true);
    setMessage("正在读取文件…");
    try {
      const response = await call("/media/" + row.id + "/file", {}, operation),
        blob = await response.blob();
      if (blob.size < 1 || blob.size > 5242880 || blob.type !== row.mime)
        throw new ContentFailure("文件响应未能核对，请重试。");
      if (!current(operation)) return;
      const url = URL.createObjectURL(blob);
      downloads.current.add(url);
      const link = document.createElement("a");
      link.href = url;
      link.download =
        row.id +
        "." +
        (row.mime === "application/pdf"
          ? "pdf"
          : row.mime === "image/jpeg"
            ? "jpg"
            : row.mime === "image/webp"
              ? "webp"
              : row.mime === "video/mp4" ? "mp4" : "png");
      link.click();
      setTimeout(() => {
        URL.revokeObjectURL(url);
        downloads.current.delete(url);
      }, 1000);
      setMessage("文件已交由浏览器下载。");
    } catch (error) {
      if (current(operation))
        setMessage(
          error instanceof ContentFailure ? error.message : errorMessage(503),
        );
    } finally {
      if (controller.current === operation) flight.current = false;
      if (current(operation)) setBusy(false);
    }
  }
  const heading = customHeading ?? (mode === "files" ? "文件与引用管理" : mode === "activities" ? "学园动态" : "发布与下架");
  const Container = embedded ? "section" : "div";
  return (
    <Container className={styles.page} data-campus-content={mode} aria-busy={busy}>
      <header className={styles.header} data-page-hero={!embedded || undefined}>
        {embedded ? <h2>{heading}</h2> : <h1>{heading}</h1>}
        <p>
          {mode === "files"
            ? "管理当前校区的图片与文件，核对用途后再使用。"
            : mode === "activities"
              ? "保存活动草稿，确认后再向家长和访客公开。"
              : "核对当前校区的公开版本，单独确认发布或下架。"}
        </p>
      </header>
      <div className={styles.toolbar}>
        <p role="status" aria-live="polite">
          {message}
        </p>
        <button
          type="button"
          disabled={busy || dirty}
          onClick={() => void load()}
        >
          刷新内容
        </button>
      </div>
      {requiresLogin ? (
        <a className={styles.login} href={"/admin/login?next=" + encodeURIComponent(pathname)}>
          前往管理端登录
        </a>
      ) : null}
      {confirmation ? (
        <section className={styles.confirm} role="region" aria-label="核对操作">
          <h2>
            确认{labels[confirmation.action]}：
            {confirmation.kind === "media"
              ? confirmation.row.title
              : confirmation.row.draft.title}
          </h2>
          <p>
            当前记录版本 {confirmation.row.version}。
            {confirmation.kind === "media"
              ? confirmation.action === "APPROVE"
                ? "请核实内容及使用授权。核对通过的图片可以被已发布内容公开引用；PDF保持私有。"
                : "归档、撤回或软删除前，需要在相应内容中解除所有引用；恢复后仍需重新核对。"
              : "发布使用当前保存的草稿。下架后访客不再看到这项活动，草稿和历史版本会保留。"}
          </p>
          {confirmation.kind === "activity" &&
          confirmation.action === "PUBLISH" ? (
            <div className={styles.preview}>
              <h3>{confirmation.row.draft.title}</h3>
              <p>{confirmation.row.draft.summary}</p>
              <p>{confirmation.row.draft.body}</p>
              <p>
                {confirmation.row.draft.startDate} 至{" "}
                {confirmation.row.draft.endDate} ·{" "}
                {confirmation.row.draft.location}
              </p>
              <p>照片与视频 {confirmation.row.draft.images.length} 个</p>
            </div>
          ) : null}
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={confirmed}
              disabled={busy}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            我已核对本次操作及内容使用范围
          </label>
          <div className={styles.actions}>
            <button data-action-kind={["ARCHIVE", "REVOKE", "SOFT_DELETE", "UNPUBLISH"].includes(confirmation.action) ? "destructive" : "primary"}
              type="button"
              disabled={busy || !confirmed}
              onClick={() => void confirm()}
            >
              确认{labels[confirmation.action]}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmation(null)}
            >
              取消操作
            </button>
          </div>
        </section>
      ) : null}
      {data && mode === "files" ? (
        <>
          <section className={styles.card}>
            <h2>上传素材</h2>
            <p>
              PNG、JPEG、静态WebP或PDF，每份最多5MB。每校区最多200份、100MB，软删除的保留文件也计入容量。
            </p>
            <form className={styles.form} onSubmit={(e) => void upload(e)}>
              <label>
                素材名称
                <input
                  required
                  maxLength={120}
                  value={title}
                  disabled={busy}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <label>
                文件
                <input
                  ref={fileInput}
                  type="file"
                  required
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  disabled={busy}
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              </label>
              <label>
                有效期（选填）
                <input
                  type="date"
                  value={expiry}
                  disabled={busy}
                  onChange={(e) => setExpiry(e.target.value)}
                />
              </label>
              <button data-action-kind="upload" type="submit" disabled={busy || !file || !title.trim()}>
                上传并保存
              </button>
            </form>
          </section>
          <section className={styles.list} aria-label="展示文件">
            <h2>素材 {data.media.length} / 200</h2>
            {data.media.length === 0 ? (
              <p>当前校区还没有上传素材。</p>
            ) : (
              data.media.map((row) => (
                <article
                  key={row.id}
                  className={styles.card}
                  data-media-id={row.id}
                >
                  <div className={styles.row}>
                    <h3>{row.title}</h3>
                    <span>
                      {CAMPUS_MEDIA_STATE_LABELS[row.state]} · v{row.version}
                    </span>
                  </div>
                  <p>
                    {row.mime} · {(row.sizeBytes / 1024).toFixed(1)}KB ·{" "}
                    {row.expiresOn ? "有效至 " + row.expiresOn : "未设置有效期"}
                  </p>
                  {row.references.length ? (
                    <ul>
                      {row.references.map((ref) => (
                        <li key={ref.kind + ref.id}>
                          <a
                            href={
                              ref.kind === "ACTIVITY" || ref.kind === "CAROUSEL"
                                ? "/admin/activities"
                                : ref.kind === "TEACHER_INTRO"
                                  ? "/admin/public-teachers"
                                  : "/admin/guides"
                            }
                          >
                            {ref.title}
                          </a>{" "}
                          · v{ref.version} ·{" "}
                          {ref.usage
                            .map((u) =>
                              u === "DRAFT" ? "草稿引用" : "公开引用",
                            )
                            .join("、")}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>当前没有内容引用此素材。</p>
                  )}
                  <div className={styles.actions}>
                    <button
                      disabled={busy || row.state === "DELETED"}
                      type="button"
                      onClick={() => void download(row)}
                    >
                      下载文件
                    </button>
                    <button
                      disabled={busy || row.state === "DELETED"}
                      type="button"
                      onClick={() =>
                        setMediaEdit({
                          id: row.id,
                          version: row.version,
                          title: row.title,
                          expiresOn: row.expiresOn ?? "",
                        })
                      }
                    >
                      编辑名称与有效期
                    </button>
                    {row.state === "PENDING" ? (
                      <button data-action-kind="primary"
                        disabled={busy}
                        type="button"
                        onClick={() =>
                          ask({ kind: "media", row, action: "APPROVE" })
                        }
                      >
                        核对通过
                      </button>
                    ) : null}
                    {["ARCHIVED", "REVOKED", "DELETED"].includes(row.state) ? (
                      <button
                        disabled={busy}
                        type="button"
                        onClick={() =>
                          ask({ kind: "media", row, action: "RESTORE" })
                        }
                      >
                        恢复待核对
                      </button>
                    ) : (
                      <>
                        <button data-action-kind="danger"
                          disabled={busy || !!row.references.length}
                          type="button"
                          onClick={() =>
                            ask({ kind: "media", row, action: "ARCHIVE" })
                          }
                        >
                          归档
                        </button>
                        <button data-action-kind="danger"
                          disabled={busy || !!row.references.length}
                          type="button"
                          onClick={() =>
                            ask({ kind: "media", row, action: "REVOKE" })
                          }
                        >
                          撤回
                        </button>
                      </>
                    )}
                    {row.state !== "DELETED" ? (
                      <button data-action-kind="danger"
                        disabled={busy || !!row.references.length}
                        type="button"
                        onClick={() =>
                          ask({ kind: "media", row, action: "SOFT_DELETE" })
                        }
                      >
                        软删除
                      </button>
                    ) : null}
                  </div>
                  {mediaEdit?.id === row.id ? (
                    <form
                      className={styles.form}
                      onSubmit={(event) => {
                        event.preventDefault();
                        const parsed = parseCampusMediaMetadata({
                          version: mediaEdit.version,
                          title: mediaEdit.title.trim().normalize("NFC"),
                          expiresOn: mediaEdit.expiresOn || null,
                          confirmed: true,
                        });
                        if (!parsed) {
                          setMessage("请核对名称和有效期。");
                          return;
                        }
                        void write(
                          "/media/" + row.id,
                          parsed,
                          "media",
                          "PATCH",
                        );
                      }}
                    >
                      <label>
                        素材名称
                        <input
                          required
                          maxLength={120}
                          value={mediaEdit.title}
                          onChange={(e) =>
                            setMediaEdit({
                              ...mediaEdit,
                              title: e.target.value,
                            })
                          }
                          disabled={busy}
                        />
                      </label>
                      <label>
                        有效期
                        <input
                          type="date"
                          value={mediaEdit.expiresOn}
                          onChange={(e) =>
                            setMediaEdit({
                              ...mediaEdit,
                              expiresOn: e.target.value,
                            })
                          }
                          disabled={busy}
                        />
                      </label>
                      <button type="submit" disabled={busy}>
                        确认保存
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setMediaEdit(null)}
                      >
                        取消编辑
                      </button>
                    </form>
                  ) : null}
                </article>
              ))
            )}
          </section>
        </>
      ) : null}
      {data && mode !== "files" ? (
        <>
          <GalleryPanel media={data.media}/>
          <CampusIntroductionPanel media={data.media} />
          <section className={styles.list} aria-label="校区活动">
            <div className={styles.row}>
              <h2>学园动态</h2>
              {mode === "activities" ? (
                <button data-action-kind="create"
                  type="button"
                  disabled={busy || dirty}
                  onClick={newActivity}
                >
                  新建活动
                </button>
              ) : (
                <a className="workspace-button" href="/admin/activities">编辑活动</a>
              )}
            </div>
            {data.activities.length === 0 ? (
              <p>当前校区还没有活动。先保存草稿，再确认发布。</p>
            ) : (
              data.activities.map((row) => (
                <article
                  className={styles.card}
                  data-activity-id={row.id}
                  key={row.id}
                >
                  <div className={styles.row}>
                    <h3>{row.draft.title}</h3>
                    <span>
                      {row.status === "PUBLISHED"
                        ? "已发布"
                        : row.status === "UNPUBLISHED"
                          ? "已下架"
                          : "草稿"}{" "}
                      · v{row.version}
                    </span>
                  </div>
                  <p>
                    {row.draft.startDate} 至 {row.draft.endDate} ·{" "}
                    {row.draft.location || "未填写地点"}
                  </p>
                  <p>{row.draft.summary}</p>
                  <p>
                    {row.status === "PUBLISHED" && row.published
                      ? "当前公开版本 v" +
                        row.published.version +
                        (row.version > row.published.version
                          ? "，草稿有尚未发布的修改。"
                          : "。")
                      : "当前未向访客公开。"}
                  </p>
                  <div className={styles.actions}>
                    {mode === "activities" ? (
                      <button
                        disabled={busy || dirty}
                        type="button"
                        onClick={() => choose(row)}
                      >
                        编辑草稿
                      </button>
                    ) : null}
                    <button data-action-kind="primary"
                      disabled={
                        busy ||
                        dirty ||
                        (row.status === "PUBLISHED" &&
                          row.published?.version === row.version)
                      }
                      type="button"
                      onClick={() =>
                        ask({ kind: "activity", row, action: "PUBLISH" })
                      }
                    >
                      核对并发布
                    </button>
                    {row.status === "PUBLISHED" ? (
                      <button data-action-kind="danger"
                        disabled={busy || dirty}
                        type="button"
                        onClick={() =>
                          ask({ kind: "activity", row, action: "UNPUBLISH" })
                        }
                      >
                        下架
                      </button>
                    ) : null}
                  </div>
                </article>
              ))
            )}
          </section>
          {mode === "activities" && edit ? (
            <section className={styles.card} aria-label="编辑活动草稿">
              <h2>
                {edit.version === 0 ? "新活动" : "活动草稿 v" + edit.version}
              </h2>
              <p>
                保存草稿不会自动更改公开内容；如需更新首页，请保存后核对并发布。
              </p>
              <form className={styles.form} onSubmit={saveActivity}>
                <label>
                  活动标题
                  <input
                    value={edit.title}
                    maxLength={120}
                    required
                    disabled={busy}
                    onChange={(e) => update("title", e.target.value)}
                  />
                </label>
                <div className={styles.columns}>
                  <label>
                    开始日期
                    <input
                      type="date"
                      required
                      value={edit.startDate}
                      disabled={busy}
                      onChange={(e) => update("startDate", e.target.value)}
                    />
                  </label>
                  <label>
                    结束日期
                    <input
                      type="date"
                      required
                      value={edit.endDate}
                      disabled={busy}
                      onChange={(e) => update("endDate", e.target.value)}
                    />
                  </label>
                </div>
                <label>
                  地点
                  <input
                    maxLength={120}
                    value={edit.location}
                    disabled={busy}
                    onChange={(e) => update("location", e.target.value)}
                  />
                </label>
                <label>
                  活动简介
                  <textarea
                    maxLength={500}
                    rows={3}
                    value={edit.summary}
                    disabled={busy}
                    onChange={(e) => update("summary", e.target.value)}
                  />
                </label>
                <label>
                  活动正文
                  <textarea
                    maxLength={5000}
                    rows={7}
                    value={edit.body}
                    disabled={busy}
                    onChange={(e) => update("body", e.target.value)}
                  />
                </label>
                <fieldset disabled={busy}>

                  <legend>照片和视频</legend>
                  <p>最多 8 个素材，其中视频最多 1 个。每个素材不超过 5 MB。发布前需核对公开使用授权。</p>
                  <label>
                    上传照片或 MP4 视频
                    <input type="file" accept="image/png,image/jpeg,image/webp,video/mp4" disabled={edit.images.length >= 8 || busy} onChange={(event) => {
                      const selected = event.currentTarget.files?.[0];
                      event.currentTarget.value = "";
                      if (selected) void attachActivityMedia(selected);
                    }} />
                  </label>
                  {edit.images.map((image, index) => (
                    <div key={image.id} className={styles.imageRow}>
                      <label>
                        第{index + 1}项素材说明
                        <input
                          maxLength={120}
                          required
                          value={image.alt}
                          onChange={(e) =>
                            update(
                              "images",
                              edit.images.map((item, i) =>
                                i === index
                                  ? { ...item, alt: e.target.value }
                                  : item,
                              ),
                            )
                          }
                        />
                      </label>
                      <span>
                        {data.media.find((m) => m.id === image.id)?.title ??
                          "素材暂不可用"}
                      </span>
                      <button data-action-kind="danger"
                        type="button"
                        onClick={() =>
                          update(
                            "images",
                            edit.images.filter((_, i) => i !== index),
                          )
                        }
                      >
                        移除素材
                      </button>
                    </div>
                  ))}
                  <label>
                    选择已上传素材
                    <select
                      value=""
                      disabled={edit.images.length >= 8}
                      onChange={(e) => {
                        const row = data.media.find(
                          (m) => m.id === e.target.value,
                        );
                        if (row)
                          update("images", [
                            ...edit.images,
                            { id: row.id, alt: row.title },
                          ]);
                      }}
                    >
                      <option value="">选择素材</option>
                      {available
                        .filter(m => !edit.images.some(i => i.id === m.id) &&
                          (m.mime !== "video/mp4" || !edit.images.some(i => data.media.find(row => row.id === i.id)?.mime === "video/mp4")))
                        .map((m) => (
                          <option value={m.id} key={m.id}>
                            {m.title} · {CAMPUS_MEDIA_STATE_LABELS[m.state]}
                          </option>
                        ))}
                    </select>
                  </label>
                  <a className="workspace-button" href="/admin/files">管理展示文件</a>
                </fieldset>
                <label>
                  内部备注（不会公开）
                  <textarea
                    maxLength={500}
                    rows={2}
                    value={edit.privateNotes}
                    disabled={busy}
                    onChange={(e) => update("privateNotes", e.target.value)}
                  />
                </label>
                <div className={styles.actions}>
                  <button type="submit" disabled={busy}>
                    保存草稿
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setEdit(null);
                      setDirty(false);
                    }}
                  >
                    取消编辑
                  </button>
                </div>
              </form>
            </section>
          ) : null}
        </>
      ) : null}
    </Container>
  );
}
