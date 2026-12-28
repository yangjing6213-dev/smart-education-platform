import { createHash } from "node:crypto";
import { HttpException } from "@nestjs/common";
import { Prisma } from "../../generated/prisma/client.js";
import type { IdentityCapability, TrailClass, TrailKind, TrailRole } from "@student-care/contracts";

export type TrailContext = { tenantId: string; campusId: string; actorId: string; role: TrailRole | "member"; capabilities?: readonly IdentityCapability[] };
export type Viewer = Omit<TrailContext, "role"> & { role: TrailRole; member: string; classes: TrailClass[]; scope: string };
type Tx = Prisma.TransactionClient;
export function fail(status: number, code = "GROWTH_TRAIL_UNAVAILABLE"): never {
  throw new HttpException({ error: { code, message: "请检查班级和笔记状态后重试。" } }, status);
}

// Revalidate both the trusted request identity and current database assignments.
// The optional historical class registry can rename or archive a class without changing its key.
export async function viewer(tx: Tx, c: TrailContext): Promise<Viewer> {
  const members = await tx.membershipCampus.findMany({
    where: {
      tenantId: c.tenantId,
      campusId: c.campusId,
      campus: { status: "ACTIVE" },
      membership: {
        userId: c.actorId,
        status: "ACTIVE",
        user: { status: "ACTIVE" },
        tenant: { status: "ACTIVE" },
      },
    },
    select: { membershipId: true, membership: { select: { role: true } } },
    take: 2,
  });
  const row = members[0];
  if (!row || members.length !== 1) fail(403);
  const role = row.membership.role === "INSTITUTION_ADMIN" ? "admin" : row.membership.role === "STAFF" ? "staff" : row.membership.role === "GUARDIAN" ? "parent" : undefined;
  if (!role || (c.role !== "member" && role !== c.role)) fail(403);
  const member = row.membershipId;
  const assigned =
    role === "admin"
      ? Prisma.sql`
    SELECT DISTINCT class_ref FROM growth_trail_notes WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid`
      : role === "staff"
        ? Prisma.sql`
    SELECT class_ref FROM membership_classes WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND membership_id=${member}::uuid`
        : Prisma.sql`SELECT DISTINCT s.class_ref FROM guardian_relationships g
      JOIN students s ON s.tenant_id=g.tenant_id AND s.campus_id=g.campus_id AND s.id=g.student_id
      JOIN binding_applications b ON b.tenant_id=g.tenant_id AND b.campus_id=g.campus_id AND b.id=g.binding_application_id AND b.applicant_user_id=g.guardian_user_id
      WHERE g.tenant_id=${c.tenantId}::uuid AND g.campus_id=${c.campusId}::uuid AND g.guardian_user_id=${c.actorId}::uuid
        AND g.status='ACTIVE' AND g.released_at IS NULL AND b.status='APPROVED' AND s.status='ACTIVE'`;
  const classes = await tx.$queryRaw<
    TrailClass[]
  >`SELECT a.class_ref AS ref, COALESCE(cc.display_name,a.class_ref) AS name
    FROM (${assigned}) a LEFT JOIN campus_classes cc ON cc.tenant_id=${c.tenantId}::uuid AND cc.campus_id=${c.campusId}::uuid AND cc.class_ref=a.class_ref
    WHERE ${role === "admin"} OR cc.status='ACTIVE' OR cc.status IS NULL ORDER BY name,a.class_ref`;
  const scope = createHash("sha256")
    .update([c.tenantId, c.campusId, member, role].join("/"))
    .digest("hex")
    .slice(0, 32);
  return { ...c, role, member, classes, scope };
}

export function visible(v: Viewer, kind: TrailKind | null = "trail") {
  if (!v.classes.length) return Prisma.sql`FALSE`;
  const audience =
    v.role !== "parent"
      ? Prisma.empty
      : Prisma.sql`AND EXISTS (
    SELECT 1 FROM growth_trail_audience a
      JOIN guardian_relationships g ON g.tenant_id=a.tenant_id AND g.campus_id=a.campus_id AND g.id=a.relationship_id
      JOIN binding_applications b ON b.tenant_id=g.tenant_id AND b.campus_id=g.campus_id AND b.id=g.binding_application_id AND b.applicant_user_id=g.guardian_user_id
      JOIN students s ON s.tenant_id=g.tenant_id AND s.campus_id=g.campus_id AND s.id=g.student_id
    WHERE a.tenant_id=n.tenant_id AND a.campus_id=n.campus_id AND a.note_id=n.id AND s.class_ref=n.class_ref
      AND g.guardian_user_id=${v.actorId}::uuid AND g.status='ACTIVE' AND g.released_at IS NULL AND b.status='APPROVED' AND s.status='ACTIVE')`;
  return Prisma.sql`n.tenant_id=${v.tenantId}::uuid AND n.campus_id=${v.campusId}::uuid
    AND n.class_ref IN (${Prisma.join(v.classes.map((c) => c.ref))})
    ${kind === null ? Prisma.empty : Prisma.sql`AND n.kind=${kind}`} ${audience}`;
}
