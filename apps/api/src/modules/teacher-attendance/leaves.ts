import type { TeacherLeave } from "@student-care/contracts";
import { Prisma } from "../../generated/prisma/client.js";
import { record, reject, validDate, validText, validTime, validUuid } from "./rules.js";
import type { TeacherAttendanceContext } from "./service.js";

type Tx = Prisma.TransactionClient;
function minute(value: unknown): value is string {
  return typeof value === "string" && /^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)
    && validDate(value.slice(0, 10)) && validTime(value.slice(11));
}

export async function listTeacherLeaves(tx: Tx, c: TeacherAttendanceContext) {
  const self = c.manager ? Prisma.empty : Prisma.sql`AND l.teacher_id=${c.actor}::uuid`;
  const leaves = await tx.$queryRaw<TeacherLeave[]>`
    SELECT l.id, coalesce(a.display_name,'老师') AS teacher_name,
      to_char(l.start_at,'YYYY-MM-DD"T"HH24:MI') AS start_at,
      to_char(l.end_at,'YYYY-MM-DD"T"HH24:MI') AS end_at,
      l.reason, l.status, l.review_reason,
      (${c.manager} AND l.teacher_id<>${c.actor}::uuid AND l.status='PENDING') AS can_review
    FROM teacher_leave_requests l LEFT JOIN invite_auth_accounts a ON a.user_id=l.teacher_id
    WHERE l.tenant_id=${c.tenant}::uuid AND l.campus_id=${c.campus}::uuid ${self}
    ORDER BY (l.status='PENDING') DESC, coalesce(l.reviewed_at,l.created_at) DESC, l.id DESC`;
  return { leaves };
}

export async function applyTeacherLeave(tx: Tx, c: TeacherAttendanceContext, b: unknown) {
  if (!record(b, ["start_at", "end_at", "reason"]) ||
      !minute(b.start_at) || !minute(b.end_at) || b.start_at >= b.end_at ||
      !validText(b.reason, 300) || b.reason.includes("\0")) reject("INVALID_INPUT");

  // The enclosing serializable transaction also protects against simultaneous submissions.
  // Consecutive periods can touch at one boundary without duplicating time.
  const overlap = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM teacher_leave_requests
    WHERE tenant_id=${c.tenant}::uuid AND campus_id=${c.campus}::uuid AND teacher_id=${c.actor}::uuid
    AND status IN ('PENDING','APPROVED') AND start_at<${b.end_at}::timestamp AND end_at>${b.start_at}::timestamp
    LIMIT 1`;
  if (overlap.length) reject("LEAVE_CONFLICT", 409);
  await tx.$executeRaw`INSERT INTO teacher_leave_requests(tenant_id,campus_id,teacher_id,start_at,end_at,reason)
    VALUES (${c.tenant}::uuid,${c.campus}::uuid,${c.actor}::uuid,${b.start_at}::timestamp,${b.end_at}::timestamp,${b.reason.trim()})`;
}

export async function reviewTeacherLeave(tx: Tx, c: TeacherAttendanceContext, id: string | undefined, b: unknown) {
  if (!validUuid(id) || !record(b, ["decision", "reason"]) ||
      (b.decision !== "APPROVED" && b.decision !== "RETURNED") ||
      !validText(b.reason, 300) || b.reason.includes("\0")) reject("INVALID_INPUT");
  const count = await tx.$executeRaw`
    UPDATE teacher_leave_requests SET status=${b.decision}, review_reason=${b.reason.trim()},
      reviewed_at=now(), reviewer_id=${c.actor}::uuid
    WHERE tenant_id=${c.tenant}::uuid AND campus_id=${c.campus}::uuid AND id=${id}::uuid
      AND status='PENDING' AND teacher_id<>${c.actor}::uuid`;
  if (count !== 1) reject("CONFLICT", 409);
}
