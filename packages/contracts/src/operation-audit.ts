export const OPERATION_AUDIT_SOURCES = {
  ADMIN_OPERATIONS: "授权、隐私与老师支持",
  ACCOUNT: "账号与会话安全",
  DIRECTORY: "校区与人员",
  COMMUNITY: "教师介绍与家长评价",
  CONTENT: "素材、活动与首页动态",
  PICKUP: "接送异常",
  SUPPLY: "物资申请",
  CREDENTIAL: "老师资格证照",
  MEAL: "餐食发布",
  BINDING: "监护关系",
  GROWTH: "成长记录",
  DAILY: "老师日报",
  CLASS_MONTHLY: "班级月度总结",
  CHILD_MONTHLY: "孩子月报",
  FEES: "费用",
  TRANSFER: "转班",
  INSTITUTION: "学园内容发布",
} as const;
export const OPERATION_AUDIT_ACTIONS = {
  CONSENT_GRANTED:"家长记录授权",CONSENT_REVOKED:"家长撤回授权",CONSENT_REVIEWED:"人工复核授权",CONSENT_HOLD_RECORDED:"记录留存复核",
  PRIVACY_SUBMITTED:"提交隐私申请",PRIVACY_ACCEPTED:"受理隐私申请",PRIVACY_RESPONDED:"反馈隐私申请",PRIVACY_WITHDRAWN:"撤回隐私申请",
  STAFF_OPERATION_CREATED:"创建老师支持记录",STAFF_OPERATION_REVIEWED:"核对工作材料",STAFF_OPERATION_NEEDS_FOLLOW_UP:"工作材料需跟进",STAFF_OPERATION_CONFIRMED:"人工确认工作回顾",STAFF_OPERATION_FOLLOW_UP:"工作回顾需跟进",STAFF_OPERATION_CONTACTED:"沟通招聘线索",STAFF_OPERATION_INTERVIEW_SCHEDULED:"安排招聘面试",STAFF_OPERATION_INTERVIEW_COMPLETED:"记录面试完成",STAFF_OPERATION_OFFERED:"进入人工录用流程",STAFF_OPERATION_CLOSED:"结束招聘跟进",
  ACCOUNT_CREATED:"创建账号",ACCOUNT_SUSPENDED:"停用账号",ACCOUNT_RESTORED:"恢复账号",ACCOUNT_CHANGED:"变更账号",PROFILE_APPLIED:"应用姓名变更",USERNAME_UPDATED:"变更登录名",PASSWORD_UPDATED:"变更密码",CREDENTIAL_REAUTH_FAILED:"凭据复核失败",LOGOUT_ALL:"退出全部会话",PROFILE_CHANGE_REQUESTED:"申请姓名变更",PROFILE_CHANGE_REVIEWED:"复核姓名变更",ACCOUNT_SECURITY_EVENT:"记录账号安全事件",SESSION_STARTED:"建立登录会话",SESSION_ENDED:"结束登录会话",
  CAMPUS_CREATED: "创建校区",
  CLASS_CREATED: "创建班级",
  CLASS_RENAMED: "修改班级名称",
  CLASS_ARCHIVED: "归档班级",
  VOIDED: "作废资格材料",
  STUDENT_SAVED: "保存学生",
  STUDENT_ARCHIVED: "归档学生",
  STUDENT_RESTORED: "恢复学生",
  STAFF_SAVED: "保存老师",
  GUARDIAN_LINKED: "绑定家长",
  GUARDIAN_CONTACT_SAVED: "保存家长联系信息",
  SAVED: "保存",
  PHOTO_SAVED: "更新照片",
  SUBMITTED: "提交",
  WITHDRAWN: "撤回",
  APPROVED: "批准",
  REJECTED: "拒绝",
  REPORTED: "报告",
  FOLLOWED: "跟进",
  RESOLVED: "结案",
  CREATED: "创建",
  UPDATED: "更新",
  EDITED: "修改",
  SUBMIT: "提交",
  CANCEL: "取消",
  CLAIM: "领取",
  CONFIRM: "确认",
  RETURN: "退回",
  OUT_OF_STOCK: "审核未通过",
  PUBLISHED: "发布",
  UNPUBLISHED: "下架",
  ACTIVATED: "启用关系",
  RELEASED: "解除关系",
  RESUBMITTED: "重新提交",
  REVIEW_CONFIRMED: "审核确认",
  REVIEW_RETURNED: "审核退回",
  PUBLICATION_REVOKED: "撤销发布",
  RECEIPT_READ: "已读",
  RECEIPT_ACKNOWLEDGED: "确认回执",
  SOURCES_CHANGED: "来源变更",
  CONFIRMATION_WITHDRAWN: "撤销确认",
  SOURCES_INVALIDATED: "来源失效",
  CREATE: "创建",
  EDIT: "修改",
  PUBLISH: "发布",
  REVOKED: "撤销",
  UPLOADED: "上传素材",
  ARCHIVED: "归档素材",
  SOFT_DELETED: "软删除素材",
  RESTORED: "恢复待核对",
  REFERENCE_CHANGED: "变更素材引用",
  FILE_READ: "读取文件",
  ATTACHMENT_LINKED: "更新资料附件",
  ATTACHMENT_UNLINKED: "解除资料附件",
} as const;
export type OperationAuditSource = keyof typeof OPERATION_AUDIT_SOURCES;
export type OperationAuditFilter = {
  from: string;
  to: string;
  source?: OperationAuditSource;
  cursor?: string;
};
export type OperationAuditRow = {
  id: string;
  source: OperationAuditSource;
  action: keyof typeof OPERATION_AUDIT_ACTIONS;
  version: number;
  actorLabel: string;
  actorRef: string;
  objectRef: string;
  occurredAt: string;
};
export type OperationAuditPage = {
  filters: Omit<OperationAuditFilter, "cursor">;
  records: OperationAuditRow[];
  nextCursor: string | null;
};
const object = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const own = (v: object, k: string) => Object.prototype.hasOwnProperty.call(v, k);
const exact = (v: unknown, keys: readonly string[]): v is Record<string, unknown> =>
  object(v) && Object.keys(v).length === keys.length && keys.every((k) => own(v, k));
const day = (v: unknown): v is string =>
  typeof v === "string" &&
  /^(?!0000)\d{4}-\d{2}-\d{2}$/u.test(v) &&
  Number.isFinite(Date.parse(v + "T00:00:00.000Z")) &&
  new Date(v + "T00:00:00.000Z").toISOString().slice(0, 10) === v;
const cursor = (v: unknown): v is string =>
  typeof v === "string" && /^[A-Za-z0-9_-]{30,512}$/u.test(v);
export function parseOperationAuditFilter(v: unknown): OperationAuditFilter | null {
  if (
    !object(v) ||
    !exact(v, [
      "from",
      "to",
      ...(own(v, "source") ? ["source"] : []),
      ...(own(v, "cursor") ? ["cursor"] : []),
    ]) ||
    !day(v.from) ||
    !day(v.to) ||
    v.from > v.to ||
    Date.parse(v.to) - Date.parse(v.from) > 30 * 86400000 ||
    (own(v, "source") &&
      (typeof v.source !== "string" || !own(OPERATION_AUDIT_SOURCES, v.source))) ||
    (own(v, "cursor") && !cursor(v.cursor))
  )
    return null;
  return v as OperationAuditFilter;
}
export function parseOperationAuditPage(v: unknown): OperationAuditPage | null {
  if (
    !exact(v, ["filters", "records", "nextCursor"]) ||
    !object(v.filters) ||
    own(v.filters, "cursor") ||
    !parseOperationAuditFilter(v.filters) ||
    !Array.isArray(v.records) ||
    v.records.length > 50 ||
    (v.nextCursor !== null && (!cursor(v.nextCursor) || v.records.length !== 50))
  )
    return null;
  const filter = parseOperationAuditFilter(v.filters)!;
  const seen = new Set<string>();
  let previous: OperationAuditRow | undefined;
  for (const r of v.records) {
    if (
      !exact(r, [
        "id",
        "source",
        "action",
        "version",
        "actorLabel",
        "actorRef",
        "objectRef",
        "occurredAt",
      ]) ||
      typeof r.id !== "string" ||
      !/^[a-f0-9]{32}$/u.test(r.id) ||
      seen.has(r.id) ||
      typeof r.source !== "string" ||
      !own(OPERATION_AUDIT_SOURCES, r.source) ||
      (v.filters.source && v.filters.source !== r.source) ||
      typeof r.action !== "string" ||
      !own(OPERATION_AUDIT_ACTIONS, r.action) ||
      !Number.isSafeInteger(r.version) ||
      (r.version as number) < 1 ||
      typeof r.actorLabel !== "string" ||
      !r.actorLabel ||
      r.actorLabel.trim() !== r.actorLabel ||
      r.actorLabel.length > 240 ||
      Array.from(r.actorLabel).some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127) ||
      typeof r.actorRef !== "string" ||
      !/^[a-f0-9]{16}$/u.test(r.actorRef) ||
      typeof r.objectRef !== "string" ||
      !/^[a-f0-9]{16}$/u.test(r.objectRef) ||
      typeof r.occurredAt !== "string" ||
      !/^(?!0000)\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/u.test(r.occurredAt) ||
      !Number.isFinite(Date.parse(r.occurredAt)) ||
      new Date(r.occurredAt).toISOString() !== r.occurredAt.slice(0, 23) + "Z"
    )
      return null;
    const beijing = new Date(Date.parse(r.occurredAt) + 8 * 3600000).toISOString().slice(0, 10);
    if (
      beijing < filter.from ||
      beijing > filter.to ||
      (previous &&
        (previous.occurredAt < r.occurredAt ||
          (previous.occurredAt === r.occurredAt && previous.id <= r.id)))
    )
      return null;
    seen.add(r.id);
    previous = r as OperationAuditRow;
  }
  return v as OperationAuditPage;
}
