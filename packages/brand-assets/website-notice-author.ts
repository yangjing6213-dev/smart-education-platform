export const classActivity = {
  templateCode: "CLASS_ACTIVITY",
  title: "班级活动",
  body: "班级近期有活动安排，请家长查看并留意相关时间。",
} as const;
export const authorStatuses = {
  DRAFT: "草稿",
  SUBMITTED: "待审核",
  RETURNED: "已退回",
  APPROVED: "待发布",
  PUBLISHED: "已发布",
  REVOKED: "已撤回",
} as const;
export type AuthoredNotice = {
  id: string;
  classRef: string;
  status: keyof typeof authorStatuses;
  version: number;
  updatedAt: string;
};
export type AuthorList = { classRefs: string[]; notices: AuthoredNotice[] };
export const noticeId = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(value);
export const noticeClass = (value: unknown): value is string =>
  typeof value === "string" &&
  value === value.trim() &&
  value.length > 0 &&
  value.length <= 80 &&
  !/[\p{Cc}\p{Cf}]/u.test(value);
export const noticeObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
export const noticeStamp = (v: unknown): v is string =>
  typeof v === "string" && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;

export function noticeClasses(data: unknown): string[] | null {
  return Array.isArray(data) && data.every(noticeClass) && new Set(data).size === data.length
    ? data
    : null;
}
export function authoredNotice(value: unknown): AuthoredNotice | null {
  if (
    !noticeObject(value) ||
    !noticeId(value.id) ||
    !noticeClass(value.classRef) ||
    typeof value.status !== "string" ||
    !Object.hasOwn(authorStatuses, value.status) ||
    !Number.isSafeInteger(value.version) ||
    Number(value.version) < 1 ||
    !noticeStamp(value.updatedAt)
  )
    return null;
  return {
    id: value.id,
    classRef: value.classRef,
    version: Number(value.version),
    status: value.status as AuthoredNotice["status"],
    updatedAt: value.updatedAt,
  };
}
export function authorList(data: unknown): AuthorList | null {
  if (!noticeObject(data) || !Array.isArray(data.notices)) return null;
  const classRefs = noticeClasses(data.classRefs);
  if (!classRefs) return null;
  const notices: AuthoredNotice[] = [];
  const allowed = new Set(classRefs);
  const ids = new Set<string>();
  for (const row of data.notices) {
    const notice = authoredNotice(row);
    if (!notice || !allowed.has(notice.classRef) || ids.has(notice.id)) return null;
    ids.add(notice.id);
    notices.push(notice);
  }
  return { classRefs, notices };
}
