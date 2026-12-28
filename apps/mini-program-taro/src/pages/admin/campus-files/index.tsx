import Taro, { useDidShow, useRouter } from "@tarojs/taro";
import { Button, Checkbox, CheckboxGroup, Input, Label, Picker, Text, Textarea, View } from "@tarojs/components";
import { useEffect, useRef, useState } from "react";
import {
  CAMPUS_FILE_PART_BYTES, isCampusFileFolder, isCampusFileId, parseCampusFile,
  parseCampusFileEdit, parseCampusFileStart, type CampusFile,
} from "../../../../../../packages/contracts/src/campus-files";
import { useOrganizationPageSession } from "../../../auth/runtime-session";
import { communityId } from "../../../community/client";
import { selectedCampus } from "../../../campus/current-campus";
import { hasRoleAccess } from "../../../auth/role-gate";
import "./index.css";

function readPart(filePath: string, position: number, length: number) {
  return new Promise<ArrayBuffer>((resolve, reject) =>
    Taro.getFileSystemManager().readFile({
      filePath, position, length,
      success: ({ data }) => typeof data === "string" ? reject(new Error("无法读取文件。")) : resolve(data),
      fail: () => reject(new Error("无法读取此文件，请重新选择。")),
    }),
  );
}

const documentTypes = ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx"] as const;
type DocumentType = typeof documentTypes[number];
const sizeLabel = (size: number) =>
  size < 1024 ? size + " B" : size < 1048576 ? (size / 1024).toFixed(1) + " KB" : (size / 1048576).toFixed(1) + " MB";

export default function CampusFilesPage() {
  const route = useRouter();
  const folder = isCampusFileFolder(route.params.folder) ? route.params.folder : "guides";
  const heading = folder === "guides" ? "教师培训指南" : "校区资源";
  const publishLabel = folder === "guides" ? "培训指南发布" : "校区资源发布";
  const base = "/admin/content/files/" + folder;
  const session = useOrganizationPageSession();
  const [files, setFiles] = useState<CampusFile[] | null>(null);
  const [fileIds, setFileIds] = useState<string[]>([]);
  const publicationIntent = useRef<{ payload: string; id: string }>();
  const [publishing, setPublishing] = useState(false);
  const [publication, setPublication] = useState({title: "", summary: "", body: "", expiresOn: "", classId: ""});
  const [classes, setClasses] = useState<{id:string; name:string}[]>([]);
  const [opened, setOpened] = useState<string>();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [text, setText] = useState<string>();
  const mounted = useRef(false);
  const working = useRef(false);
  const campus = useRef("");
  const owner = useRef("");
  const scope = useRef<{snapshot:typeof session.snapshot; selected?:string}>();
  const previewPath = useRef<string>();
  const isCurrent = () => mounted.current && scope.current?.snapshot === session.snapshot && scope.current?.selected === selectedCampus() && hasRoleAccess(session.snapshot, "ADMIN");
  const clearPreview = () => {
    if (previewPath.current) {
      Taro.getFileSystemManager().unlink({ filePath: previewPath.current, fail: () => {} });
      previewPath.current = undefined;
    }
  };

  async function run(task: () => Promise<void>) {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setMessage("");
    try { await task(); }
    catch (error) {
      if (mounted.current) setMessage(error instanceof Error ? error.message : "操作未完成，请重试。");
    } finally {
      working.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  async function load() {
    setFiles(null);
    const snapshot = await session.restore();
    if (!hasRoleAccess(snapshot, "ADMIN")) {
      if (mounted.current) setFiles(null);
      return;
    }
    scope.current = {snapshot:session.snapshot,selected:selectedCampus()};
    const [me, response] = await Promise.all([session.getAuthenticated("/me"),session.getAuthenticated(base)]);
    if (!isCurrent()) return;
    if (!me || typeof me !== "object" || !("actor_id" in me) || !isCampusFileId(me.actor_id)) throw new Error("无法核实账号，请重新登录。");
    const result = response as { campusId?: string; files?: unknown } | null;
    if (!isCampusFileId(result?.campusId) || !Array.isArray(result.files)) throw new Error("无法读取文件列表，请刷新。");
    if (campus.current !== result.campusId || owner.current !== me.actor_id) {
      clearPreview();
      setOpened(undefined);
      setEditing(false);
      setText(undefined);
      publicationIntent.current = undefined;
      setFileIds([]); setClasses([]); setPublishing(false);
      setPublication({title:"",summary:"",body:"",expiresOn:"",classId:""});
    }
    owner.current = me.actor_id; campus.current = result.campusId;
    const parsed = result.files.map(parseCampusFile);
    if (parsed.some(file => !file)) throw new Error("无法读取文件列表，请刷新。");
    if (isCurrent()) {
      const valid = parsed.filter((file): file is CampusFile => file !== null);
      setFiles(valid); setFileIds(ids => ids.filter(id => valid.some(file => file.id === id)));
    }
  }

  useEffect(() => {
    mounted.current = true;
    void Taro.setNavigationBarTitle({ title: heading });
    return () => {
      mounted.current = false;
      clearPreview();
    };
  }, [folder]);
  useDidShow(() => { void run(load); });

  function upload(replace?: CampusFile) {
    void run(async () => {
      const picked = await Taro.chooseMessageFile({ count: 1, type: "all" }).catch(error => {
        if (String(error?.errMsg).includes("cancel")) return null;
        throw new Error("无法打开文件选择器。");
      });
      const file = picked?.tempFiles[0];
      if (!file || !isCurrent()) return;
      const input = parseCampusFileStart({
        name: file.name, sizeBytes: file.size,
        ...(replace ? { replace: { id: replace.id, version: replace.version } } : {}),
      });
      if (!input) throw new Error("请选择非空文件，文件名最多 180 个字符。");
      const scope = campus.current;
      const startReceipt = await session.campusFileCommand(folder, scope, "", "POST", input) as { id?: string } | null;
      if (!isCampusFileId(startReceipt?.id)) throw new Error("未取得上传回执，请刷新后重试。");
      const id = startReceipt.id;
      try {
        for (let start = 0, part = 0; start < file.size; start += CAMPUS_FILE_PART_BYTES, part++) {
          if (!isCurrent()) throw new Error("当前页面已离开或机构已切换。");
          const length = Math.min(CAMPUS_FILE_PART_BYTES, file.size - start);
          const bytes = await readPart(file.path, start, length);
          const receipt = await session.postCampusFilePart(folder, scope, id, part, bytes).catch(error => {
            if (!isCurrent() || (error?.statusCode && ![408, 502, 503, 504].includes(error.statusCode))) throw error;
            return session.postCampusFilePart(folder, scope, id, part, bytes);
          }) as { receivedBytes?: number } | null;
          if (receipt?.receivedBytes !== start + length) throw new Error("上传进度未确认，请重新上传。");
          if (isCurrent()) setMessage("正在上传 " + Math.floor(100 * ((start + length) / file.size)) + "%");
        }
        const finish = "/" + id + "/finish";
        const saved = parseCampusFile(await session.campusFileCommand(folder, scope, finish, "POST").catch(error => {
          if (!isCurrent() || (error?.statusCode && ![408, 502, 503, 504].includes(error.statusCode))) throw error;
          return session.campusFileCommand(folder, scope, finish, "POST");
        }));
        if (!saved || saved.id !== id || saved.sizeBytes !== file.size)
          throw new Error("上传回执未确认，请刷新文件列表。");
        if (isCurrent()) {
          setFiles(previous => [saved, ...(previous ?? []).filter(item => item.id !== replace?.id && item.id !== id)]);
          setOpened(saved.id);
          setEditing(false);
          setText(undefined);
          setMessage(replace ? "文件内容已替换。" : "文件已上传。");
        }
      } catch (error) {
        if (isCurrent()) await session.campusFileCommand(folder, scope, "/" + id + "/remove", "POST", { version: 1, draftOnly: true }).catch(() => {});
        throw error;
      }
    });
  }

  function preview(file: CampusFile) {
    void run(async () => {
      clearPreview();
      setText(undefined);
      const ext = file.name.split(".").pop()?.toLowerCase();
      const documentType = documentTypes.find(type => type === ext) as DocumentType | undefined;
      const isText = ext === "txt";
      if (!file.mime.startsWith("image/") && !isText && !documentType)
        throw new Error("此格式暂不支持微信预览，可在网站下载后打开。");
      const path = await session.downloadCampusFile(folder, file.id, isText ? "text" : "file");
      previewPath.current = path;
      if (!isCurrent()) { clearPreview(); return; }
      if (file.mime.startsWith("image/")) await Taro.previewImage({ current: path, urls: [path] });
      else if (isText) {
        const data = await new Promise<string>((resolve, reject) =>
          Taro.getFileSystemManager().readFile({
            filePath: path, encoding: "utf8",
            success: ({ data }) => typeof data === "string" ? resolve(data) : reject(new Error("无法预览此文件。")),
            fail: () => reject(new Error("无法预览此文件。")),
          }),
        );
        if (isCurrent()) setText(data);
        clearPreview();
      } else await Taro.openDocument({ filePath: path, fileType: documentType, showMenu: false });
    });
  }

  function edit(file: CampusFile) {
    const input = parseCampusFileEdit({ title, description, version: file.version });
    if (!input) { setMessage("请填好文件名称和说明。"); return; }
    void run(async () => {
      const saved = parseCampusFile(await session.campusFileCommand(folder, campus.current, "/" + file.id, "PATCH", input));
      if (!saved || saved.id !== file.id || saved.version !== file.version + 1)
        throw new Error("修改回执未确认，请刷新文件列表。");
      if (!isCurrent()) return;
      setFiles(previous => previous?.map(item => item.id === saved.id ? saved : item) ?? null);
      setEditing(false);
      setMessage("文件信息已保存。");
    });
  }

  async function confirmRemove(file: CampusFile) {
    const decision = await Taro.showModal({ title: "删除文件", content: "删除后将无法恢复。", confirmColor: "#8a302b" });
    if (!decision.confirm || !isCurrent()) return;
    void run(async () => {
      const response = await session.campusFileCommand(folder, campus.current, "/" + file.id + "/remove", "POST", { version: file.version }) as { deleted?: boolean } | null;
      if (response?.deleted !== true) throw new Error("删除回执未确认，请刷新文件列表。");
      if (!isCurrent()) return;
      clearPreview();
      setFiles(previous => previous?.filter(item => item.id !== file.id) ?? null);
      setFileIds(ids => ids.filter(id => id !== file.id));
      setOpened(undefined);
      setMessage("文件已删除。");
    });
  }

  function selectPublication() {
    void run(async () => {
      if (publishing) { setPublishing(false); return; }
      const scope = selectedCampus(), snapshot = session.snapshot;
      const catalog = await session.getAuthenticated("/admin/library/items") as {classIds?: unknown; classNames?: unknown} | null;
      if (!isCurrent() || session.snapshot !== snapshot || selectedCampus() !== scope) return;
      // A class reference is a campus-local code, unlike a file UUID.
      const validClass = (value: unknown): value is string =>
        typeof value === "string" && value.length <= 80 && !!value.trim() && value.trim() === value;
      if (!catalog || !Array.isArray(catalog.classIds) || !catalog.classIds.every(validClass) ||
          new Set(catalog.classIds).size !== catalog.classIds.length ||
          (catalog.classNames !== undefined && (!Array.isArray(catalog.classNames) ||
            catalog.classNames.length !== catalog.classIds.length || !catalog.classNames.every(validClass))))
        throw new Error("无法确认可发布范围。");
      const names = Array.isArray(catalog.classNames) ? catalog.classNames : [];
      setClasses(catalog.classIds.map((id,index) => ({id, name: typeof names[index] === "string" ? names[index] : "班级 " + (index + 1)})));
      setPublishing(true);
    });
  }
  function publish() {
    void run(async () => {
      const scope = selectedCampus(), snapshot = session.snapshot, campusId = campus.current;
      const current = () => isCurrent() && session.snapshot === snapshot && selectedCampus() === scope && campus.current === campusId;
      const day = new Date(Date.now() + 28800000).toISOString().slice(0,10);
      if (!fileIds.length || fileIds.length > 12 || !fileIds.every(id => files?.some(f => f.id === id))) throw new Error("请选择 1 至 12 个当前校区文件。");
      const {title, summary, body, expiresOn, classId} = publication;
      if (!title.trim() || !summary.trim() || !body.trim() || expiresOn < day) throw new Error("请填写标题、摘要、正文，并选择有效的到期日期。");
      if (classId && !classes.some(c => c.id === classId)) throw new Error("请重新选择班级。");
      const audience = classId ? classes.find(c => c.id === classId)!.name : "全校区老师";
      const answer = await Taro.showModal({title:publishLabel,content:"确认将《" + title.trim() + "》和 " + fileIds.length + " 个文件发布给" + audience + "？"});
      if (!answer.confirm || !current()) return;
      const input = {
        kind:folder === "guides" ? "GUIDE" : "RESOURCE",title:title.trim(),summary:summary.trim(),body:body.trim(),
        category:heading, grade:"",subject:"",tags:[],scope:classId ? "CLASS" : "CAMPUS", classId:classId || null,expiresOn,fileIds,
      };
      const payload = JSON.stringify([campusId, input]);
      if (publicationIntent.current?.payload !== payload) publicationIntent.current = {payload, id:await communityId()};
      if (!current()) return;
      const saved = await session.postAuthenticated("/admin/library/items", {...input,publicationId:publicationIntent.current.id}) as {id?:unknown;version?:unknown} | null;
      if (!current()) return;
      if (!isCampusFileId(saved?.id) || saved?.version !== 1) throw new Error("发布回执未确认，请刷新后核对。");
      publicationIntent.current = undefined;
      setFileIds([]);setPublishing(false);setPublication({title:"",summary:"",body:"",expiresOn:"",classId:""});setMessage("资料已发布给所选范围的老师。");
    });
  }

  return (
    <View className="campus-files-page">
      <View className="campus-files-heading">
        <Text className="campus-files-title">{heading}</Text>
        <Button className="mini-refresh-button" disabled={busy} onClick={() => void run(load)}>刷新</Button>
      </View>
      {message && <Text className="campus-files-message">{message}</Text>}
      <View className="campus-files-upload">
        <Text>从微信聊天选择文件。上传后仅管理员可见，请在「{publishLabel}」中勾选文件、确认范围并发布给老师。</Text>
        <Button className="campus-files-primary mini-upload" disabled={busy || files === null} onClick={() => upload()}>上传文件</Button>
      </View>
      {!!files?.length && <View className="campus-files-upload">
        <Button className="mini-primary" disabled={busy} onClick={selectPublication}>{publishing ? "收起发布表单" : publishLabel}</Button>
        {publishing && <>
          <Text>选择要发布的文件（最多 12 个）</Text>
          <CheckboxGroup onChange={e=>setFileIds(e.detail.value.filter(id=>files.some(f=>f.id===id)))}>
            {files.map(f=><Label key={f.id} className="campus-files-meta"><Checkbox value={f.id} checked={fileIds.includes(f.id)}
              disabled={busy || (fileIds.length >= 12 && !fileIds.includes(f.id))}/>{f.title}{f.name !== f.title && " · " + f.name}</Label>)}
          </CheckboxGroup>
          <Input className="mini-field" ariaLabel="发布标题" placeholder="标题" maxlength={120} value={publication.title} disabled={busy} onInput={e=>setPublication({...publication,title:e.detail.value})}/>
          <Input className="mini-field" ariaLabel="发布摘要" placeholder="摘要" maxlength={500} value={publication.summary} disabled={busy} onInput={e=>setPublication({...publication,summary:e.detail.value})}/>
          <Textarea className="mini-field" ariaLabel="发布正文" placeholder="填写使用说明或正文" maxlength={8000} value={publication.body} disabled={busy} onInput={e=>setPublication({...publication,body:e.detail.value})}/>
          <Picker mode="selector" disabled={busy} range={["全校区老师",...classes.map(c=>c.name)]} value={classes.findIndex(c=>c.id===publication.classId)+1}
            onChange={e=>setPublication({...publication,classId:classes[Number(e.detail.value)-1]?.id ?? ""})}>
            <View className="mini-field">可见范围：{classes.find(c=>c.id===publication.classId)?.name ?? "全校区老师"}</View>
          </Picker>
          <Picker mode="date" disabled={busy} start={new Date(Date.now()+28800000).toISOString().slice(0,10)} value={publication.expiresOn}
            onChange={e=>setPublication({...publication,expiresOn:String(e.detail.value)})}><View className="mini-field">到期日期：{publication.expiresOn || "请选择"}</View></Picker>
          <Button className="mini-primary" disabled={busy || !fileIds.length || !publication.title.trim() || !publication.summary.trim() || !publication.body.trim() || !publication.expiresOn} onClick={publish}>{publishLabel}</Button>
        </>}
      </View>}
      {files?.length === 0 && <Text className="campus-files-message">当前校区暂无文件。</Text>}
      {files?.map(file => {
        const expanded = opened === file.id;
        return (
          <View className="campus-files-card" key={file.id}>
            <Button className="campus-files-card-toggle" disabled={busy} onClick={() => {
              clearPreview();
              setOpened(expanded ? undefined : file.id);
              setEditing(false);
              setText(undefined);
            }}>
              <Text className="campus-files-name">{file.title}</Text>
              <Text className="campus-files-meta">{file.name === file.title ? "" : file.name + " · "}{sizeLabel(file.sizeBytes)}</Text>
            </Button>
            {expanded && (
              <View className="campus-files-detail">
                {!!file.description && <Text>{file.description}</Text>}
                {text !== undefined && <Text className="campus-files-text" selectable>{text}</Text>}
                <View className="mini-action-grid">
                  <Button disabled={busy} onClick={() => preview(file)}>预览文件</Button>
                  <Button disabled={busy} onClick={() => { setTitle(file.title); setDescription(file.description); setEditing(!editing); }}>编辑文件</Button>
                </View>
                {editing && (
                  <View className="campus-files-detail">
                    <Text>文件名称</Text>
                    <Input value={title} maxlength={180} disabled={busy} onInput={e => setTitle(e.detail.value)} />
                    <Text>文件说明</Text>
                    <Input value={description} maxlength={500} disabled={busy} onInput={e => setDescription(e.detail.value)} />
                    <View className="mini-action-grid">
                      <Button className="mini-primary" disabled={busy} onClick={() => edit(file)}>保存文件信息</Button>
                      <Button className="mini-primary" disabled={busy} onClick={() => void Taro.showModal({
                        title: "替换文件内容", content: "选好替换文件并上传完成后会替换原内容。",
                      }).then(result => { if (result.confirm) upload(file); })}>替换文件内容</Button>
                    </View>
                  </View>
                )}
                <Button className="campus-files-danger mini-danger" disabled={busy} onClick={() => void confirmRemove(file)}>删除文件</Button>
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}
