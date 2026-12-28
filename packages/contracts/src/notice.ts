export const NOTICE_TEMPLATES = ["INSTITUTION_ANNOUNCEMENT", "CLASS_ACTIVITY"] as const;
export type NoticeTemplate = (typeof NOTICE_TEMPLATES)[number];

export const NOTICE_STATUSES = [
  "DRAFT",
  "SUBMITTED",
  "RETURNED",
  "CONFIRMED",
  "PUBLISHED",
  "REVOKED",
] as const;
export type NoticeStatus = (typeof NOTICE_STATUSES)[number];

export type NoticeTarget = "INSTITUTION" | "CLASS";
export type NoticeReceiptStatus = "UNREAD" | "READ" | "ACKNOWLEDGED";

/** Shared local-synthetic notice projection. It never represents real delivery. */
export interface NoticeProjection {
  readonly id: string;
  readonly version: number;
  readonly status: NoticeStatus;
  readonly published: boolean;
  readonly title: string;
  readonly body: string;
  readonly target: NoticeTarget;
  readonly classId: string;
  readonly requiresAcknowledgment: boolean;
  readonly receiptStatus: NoticeReceiptStatus;
  readonly synthetic_data: true;
}

export type NoticeSource = { sourceLabel: string; publishedAt: string | null };

// Old clients and receipt responses contain neither field. Never accept a partial pair.
export function parseNoticeSource(row: Record<string, unknown>): NoticeSource | undefined {
  if (!("sourceLabel" in row) && !("publishedAt" in row)) return;
  const { sourceLabel, publishedAt } = row;
  if (typeof sourceLabel !== "string" || !sourceLabel.trim() || sourceLabel.length > 100 ||
    /[\p{Cc}\p{Cf}]|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/iu.test(sourceLabel) ||
    (publishedAt !== null && (typeof publishedAt !== "string" || !Number.isFinite(Date.parse(publishedAt)) ||
      new Date(publishedAt).toISOString() !== publishedAt)))
    throw new Error("通知来源或发布时间无效。");
  return { sourceLabel, publishedAt };
}

export function noticeSourceLabel(row: Partial<NoticeSource> & { target: NoticeTarget }) {
  const type = row.target === "CLASS" ? "班级通知" : "机构通知";
  if (!row.sourceLabel) return type;
  const time = row.publishedAt
    ? new Date(Date.parse(row.publishedAt) + 8 * 3600000).toISOString().slice(0, 19).replace("T", " ") + "（北京时间）"
    : "未记录发布时间";
  return type + " · " + row.sourceLabel + " · " + time;
}
