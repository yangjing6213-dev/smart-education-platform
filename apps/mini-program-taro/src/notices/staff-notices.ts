export const noticeLabels = {
  DRAFT: "草稿", SUBMITTED: "待审核", RETURNED: "已退回", APPROVED: "待发布",
  PUBLISHED: "已发布", REVOKED: "已撤回",
} as const;

export type ClassNotice = {
  id: string;
  classRef: string;
  status: keyof typeof noticeLabels;
  version: number;
  title: string;
  body: string;
  updatedAt: string;
};
type Post = (url: string, data: unknown) => Promise<unknown>;
const object = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const validClass = (v: unknown): v is string =>
  typeof v === "string" && v.trim() === v && v.length > 0 && v.length <= 80;
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

function parseDraft(value: unknown): ClassNotice {
  if (!object(value) || Object.keys(value).length !== 12 ||
      typeof value.id !== "string" || !idPattern.test(value.id) || !validClass(value.classRef) ||
      value.templateCode !== "CLASS_ACTIVITY" || value.target !== "CLASS" ||
      typeof value.status !== "string" || !Object.prototype.hasOwnProperty.call(noticeLabels, value.status) ||
      !Number.isSafeInteger(value.version) || Number(value.version) < 1 ||
      value.published !== (value.status === "PUBLISHED") || value.synthetic !== true ||
      typeof value.createdAt !== "string" || !Number.isFinite(Date.parse(value.createdAt)) ||
      typeof value.updatedAt !== "string" || !Number.isFinite(Date.parse(value.updatedAt)) ||
      typeof value.title !== "string" || !value.title.trim() || typeof value.body !== "string" || !value.body.trim())
    throw new Error("通知资料暂时无法核对。");
  return {
    id: value.id, classRef: value.classRef, title: value.title, body: value.body,
    version: Number(value.version), status: value.status as ClassNotice["status"], updatedAt: value.updatedAt,
  };
}

export async function loadDrafts(get: (url: string) => Promise<unknown>) {
  const [targets, notices] = await Promise.all([get("/staff/notices/targets"), get("/staff/notices")]);
  if (!object(targets) || Object.keys(targets).length !== 1 ||
      !Array.isArray(targets.classRefs) || !targets.classRefs.every(validClass) ||
      new Set(targets.classRefs).size !== targets.classRefs.length || !Array.isArray(notices))
    throw new Error("请刷新班级与通知。");
  const classRefs = targets.classRefs;
  const rows = notices.filter(row => object(row) && row.target === "CLASS" && "classRef" in row)
    .map(parseDraft).filter(row => classRefs.includes(row.classRef));
  if (new Set(rows.map(row => row.id)).size !== rows.length) throw new Error("通知重复，请刷新。");
  return { classRefs, rows };
}

export async function createDraft(post: Post, classes: readonly string[], classRef: string, draftId?: string) {
  if (!validClass(classRef) || !classes.includes(classRef)) throw new Error("请先选择班级。");
  if (draftId !== undefined && !idPattern.test(draftId)) throw new Error("提交编号无效。");
  const saved = parseDraft(await post("/staff/notices", { templateCode: "CLASS_ACTIVITY", classRef,
    ...(draftId ? { draftId } : {}) }));
  if (saved.classRef !== classRef || saved.status !== "DRAFT" || saved.version !== 1 || (draftId && saved.id !== draftId)) throw new Error("请刷新核对草稿。");
  return saved;
}

export async function submitDraft(post: Post, classes: readonly string[], draft: ClassNotice) {
  if (!classes.includes(draft.classRef) || !idPattern.test(draft.id) ||
      !Number.isSafeInteger(draft.version) || draft.version < 1 ||
      (draft.status !== "DRAFT" && draft.status !== "RETURNED")) throw new Error("请刷新核对草稿。");
  const saved = parseDraft(await post("/staff/notices/" + draft.id + "/submit", { version: draft.version }));
  if (saved.id !== draft.id || saved.classRef !== draft.classRef || saved.status !== "SUBMITTED" ||
      saved.version <= draft.version) throw new Error("请刷新核对提交状态。");
  return saved;
}
