import { Prisma } from "../../generated/prisma/client.js";
import type { HomeworkSummary, TrailInput, TrailSummary } from "@student-care/contracts";
import { fail, visible, type Viewer } from "./access.js";

export type Tx = Prisma.TransactionClient;
const sql = Prisma.sql;

// n = class publication, h = collection, r = frozen child slot, s = current student.
// An audience entry for the same guardian's *other* child must never open this slot.
export const collectionJoin = sql`JOIN homework_collections h ON (h.tenant_id,h.campus_id,h.note_id)=(n.tenant_id,n.campus_id,n.id)`;
export const slotJoin = sql`JOIN homework_slots r ON (r.tenant_id,r.campus_id,r.note_id)=(h.tenant_id,h.campus_id,h.note_id)
  JOIN students s ON (s.tenant_id,s.campus_id,s.id)=(r.tenant_id,r.campus_id,r.student_id)`;
export const currentStudent = sql`s.status='ACTIVE' AND s.class_ref=n.class_ref`;
const family = (v?: Viewer) => sql`EXISTS(
  SELECT 1 FROM growth_trail_audience a
  JOIN guardian_relationships g ON (g.tenant_id,g.campus_id,g.id)=(a.tenant_id,a.campus_id,a.relationship_id)
  JOIN binding_applications b ON (b.tenant_id,b.campus_id,b.id,b.applicant_user_id)=(g.tenant_id,g.campus_id,g.binding_application_id,g.guardian_user_id)
  JOIN memberships m ON m.tenant_id=g.tenant_id AND m.user_id=g.guardian_user_id AND m.role='GUARDIAN' AND m.status='ACTIVE'
  JOIN membership_campuses mc ON (mc.tenant_id,mc.campus_id,mc.membership_id)=(m.tenant_id,g.campus_id,m.id)
  JOIN users u ON u.id=m.user_id AND u.status='ACTIVE'
  WHERE (a.tenant_id,a.campus_id,a.note_id)=(r.tenant_id,r.campus_id,r.note_id)
    AND g.student_id=r.student_id AND g.status='ACTIVE' AND g.released_at IS NULL AND b.status='APPROVED'
    ${v ? sql`AND g.guardian_user_id=${v.actorId}::uuid` : Prisma.empty})`;
export const activeReviewer = sql`EXISTS(
  SELECT 1 FROM membership_classes c
  JOIN memberships m ON (m.tenant_id,m.id)=(c.tenant_id,c.membership_id)
  JOIN membership_campuses mc ON (mc.tenant_id,mc.campus_id,mc.membership_id)=(c.tenant_id,c.campus_id,c.membership_id)
  JOIN users u ON u.id=m.user_id AND u.status='ACTIVE'
  WHERE (c.tenant_id,c.campus_id,c.class_ref,c.membership_id)=(h.tenant_id,h.campus_id,n.class_ref,h.reviewer_id)
    AND m.status='ACTIVE' AND m.role='STAFF')`;
export const reviewer = (v: Viewer) => sql`h.reviewer_id=${v.member}::uuid`;
export function allowedSlot(v: Viewer) {
  if (v.role === "admin") return sql`false`;
  return sql`r.linked AND ${currentStudent} AND ${v.role === "staff" ? reviewer(v) : sql`true`}
    AND ${family(v.role === "parent" ? v : undefined)}`;
}
export const slotScope = (v: Viewer) => sql`${visible(v, "homework")} AND ${allowedSlot(v)}`;
export function reviewFilter(v: Viewer, filter: TrailInput["feed"]["reviewList"]) {
  if (!filter) return Prisma.empty;
  if (v.role !== "staff") fail(403);
  return sql`AND EXISTS(SELECT 1 FROM homework_collections h ${filter === "pending" ? slotJoin : Prisma.empty}
    WHERE (h.tenant_id,h.campus_id,h.note_id)=(n.tenant_id,n.campus_id,n.id) AND ${reviewer(v)}
    ${filter === "pending" ? sql`AND r.state IN ('pending','grading') AND ${allowedSlot(v)}` : Prisma.empty})`;
}
export async function addSummaries(tx: Tx, v: Viewer, items: TrailSummary[]) {
  if (!items.length || v.role === "admin") return;
  const data = await tx.$queryRaw<
    (HomeworkSummary & { id: string })[]
  >`SELECT h.note_id AS id,h.deadline,h.closed,${reviewer(v)} AS assigned,
    count(r.id) FILTER(WHERE r.state IN ('pending','grading') AND ${allowedSlot(v)})::int AS waiting,
    count(r.id) FILTER(WHERE r.turn>0 AND ${allowedSlot(v)})::int AS submitted,
    count(r.id) FILTER(WHERE ${allowedSlot(v)})::int AS total,
    count(r.id) FILTER(WHERE r.state='revise' AND ${allowedSlot(v)})::int AS corrections
    FROM growth_trail_notes n ${collectionJoin}
    LEFT JOIN homework_slots r ON (r.tenant_id,r.campus_id,r.note_id)=(h.tenant_id,h.campus_id,h.note_id)
    LEFT JOIN students s ON (s.tenant_id,s.campus_id,s.id)=(r.tenant_id,r.campus_id,r.student_id)
    WHERE ${visible(v, "homework")} AND h.note_id IN (${Prisma.join(items.map((i) => sql`${i.id}::uuid`))})
    GROUP BY h.tenant_id,h.campus_id,h.note_id`;
  for (const { id, ...collection } of data) {
    const row = items.find((i) => i.id === id);
    if (row && (v.role === "staff" || collection.total > 0)) row.collection = collection;
  }
}
export async function freezeCollection(tx: Tx, v: Viewer, p: TrailInput["publish"]) {
  if (p.kind !== "homework" || !p.collect) return;
  await tx.$executeRaw`INSERT INTO homework_collections(tenant_id,campus_id,note_id,reviewer_id,deadline)
    VALUES(${v.tenantId}::uuid,${v.campusId}::uuid,${p.id}::uuid,${v.member}::uuid,${p.collect.deadline}::timestamptz)`;
  await tx.$executeRaw`INSERT INTO homework_slots(tenant_id,campus_id,note_id,student_id,linked)
    SELECT s.tenant_id,s.campus_id,${p.id}::uuid,s.id,EXISTS(
      SELECT 1 FROM growth_trail_audience a JOIN guardian_relationships g
       ON (g.tenant_id,g.campus_id,g.id)=(a.tenant_id,a.campus_id,a.relationship_id)
       WHERE (a.tenant_id,a.campus_id,a.note_id)=(s.tenant_id,s.campus_id,${p.id}::uuid) AND g.student_id=s.id)
    FROM students s WHERE s.tenant_id=${v.tenantId}::uuid AND s.campus_id=${v.campusId}::uuid AND s.class_ref=${p.classRef} AND s.status='ACTIVE'`;
}
export async function protectCollection(tx: Tx, v: Viewer, id: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT note_id AS id FROM homework_collections
    WHERE (tenant_id,campus_id,note_id)=(${v.tenantId}::uuid,${v.campusId}::uuid,${id}::uuid)`;
  if (rows.length) fail(409, "WORK_COLLECTED");
}

export const releaseLoginId = (v: Viewer) =>
  sql`md5(l.tenant_id::text||'/'||l.id::text||'/'||${v.member}::text)`;
// The two projections keep older inbox clients compatible. Only the current, non-withdrawn
// result is linked. Multiple submissions for the teacher share one notification per note.
export function homeworkEvents(v: Viewer, limit: number) {
  if (v.role === "staff")
    return sql`(SELECT md5(n.tenant_id::text||'/'||n.id::text||'/received/'||max(d.submitted_at)::text) AS id,
    'HOMEWORK'::text AS source,'homework'::text AS kind,
    CASE WHEN (array_agg(d.turn ORDER BY d.submitted_at DESC,r.id))[1]>1 THEN 'RESUBMITTED' ELSE 'SUBMITTED' END AS action,
    max(d.submitted_at) AS at,n.id::text AS target
    FROM growth_trail_notes n ${collectionJoin} ${slotJoin}
    JOIN homework_submissions d ON (d.tenant_id,d.campus_id,d.slot_id,d.turn)=(r.tenant_id,r.campus_id,r.id,r.turn)
    WHERE ${slotScope(v)} AND d.submitted_at>=now()-interval '6 months'
    GROUP BY n.tenant_id,n.campus_id,n.id ORDER BY at DESC,id DESC LIMIT ${limit})`;
  return sql`(SELECT ${releaseLoginId(v)} AS id,'HOMEWORK'::text AS source,'homework'::text AS kind,
    CASE WHEN l.corrected THEN 'CORRECTED' WHEN r.state='revise' THEN 'REVISE' ELSE 'DONE' END AS action,
    l.published_at AS at,n.id::text AS target
    FROM growth_trail_notes n ${collectionJoin} ${slotJoin}
    JOIN homework_releases l ON (l.tenant_id,l.campus_id,l.slot_id,l.turn)=(r.tenant_id,r.campus_id,r.id,r.turn)
    WHERE ${slotScope(v)} AND l.withdrawn_at IS NULL AND l.published_at>=now()-interval '6 months'
    ORDER BY at DESC,id DESC LIMIT ${limit})`;
}
