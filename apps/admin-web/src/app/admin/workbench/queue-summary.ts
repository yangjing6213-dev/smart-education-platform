import { parseTransferListing } from "../student-transfers/student-transfers-client.ts";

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
    case "community":
      if (!record(data)) return;
      rows = data.reviews;
      classify = submitted;
      break;
    case "staff/guardian-binding/applications":
    case "staff/leave-requests":
      // Both endpoint schemas guarantee pending-only results.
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
    const submittedAt = row.submittedAt ?? row.submitted_at ?? row.createdAt ?? row.created_at;
    const timestamp = typeof submittedAt === "string" ? Date.parse(submittedAt) : NaN;
    if (Number.isFinite(timestamp) && (summary.oldest === null || timestamp < summary.oldest)) summary.oldest = timestamp;
  }
  return summary;
}

function submitted(row: Row) {
  if (typeof row.status !== "string") return;
  return row.status === "SUBMITTED" ? "waiting" : "done";
}
