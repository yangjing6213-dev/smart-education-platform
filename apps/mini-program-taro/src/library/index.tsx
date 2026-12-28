import Taro, { useDidShow, useDidHide, useRouter } from "@tarojs/taro";
import { Button, Input, Text, Video, View } from "@tarojs/components";
import { useEffect, useRef, useState } from "react";
import { parseCampusLibraryAttachments } from "../../../../packages/contracts/src/campus-content";
import { isCampusFileId, isPublishedFileName, isPublishedFileNames } from "../../../../packages/contracts/src/campus-files";
import { useOrganizationPageSession } from "../auth/runtime-session";
import { hasRoleAccess } from "../auth/role-gate";
import { selectedCampus } from "../campus/current-campus";
import { StaffJobs } from "../components/staff-jobs";
import "./index.css";

type Item = { id: string; title: string; summary: string; fileNames?: string[] };
type File = { id: string; fileName: string; mime: string; sizeBytes: number; legacy?: boolean };
type Article = Item & { body: string; files: File[] };
const documents = ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx"] as const;
function item(value: unknown): value is Item {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<Item>;
  return isCampusFileId(row.id) && typeof row.title === "string" && typeof row.summary === "string" &&
    (row.fileNames === undefined || isPublishedFileNames(row.fileNames));
}
function attachment(value: unknown): value is File {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<File>;
  return (
    isCampusFileId(row.id) &&
    isPublishedFileName(row.fileName) &&
    typeof row.mime === "string" &&
    Number.isSafeInteger(row.sizeBytes) &&
    Number(row.sizeBytes) > 0
  );
}
export default function TeacherLibrary() {
  const collection = useRouter().params.collection === "guides" ? "guides" : "resources";
  const title = collection === "guides" ? "教师培训指南" : "校区资源";
  const base = "/staff/library/" + collection;
  const session = useOrganizationPageSession();
  const [items, setItems] = useState<Item[]>([]);
  const [detail, setDetail] = useState<Article>();
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState<{ text?: string; video?: string }>();
  const visible = useRef(false);
  const run = useRef(0);
  const locked = useRef(false);
  const scope = useRef<{ session: typeof session.snapshot; campus?: string }>();
  const temp = useRef("");
  const current = () =>
    visible.current &&
    scope.current?.session === session.snapshot &&
    scope.current?.campus === selectedCampus();
  function clearTemp() {
    if (temp.current)
      Taro.getFileSystemManager().unlink({ filePath: temp.current, fail: () => {} });
    temp.current = "";
  }
  function reset() {
    setItems([]);
    setDetail(undefined);
    setPreview(undefined);
    setSearch("");
  }
  async function action(task: (valid: () => boolean) => Promise<void>, restoring = false) {
    if (locked.current || !visible.current) return;
    locked.current = true;
    setBusy(true);
    setMessage("");
    const id = ++run.current;
    const valid = () => id === run.current && current();
    try {
      if (restoring) {
        const identity = await session.restore();
        if (!visible.current || id !== run.current) return;
        if (!hasRoleAccess(identity, "STAFF")) {
          reset();
          void Taro.redirectTo({ url: "/pages/auth/login/index" });
          return;
        }
        scope.current = { session: session.snapshot, campus: selectedCampus() };
      }
      if (!valid()) throw new Error();
      await task(valid);
    } catch (error) {
      if (visible.current && id === run.current) {
        if (
          !current() ||
          [401, 403].includes(Number((error as { statusCode?: number })?.statusCode))
        )
          reset();
        setMessage("无法读取此资料，请确认当前校区和查看权限后重试。");
      }
    } finally {
      if (id === run.current) {
        locked.current = false;
        setBusy(false);
      }
    }
  }
  function list() {
    void action(async (valid) => {
      const result = (await session.getAuthenticated(base)) as { items?: unknown[] } | null;
      if (!result || !Array.isArray(result.items) || !result.items.every(item)) throw new Error();
      if (valid()) {
        setItems(result.items);
        setDetail(undefined);
        setPreview(undefined);
        clearTemp();
      }
    }, true);
  }
  function show() {
    if (visible.current) return;
    visible.current = true;
    list();
  }
  function hide() {
    visible.current = false;
    scope.current = undefined;
    run.current++;
    locked.current = false;
    reset();
  }
  useEffect(() => {
    void Taro.setNavigationBarTitle({ title });
    show();
    return () => {
      hide();
      clearTemp();
    };
  }, [collection]);
  useDidShow(show);
  useDidHide(hide);
  function open(row: Item) {
    void action(async (valid) => {
      const legacyOffline = Symbol();
      const [article, linked, legacy] = await Promise.all([
        session.getAuthenticated(base + "/" + row.id),
        session.getAuthenticated(base + "/" + row.id + "/files"),
        session.getAuthenticated("/staff/content/library/" + row.id + "/attachments").catch((error: unknown) => {
          const status = Number((error as { statusCode?: number })?.statusCode);
          if (![502, 503, 504].includes(status)) throw error;
          return legacyOffline;
        }),
      ]);
      const files = (linked as { files?: unknown[] })?.files;
      const old = legacy === legacyOffline ? [] : parseCampusLibraryAttachments(legacy);
      if (
        !item(article) ||
        article.id !== row.id ||
        !("body" in article) ||
        typeof article.body !== "string" ||
        !Array.isArray(files) ||
        !files.every(attachment) ||
        !old
      )
        throw new Error();
      if (valid()) {
        if (legacy === legacyOffline) setMessage("部分附件暂时无法读取，请稍后刷新资料。");
        setDetail({
          ...article,
          body: article.body,
          files: [
            ...files,
            ...old.map((f) => ({
              id: f.id,
              fileName: f.title,
              mime: f.mime,
              sizeBytes: f.sizeBytes,
              legacy: true,
            })),
          ],
        });
        setPreview(undefined);
        clearTemp();
      }
    });
  }
  function readFile(article: Article, file: File, download: boolean) {
    void action(async (valid) => {
      const path = await session.downloadLibraryFile(
        collection,
        article.id,
        file.id,
        !!file.legacy,
      );
      if (!valid()) {
        Taro.getFileSystemManager().unlink({ filePath: path, fail: () => {} });
        return;
      }
      clearTemp();
      temp.current = path;
      setPreview(undefined);
      const extension = file.fileName.split(".").pop()?.toLowerCase();
      const doc =
        documents.find((type) => type === extension) ??
        (file.mime === "application/pdf" ? "pdf" : undefined);
      if (
        download &&
        ["windows", "mac"].includes(Taro.getSystemInfoSync().platform) &&
        Taro.canIUse("saveFileToDisk")
      ) {
        await Taro.saveFileToDisk({ filePath: path });
      } else if (download && file.mime.startsWith("image/"))
        await Taro.saveImageToPhotosAlbum({ filePath: path });
      else if (download && file.mime.startsWith("video/"))
        await Taro.saveVideoToPhotosAlbum({ filePath: path });
      else if (doc) {
        if (download) setMessage("文件已下载，打开后可在右上角菜单保存。");
        await Taro.openDocument({ filePath: path, fileType: doc, showMenu: download });
      } else if (file.mime.startsWith("image/"))
        await Taro.previewImage({ current: path, urls: [path] });
      else if (!download && file.mime.startsWith("video/")) setPreview({ video: path });
      else if (
        !download &&
        (file.mime.startsWith("text/") || extension === "txt") &&
        file.sizeBytes <= 1048576
      ) {
        const text = await new Promise<string>((resolve, reject) =>
          Taro.getFileSystemManager().readFile({
            filePath: path,
            encoding: "utf8",
            success: (r) => resolve(String(r.data)),
            fail: reject,
          }),
        );
        if (valid()) setPreview({ text });
      } else if (download) {
        await new Promise<void>((resolve, reject) =>
          Taro.getFileSystemManager().copyFile({
            srcPath: path,
            destPath: Taro.env.USER_DATA_PATH + "/tongxin-library-download",
            success: () => resolve(),
            fail: reject,
          }),
        );
        if (valid()) setMessage("原文件已保存到本机小程序文件空间。");
      } else setMessage("此格式暂不支持在线查看，请下载原文件。");
    });
  }
  const visibleItems = current()
    ? items.filter((i) =>
        [i.title, i.summary, ...(i.fileNames ?? [])].join(" ").toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
      )
    : [];
  const article = current() ? detail : undefined;
  return (
    <View className="library-page staff-surface">
      <StaffJobs />
      <View className="library-card">
        <Text className="library-title">{title}</Text>
        <Input
          className="library-input"
          value={search}
          ariaLabel="搜索资料"
          placeholder="输入标题、文件名或关键词"
          onInput={(e) => setSearch(e.detail.value)}
        />
        <Button className="mini-refresh-button" disabled={busy} onClick={list}>
          刷新资料
        </Button>
      </View>
      {message && <Text aria-live="polite">{message}</Text>}
      {article ? (
        <View className="library-card">
          <Text className="library-title">{article.title}</Text>
          <Text>{article.summary}</Text>
          <Text className="library-detail">{article.body}</Text>
          {article.files.map((file) => (
            <View key={String(!!file.legacy) + file.id} className="library-card">
              <Text>
                {file.fileName} · {Math.ceil(file.sizeBytes / 1024)} KB
              </Text>
              <View className="library-actions">
                <Button disabled={busy} onClick={() => readFile(article, file, false)}>
                  在线查看
                </Button>
                <Button disabled={busy} onClick={() => readFile(article, file, true)}>
                  下载文件
                </Button>
              </View>
            </View>
          ))}
          {preview?.text !== undefined && (
            <Text className="library-detail" selectable>
              {preview.text}
            </Text>
          )}
          {preview?.video && <Video src={preview.video} controls />}
          <Button
            disabled={busy}
            onClick={() => {
              setDetail(undefined);
              setPreview(undefined);
              clearTemp();
            }}
          >
            返回列表
          </Button>
        </View>
      ) : (
        visibleItems.map((row) => (
          <View className="library-card" key={row.id}>
            <Text className="library-title">{row.title}</Text>
            <Text>{row.summary}</Text>
            {!!row.fileNames?.length && <Text className="library-detail">文件 {row.fileNames.join("、")}</Text>}
            <Button disabled={busy} onClick={() => open(row)}>
              查看资料
            </Button>
          </View>
        ))
      )}
      {!article && !busy && !message && !visibleItems.length && (
        <Text>{search.trim() ? "没有匹配的资料，请更换关键词。" : "当前校区或班级暂无已发布的有效资料。文件上传后须由管理员发布给老师。"}</Text>
      )}
    </View>
  );
}
