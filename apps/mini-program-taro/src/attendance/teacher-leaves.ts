import type { TeacherLeave } from "../../../../packages/contracts/src/teacher-attendance";

type Post = (path: string, body: unknown) => Promise<unknown>;
const staff = "/staff/teacher-attendance/leaves";
const admin = "/admin/teacher-attendance/leaves";
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/iu;
const minute = (s: unknown): s is string => typeof s === "string" && /^20\d\d-\d\d-\d\dT\d\d:\d\d$/u.test(s)
  && Number.isFinite(Date.parse(s + ":00Z")) && new Date(s + ":00Z").toISOString().slice(0,16) === s;
const text = (s: unknown): s is string => typeof s === "string" && s.trim().length > 0 && s.length <= 300;
function allowed(row: unknown, manager: boolean): row is TeacherLeave {
  if (!row || typeof row !== "object") return false;
  const item = row as TeacherLeave;
  return typeof item.id === "string" && uuid.test(item.id) && text(item.teacher_name) &&
    text(item.reason) && minute(item.start_at) && minute(item.end_at) && item.end_at > item.start_at &&
    typeof item.can_review === "boolean" && (!item.can_review || manager) &&
    (item.status === "PENDING" ? item.review_reason === null
      : ["APPROVED","RETURNED"].includes(item.status) && !item.can_review && text(item.review_reason));
}
export async function fetchLeaves(get: (path: string) => Promise<unknown>, manager: boolean): Promise<TeacherLeave[]> {
  const result = await get(manager ? admin : staff);
  if (!result || typeof result !== "object" || !("leaves" in result) ||
      !Array.isArray(result.leaves) || !result.leaves.every(row => allowed(row, manager))) throw Error();
  return result.leaves;
}
function saved(result: unknown) {
  if (!result || typeof result !== "object" || !("saved" in result) || result.saved !== true) throw Error();
}
export async function leaveRequest(post: Post, { start_at, end_at, reason }: Pick<TeacherLeave,"start_at"|"end_at"|"reason">) {
  if (!minute(start_at) || !minute(end_at) || start_at >= end_at || !text(reason)) throw Error();
  saved(await post(staff, { start_at, end_at, reason: reason.trim() }));
}
export async function leaveDecision(post: Post, row: TeacherLeave, decision: "APPROVED" | "RETURNED", reason: string) {
  if (!allowed(row, true) || !row.can_review || row.status !== "PENDING" ||
      !["APPROVED","RETURNED"].includes(decision) || !text(reason)) throw Error();
  saved(await post(admin + "/" + row.id + "/review", { decision, reason: reason.trim() }));
}
