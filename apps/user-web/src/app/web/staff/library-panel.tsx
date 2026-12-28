"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { StaffPage } from "./staff-page";
import { PublishedFilePreview } from "./published-file-preview";
import shared from "../parent/binding/parent-binding-panel.module.css";
import layout from "../parent/leave/leave-panel.module.css";
import {parseCampusLibraryAttachments,type CampusLibraryAttachment} from "../../../../../../packages/contracts/src/campus-content";

type Collection = "resources" | "guides";
type Item = {
  id: string;
  title: string;
  summary: string;
  fileNames?: string[];
  category: string;
  grade: string;
  subject: string;
  tags: string[];
  favorite: boolean;
  lastUsedAt: string | null;
  version: number;
};
type View = "全部" | "我的收藏" | "最近使用";
type PublishedFile = { id: string; fileName: string; mime: string; sizeBytes: number };
const libraryTitles = { resources: "校区资源", guides: "教师培训指南" };

async function request<T>(
  path: string,
  signal: AbortSignal,
  change?: Record<string, unknown>,
): Promise<T> {
  const response = await fetch(path, {
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
    ...(change
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(change),
        }
      : {}),
  });
  if (!response.ok) throw Object.assign(new Error(), { status: response.status });
  return (await response.json()).data as T;
}

export function StaffLibraryPanel({ collection }: { readonly collection: Collection }) {
  const resources = collection === "resources";
  const title = libraryTitles[collection];
  const endpoint = "/api-local/staff/library/" + collection;
  const [items, setItems] = useState<Item[]>([]);
  const [detail, setDetail] = useState<(Item & { body: string; files?: PublishedFile[];attachments?:CampusLibraryAttachment[];attachmentError?:string }) | null>(null);
  const [search, setSearch] = useState("");
  const [view, setView] = useState<View>("全部");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [loginNeeded, setLoginNeeded] = useState(false);
  const [notice, setNotice] = useState("");
  const pending = useRef<AbortController | null>(null);
  const run = useCallback(async (work: (signal: AbortSignal) => Promise<void>) => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError("");
    setLoginNeeded(false);
    setNotice("");
    try {
      await work(controller.signal);
    } catch (cause) {
      if (controller.signal.aborted) return;
      const status = cause instanceof Error && "status" in cause ? cause.status : 0;
      setItems([]);
      setDetail(null);
      setLoginNeeded(status === 401);
      setError(
        status === 401
          ? "请登录老师账号。"
          : status === 403
            ? "该账号没有查看权限。"
            : status === 409
              ? "内容已更新，请刷新后重试。"
              : "内容暂时无法读取，请刷新后重试。",
      );
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setBusy(false);
      }
    }
  }, []);
  const readList = useCallback(
    async (signal: AbortSignal) => {
      const data = await request<{ items: Item[] }>(endpoint, signal);
      if (!signal.aborted) {
        setItems(data.items);
        setDetail(null);
      }
    },
    [endpoint],
  );
  useEffect(() => {
    void run(readList);
    return () => {
      pending.current?.abort();
      pending.current = null;
    };
  }, [readList, run]);
  function openItem(item: Item) {
    void run(async (signal) => {
      const selectedItem = await request<Item & { body: string }>(endpoint + "/" + item.id, signal);
      let files: PublishedFile[] = [];
      let attachments:CampusLibraryAttachment[]=[],attachmentError="";
      try {
        files = (await request<{files: PublishedFile[]}>(endpoint + "/" + item.id + "/files", signal)).files;
      } catch (cause) {
        if (cause instanceof Error && "status" in cause && (cause.status === 401 || cause.status === 403)) throw cause;
        attachmentError = "已发布文件暂时无法读取，请重试。";
      }
      try {
        const result=await request<unknown>("/api-local/staff/content/library/"+item.id+"/attachments",signal),parsed=parseCampusLibraryAttachments(result);
        if(!parsed)throw new Error();
        attachments=parsed;
      } catch(cause) {
        const status=cause instanceof Error&&"status" in cause?cause.status:0;
        if(status===401||status===403)throw cause;
        attachmentError="附件暂时无法读取，请刷新资料后重试。";
      }
      if (!signal.aborted) setDetail({...selectedItem,files,attachments,attachmentError});
    });
  }
  function save(item: Item, action: "favorite" | "use") {
    void run(async (signal) => {
      await request(endpoint + "/" + item.id + "/" + action, signal, {
        version: item.version,
        ...(action === "favorite" ? { favorite: !item.favorite } : {}),
      });
      await readList(signal);
      if (!signal.aborted)
        setNotice(
          action === "use" ? "已记入最近使用。" : item.favorite ? "已取消收藏。" : "已收藏。",
        );
    });
  }
  const keyword = search.trim().toLocaleLowerCase();
  const visible = items.filter(
    (item) =>
      (view !== "我的收藏" || item.favorite) &&
      (view !== "最近使用" || item.lastUsedAt) &&
      (!keyword ||
        [item.title, item.summary, item.category, item.grade, item.subject, ...item.tags, ...(item.fileNames ?? [])]
          .join(" ")
          .toLocaleLowerCase()
          .includes(keyword)),
  );
  if (view === "最近使用")
    visible.sort((a, b) => (b.lastUsedAt ?? "").localeCompare(a.lastUsedAt ?? ""));
  return (
    <StaffPage active={collection} title={title}>
      <header data-page-hero><h1>{title}</h1><p>查看、搜索和收藏当前授权范围内的{title}。</p></header>
      <section
        className={shared.panel}
        aria-label={title + "目录"}
        aria-busy={busy}
        style={{ minWidth: 0, overflowWrap: "anywhere" }}
      >
        {error ? (
          <div role="alert" className={shared.stateCard}>
            <p>{error}</p>
            {loginNeeded && (
              <a
                href={"/web/login?next=/web/staff/" + collection}
                className={shared.primaryButton}
              >
                登录老师账号
              </a>
            )}
            <button
              type="button"
              className={shared.secondaryButton}
              onClick={() => void run(readList)}
            >
              刷新重试
            </button>
          </div>
        ) : (
          <>
            <div className={layout.fields}>
              <label>
                搜索
                <input
                  type="search"
                  disabled={busy}
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setDetail(null);
                  }}
                  placeholder="输入资料名称、文件名或关键词"
                />
              </label>
            </div>
            {!detail && (
              <button type="button" disabled={busy} className={shared.secondaryButton} onClick={() => void run(readList)}>
                刷新资料
              </button>
            )}
            {search && (
              <button
                type="button"
                disabled={busy}
                className={shared.secondaryButton}
                onClick={() => {
                  setSearch("");
                  setDetail(null);
                }}
              >
                清除筛选
              </button>
            )}
            {resources && (
              <div className={layout.actions} aria-label="资源列表">
                {(["全部", "我的收藏", "最近使用"] as const).map((option) => (
                  <button
                    type="button"
                    key={option}
                    disabled={busy}
                    aria-pressed={view === option}
                    className={
                      view === option ? shared.primaryButton : shared.secondaryButton
                    }
                    onClick={() => {
                      setView(option);
                      setDetail(null);
                    }}
                  >
                    {option}
                  </button>
                ))}
              </div>
            )}
            <p role="status" className={shared.status}>
              {busy ? "正在读取…" : notice}
            </p>
            {detail ? (
              <article className={shared.itemCard}>
                <h2>{detail.title}</h2>
                <p style={{ whiteSpace: "pre-wrap" }}>{detail.body}</p>
                {!!detail.files?.length && <section aria-label="已发布文件"><h3>已发布文件</h3>
                  <ul>{detail.files.map(file => {
                    const path = endpoint + "/" + detail.id + "/files/" + file.id;
                    return <li key={file.id}><strong>{file.fileName}</strong>
                      <PublishedFilePreview file={file} path={path} className={layout.actions} />
                    </li>;
                  })}</ul></section>}
                {detail.attachmentError?<p role="status">{detail.attachmentError}</p>:null}
                {detail.attachments?.length?<section aria-label="资料附件"><h3>附件</h3><ul>{detail.attachments.map(file=><li key={file.id}><a download href={"/api-local/staff/content/library/"+detail.id+"/media/"+file.id}>{file.title}（{(file.sizeBytes/1024).toFixed(1)}KB）</a></li>)}</ul></section>:null}
                <nav className="website-breadcrumb" aria-label="资料位置">
                  <ol><li><button type="button" onClick={() => setDetail(null)}>{title}</button></li>
                    <li aria-current="page"><span className="website-breadcrumb-separator" aria-hidden="true" />资料详情</li></ol>
                </nav>
              </article>
            ) : (
              <div className={shared.section}>
                {visible.map((item) => (
                  <article key={item.id} className={shared.itemCard}>
                    <h2>{item.title}</h2>
                    <p>{item.summary}</p>
                    {!!item.fileNames?.length && <p>文件 {item.fileNames.join("、")}</p>}
                    <p className={shared.muted}>
                      {[item.category, item.grade, item.subject, ...item.tags]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <div className={layout.actions}>
                      <button
                        type="button"
                        disabled={busy}
                        className={shared.primaryButton}
                        onClick={() => openItem(item)}
                      >
                        查看正文
                      </button>
                      {resources && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            aria-pressed={item.favorite}
                            className={shared.secondaryButton}
                            onClick={() => save(item, "favorite")}
                          >
                            {item.favorite ? "取消收藏" : "收藏"}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            className={shared.secondaryButton}
                            onClick={() => save(item, "use")}
                          >
                            记为最近使用
                          </button>
                        </>
                      )}
                    </div>
                  </article>
                ))}
                {!busy && !visible.length && (
                  <p role="status" className={shared.stateCard}>
                    {!items.length
                      ? "暂无可查看的" + title + "。管理员发布到你的校区或班级后，资料才会显示在这里。"
                      : "当前条件下没有匹配内容。"}
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </section>
    </StaffPage>
  );
}
