import { parseTransferListing } from "../student-transfers/student-transfers-client.ts";

export const queues = [
  { href: "/admin/pickup-review", title: "接送异常处理", icon: "house", endpoint: "pickup-exceptions", urgent: true },
  { href: "/admin/health-incident-review", title: "健康异常审核", icon: "health", endpoint: "staff/health-incidents", urgent: true },
  { href: "/admin/binding-review", title: "家长关系审核", icon: "family", endpoint: "staff/guardian-binding/applications" },
  { href: "/admin/leave-review", title: "请假审核", icon: "calendar", endpoint: "staff/leave-requests" },
  { href: "/admin/student-transfers", title: "学生转班审核", icon: "family", endpoint: "student-transfers" },
  { href: "/admin/staff-daily-review", title: "老师工作日报", icon: "record", endpoint: "daily-reports" },
  { href: "/admin/care-record-review", title: "成长记录审核与发布", icon: "book", endpoint: "staff/care-records" },
  { href: "/admin/notice-review", title: "通知审核与发布", icon: "message", endpoint: "staff/notices/review" },
  { href: "/admin/supply-request-review", title: "物资申请审核", icon: "box", endpoint: "supply-requests" },
  { href: "/admin/parent-reviews", title: "家长评价审核", icon: "message", endpoint: "community" },
  { href: "/admin/monthly-feedback-review", title: "班级月度总结审核", icon: "record", endpoint: "monthly-feedback" },
  { href: "/admin/child-monthly-review", title: "孩子月报审核", icon: "book", endpoint: "child-monthly-reports" },
  { href: "/admin/privacy-requests", title: "隐私申请审核", icon: "family", endpoint: "governance/privacy-requests" },
  { href: "/admin/consent-review", title: "数据授权复核", icon: "record", endpoint: "governance/consents" },
] satisfies Array<{ href: string; title: string; icon: "family" | "calendar" | "box" | "health" | "record" | "message" | "house" | "book"; endpoint: string; urgent?: boolean }>;

type Row = Record<string, unknown>;
export type QueueSummary = { waiting: number; publish: number; oldest: number | null };
const record = (value: unknown): value is Row => typeof value === "object" && value !== null && !Array.isArray(value);

// Called only on the same role-checked, validated GET data that the corresponding review page uses.
// The dashboard must not receive names, record bodies, or contact / health details.
export function queueSummary(endpoint: string, data: unknown): QueueSummary | "FORBIDDEN" | undefined {
  let rows: unknown = data;
  let classify: (row: Row) => "waiting" | "publish" | "done" | undefined;
  switch (endpoint) {
    case "student-transfers": {
      const listing = parseTransferListing(data);
      if (!listing) return;
      if (!listing.canReview) return "FORBIDDEN";
      rows = listing.requests;
      classify = row => row.canReview ? "waiting" : "done";
      break;
    }
    case "pickup-exceptions":
    case "supply-requests":
      if (!record(data) || typeof data.canReview !== "boolean") return;
      if (!data.canReview) return "FORBIDDEN";
      rows = data.records;
      if (endpoint === "supply-requests" && Array.isArray(rows) && rows.length >= 5000) return;
      classify = endpoint === "pickup-exceptions"
        ? row => row.status === "OPEN" || row.status === "FOLLOWING" ? "waiting" : row.status === "RESOLVED" ? "done" : undefined
        : submitted;
      break;
    case "staff/health-incidents":
      classify = row => row.status === "SUBMITTED" || row.status === "EXCEPTION_PENDING" ? "waiting"
        : row.status === "CONFIRMED" ? "publish"
        : ["PUBLISHED", "RETURNED", "REVOKED"].includes(String(row.status)) ? "done" : undefined;
      break;
    case "staff/notices/review":
      classify = row => row.status === "APPROVED" ? "publish" : submitted(row);
      break;
    case "staff/care-records":
      classify = row => !Array.isArray(row.actions) ? undefined : row.actions.includes("review") ? "waiting"
        : row.actions.includes("publish") && row.published === false ? "publish" : "done";
      break;
    case "daily-reports":
      if (!record(data)) return;
      rows = data.records;
      classify = row => !Array.isArray(row.actions) ? undefined
        : row.actions.includes("confirm") || row.actions.includes("return") ? submitted(row) : "done";
      break;
    case "monthly-feedback":
    case "child-monthly-reports":
      if (!record(data)) return;
      rows = data.records;
      classify = row => {
        if (!Array.isArray(row.actions)) return;
        if (row.status === "SUBMITTED")
          return row.actions.includes("confirm") || row.actions.includes("return") ? "waiting" : "done";
        if (row.status === "CONFIRMED") return row.actions.includes("publish") ? "publish" : "done";
        if (["DRAFT", "RETURNED", "PUBLISHED", "REVIEW_REQUIRED"].includes(String(row.status))) return "done";
      };
      break;
    case "community":
      if (!record(data)) return;
      rows = data.reviews;
      classify = submitted;
      break;
    case "governance/privacy-requests":
      classify = row => row.status === "SUBMITTED" || row.status === "IN_REVIEW" ? "waiting"
        : row.status === "RESPONDED" || row.status === "WITHDRAWN" ? "done" : undefined;
      break;
    case "governance/consents":
      classify = row => row.status === "REVOKED" ? "done" : row.status !== "ACTIVE" ? undefined
        : row.retentionStatus === "REVIEW_DUE" ? "waiting"
        : row.retentionStatus === "WITHIN_PERIOD" || row.retentionStatus === "REQUIRED_HOLD" ? "done" : undefined;
      break;
    case "staff/guardian-binding/applications": {
      if (record(data)) {
        const {waiting, publish, oldest} = data;
        if (Object.keys(data).length !== 3 || typeof waiting !== "number" ||
          !Number.isSafeInteger(waiting) || waiting < 0 || publish !== 0) return;
        if (waiting === 0) return oldest === null ? { waiting, publish, oldest } : undefined;
        if (typeof oldest !== "number" || !Number.isSafeInteger(oldest) ||
          !Number.isFinite(new Date(oldest).getTime())) return;
        return { waiting, publish, oldest };
      }
      // Older servers stop at 100. A full page cannot prove the exact pending count.
      if (!Array.isArray(data) || data.length >= 100) return;
      classify = () => "waiting";
      break;
    }
    case "staff/leave-requests":
      classify = () => "waiting";
      break;
    default: return;
  }
  if (!Array.isArray(rows)) return;
  const summary: QueueSummary = { waiting: 0, publish: 0, oldest: null };
  for (const row of rows) {
    if (!record(row) || typeof row.id !== "string" || !row.id) return;
    const category = classify(row);
    if (!category) return;
    if (category === "done") continue;
    summary[category]++;
    const submittedAt = row.submittedAt ?? row.submitted_at ?? row.createdAt ?? row.created_at ?? row.retainUntil;
    const timestamp = typeof submittedAt === "string" ? Date.parse(submittedAt) : NaN;
    if (Number.isFinite(timestamp) && (summary.oldest === null || timestamp < summary.oldest)) summary.oldest = timestamp;
  }
  return summary;
}

function submitted(row: Row) {
  if (typeof row.status !== "string") return;
  return row.status === "SUBMITTED" ? "waiting" : "done";
}
