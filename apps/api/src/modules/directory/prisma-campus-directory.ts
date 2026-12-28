import { shanghaiParts } from "../attendance/service-day.js";
import { createHash, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import {
  parseDirectoryStudentInput,
  parseDirectoryStaffInput,
  CAMPUS_NAMES,
  isDirectoryContact,
  type DirectoryContact,
  type DirectoryPayload,
  type DirectoryClassList,
  type DirectoryStudentInput,
  type DirectoryStaffInput,
  type CampusChoice,
  type CampusPointCommand,
  type BoundGuardian,
  type GuardianLink,
} from "@student-care/contracts";
import {
  directoryReject,
  type CampusDirectoryOperations,
  type DirectoryContext,
  type DirectoryScope,
} from "../../nest/campus-directory.module.js";
import { PrivateDirectory } from "./private-directory.js";
import { applyCampusPointCommand, campusPointState } from "./campus-points.js";
import type { PersistedAccountOwner } from "../../nest/invite-auth.service.js";
type Tx = Prisma.TransactionClient;
const aad = (ctx: DirectoryScope, kind: string, id: string) =>
  ctx.tenantId + "/" + ctx.campusId + "/" + kind + "/" + id;
const blank = { name: "", phone: "" };
const defaultStudent = {
  age: null, gender: "UNDISCLOSED", school: "", grade: "", care_type: "LUNCH",
  contacts: [], emergency_contact: blank,
};
const defaultStaff = { education: "", phone: "", emergency_contact: blank, work_status: "NORMAL" };
function assignmentRevision(ctx: DirectoryScope, ref: string, actorIds: readonly string[]) {
  return createHash("sha256")
    .update(JSON.stringify([ctx.tenantId, ctx.campusId, ref, [...actorIds].sort()]))
    .digest("hex");
}
async function membership(tx: Tx, c: DirectoryContext) {
  const members = await tx.membership.findMany({
    where: {
      tenantId: c.tenantId,
      userId: c.actorId,
      status: "ACTIVE",
      user: { status: "ACTIVE" },
      campuses: { some: { campusId: c.campusId } },
    },
    select: { id: true, role: true },
  });
  const role = c.role === "admin" ? "INSTITUTION_ADMIN" : c.role === "staff" ? "STAFF" : "GUARDIAN";
  const m = members.find((m) => m.role === role || m.role === null);
  if (!m) directoryReject(403, "FORBIDDEN_SCOPE");
  return m;
}
// Only active pupils can supply a legacy class that predates the class registry.
// A recorded archival always wins over historical pupils or teacher assignments.
export async function activeDirectoryClasses(tx: Tx, tenantId: string, campusId: string, limit?: number) {
  return tx.$queryRaw<{ class_ref: string; display_name: string | null }[]>`
    SELECT class_ref, display_name FROM campus_classes
      WHERE tenant_id=${tenantId}::uuid AND campus_id=${campusId}::uuid AND status='ACTIVE'
    UNION ALL
    SELECT DISTINCT s.class_ref, NULL FROM students s
      WHERE s.tenant_id=${tenantId}::uuid AND s.campus_id=${campusId}::uuid AND s.status='ACTIVE'
        AND NOT EXISTS (SELECT 1 FROM campus_classes c
          WHERE (c.tenant_id,c.campus_id,c.class_ref)=(s.tenant_id,s.campus_id,s.class_ref))
    ORDER BY class_ref ${limit ? Prisma.sql`LIMIT ${limit}` : Prisma.empty}`;
}
async function allowedClasses(tx: Tx, c: DirectoryContext) {
  const m = await membership(tx, c);
  if (c.role === "parent") return [];
  const active = await activeDirectoryClasses(tx, c.tenantId, c.campusId);
  if (c.role === "admin") return active.map(row => row.class_ref);
  const assigned = await tx.membershipClass.findMany({
    where: { tenantId: c.tenantId, campusId: c.campusId, membershipId: m.id },
    select: { classRef: true },
  });
  const refs = new Set(active.map(row => row.class_ref));
  return assigned.map(row => row.classRef).filter(ref => refs.has(ref));
}
async function event(
  tx: Tx,
  c: DirectoryContext,
  id: string,
  action: string,
  version: number,
  details: Record<string, unknown> = {},
) {
  await tx.$executeRaw`INSERT INTO campus_directory_events(tenant_id,campus_id,id,actor_id,subject_id,action,record_version,details)
 VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${randomUUID()}::uuid,${c.actorId}::uuid,${id},${action},${version},${JSON.stringify(details)}::jsonb)`;
}
async function assignClassTeachers(
  tx: Tx,
  ctx: DirectoryContext,
  ref: string,
  requested: readonly string[],
  privateData: PrivateDirectory,
  expectedRevision?: string,
) {
  const scope = { tenantId: ctx.tenantId, campusId: ctx.campusId };
  const members = await tx.membershipCampus.findMany({
    where: {
      ...scope,
      membership: { status: "ACTIVE", role: "STAFF", user: { status: "ACTIVE" } },
      OR: [{ membership: { userId: { in: [...requested] } } }, { classAssignments: { some: { classRef: ref } } }],
    },
    select: {
      membershipId: true,
      membership: { select: { userId: true } },
      classAssignments: { select: { classRef: true } },
    },
  });
  const current = members.filter((member) => member.classAssignments.some((row) => row.classRef === ref));
  if (expectedRevision !== undefined && expectedRevision !== assignmentRevision(ctx, ref, current.map((member) => member.membership.userId))) {
    directoryReject(409, "VERSION_CONFLICT");
  }
  const next = new Set(requested);
  const selected = members.filter((member) => next.has(member.membership.userId));
  if (selected.length !== next.size || new Set(selected.map((member) => member.membership.userId)).size !== next.size) {
    directoryReject(403, "TEACHER_SCOPE");
  }
  for (const member of members) {
    const { membershipId, membership: { userId }, classAssignments } = member;
    const has = classAssignments.some((row) => row.classRef === ref);
    const wants = next.has(userId);
    if (has === wants) continue;
    if (wants) {
      if (classAssignments.length >= 30) directoryReject(409, "TEACHER_CLASS_LIMIT");
      await tx.membershipClass.create({ data: { ...scope, membershipId, classRef: ref } });
    } else {
      await tx.membershipClass.deleteMany({ where: { ...scope, membershipId, classRef: ref } });
    }
    const privatePayload = privateData.seal(defaultStaff, aad(ctx, "staff", userId));
    const [profile] = await tx.$queryRaw<{ version: number }[]>`INSERT INTO campus_staff_profiles(tenant_id,campus_id,actor_id,private_payload,version)
      VALUES(${ctx.tenantId}::uuid,${ctx.campusId}::uuid,${userId}::uuid,${privatePayload},1)
      ON CONFLICT(tenant_id,campus_id,actor_id)
      DO UPDATE SET version=campus_staff_profiles.version+1,updated_at=now()
      RETURNING version`;
    await event(tx, ctx, userId, "STAFF_SAVED", profile!.version, { class_ref: ref, assignment: wants ? "ADDED" : "REMOVED" });
  }
}

export class PrismaCampusDirectory implements CampusDirectoryOperations {
  constructor(
    private readonly db: PrismaClient,
    private readonly privateData: PrivateDirectory,
    private readonly owner?: PersistedAccountOwner,
    private readonly organizationMode=false,
    private readonly now: () => Date = () => new Date(),
  ) {}

  private async campusOwnerMembership(db: Tx, c: DirectoryContext) {
    const legacyOwner=c.actorId===this.owner?.actor_id && c.tenantId===this.owner?.tenant_id;
    const newOrganization=this.organizationMode && c.tenantId!==this.owner?.tenant_id;
    if (c.role !== "admin" || !(legacyOwner || newOrganization)) {
      directoryReject(403, "CAMPUS_CREATION_FORBIDDEN");
    }
    const members = await db.membershipCampus.findMany({
      where: {
        tenantId: c.tenantId, campusId: c.campusId, campus: { status: "ACTIVE" },
        membership: { userId: c.actorId, status: "ACTIVE", role: "INSTITUTION_ADMIN",
          user: { status: "ACTIVE" }, tenant: { status: "ACTIVE" } },
      },
      select: { membershipId: true },
      take: 2,
    });
    if (members.length !== 1) directoryReject(403, "CAMPUS_CREATION_FORBIDDEN");
    return members[0]!.membershipId;
  }

  async points(c: DirectoryContext, command?: CampusPointCommand) {
    if (c.role !== "admin") directoryReject(403, "FORBIDDEN_ROLE");
    if (command && command.campus_id !== c.campusId) directoryReject(409, "CAMPUS_CHANGED");
    return this.db.$transaction(async (tx) => {
      const member = await membership(tx, c);
      if (command) await applyCampusPointCommand(tx, c, member.id, command);
      return campusPointState(tx, c);
    }, { isolationLevel: command ? "Serializable" : "RepeatableRead" });
  }

  async campusCreation(c: DirectoryContext) {
    await this.campusOwnerMembership(this.db, c);
    return { campus_id: c.campusId };
  }

  async createCampus(c: DirectoryContext, name: string) {
    return this.db.$transaction(async (tx) => {
      const membershipId = await this.campusOwnerMembership(tx, c);
      const scope = { tenantId: c.tenantId, status: "ACTIVE" };
      if (await tx.campus.count({ where: scope }) >= 100) directoryReject(409, "CAMPUS_LIMIT");
      if (await tx.campus.findFirst({ where: { tenantId: c.tenantId, name: { equals: name, mode: "insensitive" } }, select: { id: true } })) {
        directoryReject(409, "CAMPUS_EXISTS");
      }
      const id = randomUUID();
      await tx.campus.create({ data: { ...scope, id, name } });
      await tx.membershipCampus.create({ data: { tenantId: c.tenantId, campusId: id, membershipId } });
      await event(tx, { ...c, campusId: id }, id, "CAMPUS_CREATED", 1);
      return { campus_id: id, name };
    }, { isolationLevel: "Serializable" });
  }

  async campuses(scopes: DirectoryScope[]): Promise<CampusChoice[]> {
    if (!scopes.length) return [];
    const rows = await this.db.campus.findMany({
      where: {
        status: "ACTIVE",
        OR: scopes.map((s) => ({ tenantId: s.tenantId, id: s.campusId })),
      },
      select: { id: true, tenantId: true, name: true },
    });
    return rows
      .map((r) => ({ id: r.id, tenant_id: r.tenantId, name: r.name }))
      .sort((a, b) => {
        const ai = (CAMPUS_NAMES as readonly string[]).indexOf(a.name),
          bi = (CAMPUS_NAMES as readonly string[]).indexOf(b.name);
        return (ai < 0 ? 100 : ai) - (bi < 0 ? 100 : bi) || a.name.localeCompare(b.name);
      });
  }
  async list(c: DirectoryContext): Promise<DirectoryPayload> {
    return this.db.$transaction(
      async (tx) => {
        await membership(tx, c);
        const campus = await tx.campus.findUnique({
          where: { tenantId_id: { tenantId: c.tenantId, id: c.campusId } },
        });
        if (!campus || campus.status !== "ACTIVE") directoryReject(403, "FORBIDDEN_SCOPE");
        const classes = await allowedClasses(tx, c);
        const labels = await tx.$queryRaw<
          { class_ref: string; display_name: string | null; version: number }[]
        >`SELECT class_ref,display_name,version FROM campus_classes WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND status='ACTIVE'`;
        const relationships = await tx.guardianRelationship.findMany({
          where: {
            tenantId: c.tenantId,
            campusId: c.campusId,
            status: "ACTIVE",
            ...(c.role === "parent"
              ? { guardianUserId: c.actorId }
              : c.role === "staff"
                ? { student: { classRef: { in: classes } } }
                : {}),
          },
          select: { studentId: true, guardianUserId: true },
          orderBy: [{ approvedAt: "asc" }, { id: "asc" }],
        });
        const students = await tx.student.findMany({
          where: {
            status: { not: "REMOVED" },
            tenantId: c.tenantId,
            campusId: c.campusId,
            ...(c.role === "parent"
              ? { id: { in: relationships.map((r) => r.studentId) } }
              : c.role === "staff"
                ? { classRef: { in: classes } }
                : {}),
          },
          orderBy: [{ classRef: "asc" }, { displayRef: "asc" }],
        });
        const profiles = await tx.$queryRaw<
          { student_id: string; private_payload: string; version: number }[]
        >`SELECT student_id,private_payload,version FROM campus_student_profiles WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND student_id IN (${Prisma.join((students.length ? students.map((s) => s.id) : ["00000000-0000-4000-8000-000000000000"]).map((id) => Prisma.sql`${id}::uuid`))} )`;
        const studentIds = students.map((s) => s.id),
          guardians = new Map<string, BoundGuardian[]>();
        const relevant = relationships.filter((r) => studentIds.includes(r.studentId));
        const actorIds = [...new Set(relevant.map((r) => r.guardianUserId))];
        const accounts = await tx.inviteAuthAccount.findMany({
          where: { userId: { in: actorIds } },
          select: { userId: true, displayName: true, user: { select: { status: true } } },
        });
        const contacts = await tx.$queryRaw<
          { actor_id: string; private_payload: string; version: number }[]
        >`SELECT actor_id,private_payload,version FROM campus_guardian_contacts WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND actor_id IN (${Prisma.join((actorIds.length ? actorIds : ["00000000-0000-4000-8000-000000000000"]).map((id) => Prisma.sql`${id}::uuid`))} )`;
        // Match the contact queue even if a binding has no displayable account.
        const ordinals = new Map<string, number>();
        for (const r of relevant) {
          const order = (ordinals.get(r.studentId) ?? 0) + 1;
          ordinals.set(r.studentId, order);
          const account = accounts.find((a) => a.userId === r.guardianUserId);
          if (!account) continue;
          const saved = contacts.find((a) => a.actor_id === r.guardianUserId),
            data = saved
              ? this.privateData.open(saved.private_payload, aad(c, "guardian", r.guardianUserId))
              : undefined;
          const map =
            data && typeof data.relations === "object" && data.relations !== null
              ? (data.relations as Record<string, unknown>)
              : {};
          const relation = typeof map[r.studentId] === "string" ? String(map[r.studentId]) : "";
          const row: BoundGuardian = {
            actor_id: r.guardianUserId,
            ...(c.role === "staff" ? { contact_order: order } : {}),
            name: account.displayName,
            phone: typeof data?.phone === "string" ? data.phone : "",
            relation,
            account_status:
              account.user.status === "ACTIVE"
                ? "ACTIVE"
                : account.user.status === "REVOKED"
                  ? "REVOKED"
                  : "SUSPENDED",
          };
          guardians.set(r.studentId, [...(guardians.get(r.studentId) ?? []), row]);
        }
        const current = shanghaiParts(this.now());
        const today = new Date(current.date);
        const leaves = await tx.leaveRequest.findMany({
          where: {
            tenantId: c.tenantId, campusId: c.campusId, status: "CONFIRMED",
            studentId: { in: students.map((student) => student.id) },
            startDate: { lte: today }, endDate: { gte: today },
            OR: [
              { startTime: null },
              { startTime: { lte: current.time }, endTime: { gt: current.time } },
            ],
          },
          select: { studentId: true },
        });
        const onLeave = new Set(leaves.map((leave) => leave.studentId));
        const output: DirectoryPayload = {
          campus: { id: campus.id, tenant_id: campus.tenantId, name: campus.name },
          classes: (c.role === "parent"
            ? [...new Set(students.map((s) => s.classRef))]
            : classes
          ).map((name) => ({
            name,
            display_name: labels.find((r) => r.class_ref === name)?.display_name ?? name,
            status: "ACTIVE",
            version: labels.find((r) => r.class_ref === name)?.version ?? 1,
          })),
          ...(c.role === "staff"
            ? {
                transfer_classes: labels.map((r) => ({
                  name: r.class_ref,
                  display_name: r.display_name ?? r.class_ref,
                })),
              }
            : {}),
          students: [],
          staff: [],
        };
        for (const s of students) {
          const profile = profiles.find((p) => p.student_id === s.id),
            data = profile
              ? this.privateData.open(profile.private_payload, aad(c, "student", s.id))
            : defaultStudent;
        const parsed = parseDirectoryStudentInput({
            ...data,
            name: s.displayRef,
            class_ref: s.classRef,
            record_status: s.status === "ACTIVE" ? "ACTIVE" : "ARCHIVED",
            version: profile?.version ?? 0,
          });
          if (!parsed) throw new Error("Directory student data is unavailable.");
          output.students.push({
            ...parsed,
            contacts: c.role === "parent" ? [] : parsed.contacts,
            id: s.id,
            attendance_status: onLeave.has(s.id) ? "LEAVE" : "NORMAL",
            bound_guardians: guardians.get(s.id) ?? [],
          });
        }
        if (c.role === "admin") {
          const members = await tx.membership.findMany({
            where: {
              tenantId: c.tenantId,
              status: "ACTIVE",
              role: "STAFF",
              campuses: { some: { campusId: c.campusId } },
            },
            select: {
              id: true,
              userId: true,
              user: {
                select: { status: true, inviteAuthAccount: { select: { displayName: true } } },
              },
            },
          });
          const staffProfiles = await tx.$queryRaw<
            { actor_id: string; private_payload: string; version: number }[]
          >`SELECT actor_id,private_payload,version FROM campus_staff_profiles WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid`;
          const assignments = await tx.membershipClass.findMany({
            where: { tenantId: c.tenantId, campusId: c.campusId },
            select: { membershipId: true, classRef: true },
          });
          for (const m of members) {
            const profile = staffProfiles.find((p) => p.actor_id === m.userId),
              data = profile
                ? this.privateData.open(profile.private_payload, aad(c, "staff", m.userId))
                : defaultStaff;
            const parsed = parseDirectoryStaffInput({
              ...data,
              classes: assignments.filter((a) => a.membershipId === m.id).map((a) => a.classRef),
              version: profile?.version ?? 0,
            });
            if (!parsed) throw new Error("Directory staff data is unavailable.");
            output.staff.push({
              ...parsed,
              actor_id: m.userId,
              name: m.user.inviteAuthAccount?.displayName ?? "未填写姓名",
              account_status: m.user.status,
              classes: assignments.filter((a) => a.membershipId === m.id).map((a) => a.classRef),
            });
          }
        }
        if (c.role === "parent") {
          const own = contacts.find((p) => p.actor_id === c.actorId),
            data = own
              ? this.privateData.open(own.private_payload, aad(c, "guardian", c.actorId))
              : undefined;
          output.guardian_contact = {
            phone: typeof data?.phone === "string" ? data.phone : "",
            ...(isDirectoryContact(data?.emergency_contact) ? { emergency_contact: data.emergency_contact } : {}),
            version: own?.version ?? 0,
          };
        }
        return output;
      },
      { isolationLevel: "RepeatableRead", timeout: 10000 },
    );
  }
  async createClass(c: DirectoryContext, name: string, teachers?: readonly string[]) {
    if (c.role !== "admin") directoryReject(403, "FORBIDDEN_ROLE");
    await this.db.$transaction(
      async (tx) => {
        await membership(tx, c);
        const existing = await tx.$queryRaw<
          { class_ref: string }[]
        >`SELECT class_ref FROM campus_classes WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND (class_ref=${name} OR COALESCE(display_name,class_ref)=${name})`;
        if (existing.length) directoryReject(409, "CLASS_EXISTS");
        await tx.$executeRaw`INSERT INTO campus_classes(tenant_id,campus_id,class_ref) VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${name})`;
        if (teachers?.length) await assignClassTeachers(tx, c, name, teachers, this.privateData);
        await event(tx, c, name, "CLASS_CREATED", 1);
      },
      { isolationLevel: "Serializable" },
    );
  }
  async classList(c: DirectoryContext): Promise<DirectoryClassList> {
    if (c.role !== "admin") directoryReject(403, "FORBIDDEN_ROLE");
    const data = await this.list(c);
    const activeStaff = data.staff.filter((staff) => staff.account_status === "ACTIVE");
    const teacherChoices = new Map(activeStaff.map(({ actor_id, name }) => [actor_id, { actor_id, name }]));
    return {
      campus: data.campus,
      teacher_choices: [...teacherChoices.values()],
      classes: data.classes.map((cls) => {
        const students = data.students.filter((s) => s.class_ref === cls.name),
          active = students.filter((s) => s.record_status === "ACTIVE"),
          onLeave = active.filter((s) => s.attendance_status === "LEAVE").length;
        const actorIds = activeStaff.filter((staff) => staff.classes.includes(cls.name)).map((staff) => staff.actor_id);
        return {
          ref: cls.name,
          name: cls.display_name ?? cls.name,
          status: cls.status,
          version: cls.version,
          teachers: [...new Set(actorIds)].map((id) => teacherChoices.get(id)!),
          assignment_revision: assignmentRevision(c, cls.name, actorIds),
          students: active.length,
          normal: active.length - onLeave,
          on_leave: onLeave,
          withdrawn: students.length - active.length,
        };
      }),
    };
  }
  async renameClass(c: DirectoryContext, ref: string, input: { name: string; version: number; teachers?: readonly string[]; assignmentRevision?: string }) {
    if (c.role !== "admin") directoryReject(403, "FORBIDDEN_ROLE");
    if (
      !input.name ||
      input.name.trim() !== input.name ||
      input.name.length > 80 ||
      [...input.name].some((ch) => ch.charCodeAt(0) < 32 || ch === "<" || ch === ">") ||
      !Number.isSafeInteger(input.version) ||
      input.version < 1 ||
      input.version >= 2147483647
    )
      directoryReject(400, "INVALID_INPUT");
    await this.db.$transaction(
      async (tx) => {
        const refs = await allowedClasses(tx, c);
        if (!refs.includes(ref)) directoryReject(404, "CLASS_NOT_FOUND");
        if (refs.some((r) => r !== ref && r === input.name)) directoryReject(409, "CLASS_EXISTS");
        const conflicts = await tx.$queryRaw<
          { class_ref: string }[]
        >`SELECT class_ref FROM campus_classes WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND class_ref<>${ref} AND COALESCE(display_name,class_ref)=${input.name}`;
        if (conflicts.length) directoryReject(409, "CLASS_EXISTS");
        await tx.$executeRaw`INSERT INTO campus_classes(tenant_id,campus_id,class_ref) VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${ref}) ON CONFLICT DO NOTHING`;
        const changed =
          await tx.$executeRaw`UPDATE campus_classes SET display_name=${input.name},version=version+1,updated_at=now() WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND class_ref=${ref} AND status='ACTIVE' AND version=${input.version}`;
        if (changed !== 1) directoryReject(409, "VERSION_CONFLICT");
        if (input.teachers) await assignClassTeachers(tx, c, ref, input.teachers, this.privateData, input.assignmentRevision);
        await event(tx, c, ref, "CLASS_RENAMED", input.version + 1);
      },
      { isolationLevel: "Serializable" },
    );
  }
  async archiveClass(c: DirectoryContext, ref: string, version: number) {
    if (c.role !== "admin") directoryReject(403, "FORBIDDEN_ROLE");
    await this.db.$transaction(async tx => {
      await membership(tx, c);
      const [row] = await tx.$queryRaw<{ version: number }[]>`SELECT version FROM public.campus_classes
        WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND class_ref=${ref} AND status='ACTIVE'
        FOR UPDATE`;
      if (!row) directoryReject(404, "CLASS_NOT_FOUND");
      if (version !== row.version) directoryReject(409, "VERSION_CONFLICT");
      const [students, assignments] = await Promise.all([
        tx.student.count({ where: { tenantId: c.tenantId, campusId: c.campusId, classRef: ref, status: { in: ["ACTIVE", "ARCHIVED"] } } }),
        tx.membershipClass.count({ where: { tenantId: c.tenantId, campusId: c.campusId, classRef: ref } }),
      ]);
      if (students || assignments) directoryReject(409, "CLASS_IN_USE");
      await tx.$executeRaw`UPDATE public.campus_classes SET status='ARCHIVED',version=version+1,updated_at=now()
        WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND class_ref=${ref}`;
      await event(tx, c, ref, "CLASS_ARCHIVED", version + 1);
    }, { isolationLevel: "Serializable" });
  }
  async requestTransfer(
    c: DirectoryContext,
    id: string,
    destination: string,
  ): Promise<{ request_id: string; status: "PENDING" }> {
    if (c.role === "parent") directoryReject(403, "FORBIDDEN_ROLE");
    return this.db.$transaction(
      async (tx) => {
        const refs = await allowedClasses(tx, c),
          m = await membership(tx, c);
        const scope = { tenantId: c.tenantId, campusId: c.campusId };
        const student = await tx.student.findFirst({ where: { ...scope, id, status: "ACTIVE" } });
        if (!student || !refs.includes(student.classRef)) directoryReject(404, "STUDENT_NOT_FOUND");
        const targets = await tx.$queryRaw<
          { class_ref: string }[]
        >`SELECT class_ref FROM campus_classes WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND class_ref=${destination} AND status='ACTIVE'`;
        if (!targets.length || destination === student.classRef)
          directoryReject(409, "INVALID_DESTINATION");
        if (
          await tx.studentTransferRequest.findFirst({
            where: { ...scope, studentId: id, status: "PENDING" },
          })
        )
          directoryReject(409, "TRANSFER_PENDING");
        const at = this.now(),
          request = await tx.studentTransferRequest.create({
            data: {
              ...scope,
              studentId: id,
              sourceClassRef: student.classRef,
              destinationClassRef: destination,
              requestedByMembershipId: m.id,
              requestedByUserId: c.actorId,
              requestedAt: at,
            },
          });
        await tx.studentTransferAuditEvent.create({
          data: {
            ...scope,
            requestId: request.id,
            actorMembershipId: m.id,
            actorUserId: c.actorId,
            action: "CREATED",
            requestVersion: 1,
            occurredAt: at,
          },
        });
        return { request_id: request.id, status: "PENDING" };
      },
      { isolationLevel: "Serializable" },
    );
  }
  async removeStudent(c: DirectoryContext, id: string, version: number) {
    if (c.role !== "admin" && c.role !== "staff") directoryReject(403, "FORBIDDEN_ROLE");
    if (!Number.isSafeInteger(version) || version < 0 || version >= 2147483647)
      directoryReject(400, "INVALID_INPUT");
    await this.db.$transaction(async (tx) => {
      const classes = await allowedClasses(tx, c);
      const scope = { tenantId: c.tenantId, campusId: c.campusId };
      const target = { ...scope, id, classRef: { in: classes }, status: { in: ["ACTIVE", "ARCHIVED"] } };
      const student = await tx.student.findFirst({ where: target, select: { id: true } });
      if (!student) directoryReject(404, "STUDENT_NOT_FOUND");
      const profiles = await tx.$queryRaw<{ version: number }[]>`
        SELECT version FROM campus_student_profiles WHERE tenant_id=${c.tenantId}::uuid
          AND campus_id=${c.campusId}::uuid AND student_id=${id}::uuid FOR UPDATE`;
      if ((profiles[0]?.version ?? 0) !== version) directoryReject(409, "VERSION_CONFLICT");

      // Detach only idle profiles. Neither guardian access nor ongoing care is implicitly revoked.
      const today = new Date(new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10));
      const inUse = await tx.student.findFirst({
        where: { ...scope, id, OR: [
          { guardianRelationships: { some: { status: "ACTIVE" } } },
          { attendanceRecords: { some: { OR: [
            { status: "ARRIVED" }, { corrections: { some: { status: "PENDING" } } },
          ] } } },
          { pickupAuthorizations: { some: { status: { in: ["ACTIVE", "DRAFT"] } } } },
          { pickupExceptions: { some: { status: { in: ["OPEN", "FOLLOWING"] } } } },
          { transferRequests: { some: { status: "PENDING" } } },
          { leaveRequests: { some: { status: { in: ["SUBMITTED", "CONFIRMED"] }, endDate: { gte: today } } } },
          { feeDocuments: { some: { status: "AVAILABLE" } } },
          { workTasks: { some: { status: { notIn: ["CHECKED", "CANCELLED"] } } } },
          { healthIncidents: { some: { status: { in: ["DRAFT", "SUBMITTED", "RETURNED", "EXCEPTION_PENDING"] } } } },
          { childMonthlyReports: { some: { status: { in: ["DRAFT", "SUBMITTED", "RETURNED", "REVIEW_REQUIRED"] } } } },
          { careRecords: { some: { status: { in: ["DRAFT", "SUBMITTED", "RETURNED", "EXCEPTION_PENDING"] } } } },
        ] },
        select: { id: true },
      });
      if (inUse || await tx.bindingApplication.findFirst({
        where: { ...scope, studentCandidateRef: id, status: "PENDING" }, select: { id: true },
      })) directoryReject(409, "STUDENT_IN_USE");

      const changed = await tx.student.updateMany({ where: target, data: { status: "REMOVED" } });
      if (changed.count !== 1) directoryReject(409, "VERSION_CONFLICT");
      await event(tx, c, id, "STUDENT_ARCHIVED", version + 1, { reason: "REMOVED" });
    }, { isolationLevel: "Serializable", timeout: 10000 });
  }

  async student(c: DirectoryContext, id: string, input: DirectoryStudentInput) {
    if (c.role === "parent") directoryReject(403, "FORBIDDEN_ROLE");
    const save = () => this.db.$transaction(
      async (tx) => {
        const classes = await allowedClasses(tx, c);
        if (!classes.includes(input.class_ref)) directoryReject(403, "FORBIDDEN_CLASS");
        const old = await tx.student.findUnique({
          where: { tenantId_campusId_id: { tenantId: c.tenantId, campusId: c.campusId, id } },
        });
        // Only the administrator may recover an orphaned historical record. Active students
        // and students with an existing class still require the two-person transfer review.
        const recovery = c.role === "admin" && old?.status === "ARCHIVED" &&
          input.record_status === "ACTIVE" && !classes.includes(old.classRef);
        if (old && (old.status === "REMOVED" || (!recovery && !classes.includes(old.classRef))))
          directoryReject(404, "NOT_FOUND");
        // Moving an existing pupil must use the existing reviewed transfer workflow.
        if (old && !recovery && old.classRef !== input.class_ref) directoryReject(409, "TRANSFER_REQUIRED");
        if (!old && (input.version !== 0 || input.record_status !== "ACTIVE"))
          directoryReject(409, "VERSION_CONFLICT");
        const [profile] = await tx.$queryRaw<
          { version: number; private_payload: string }[]
        >`SELECT version, private_payload FROM campus_student_profiles WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND student_id=${id}::uuid FOR UPDATE`;
        const fields = {
          age: input.age,
          gender: input.gender,
          school: input.school,
          grade: input.grade,
          care_type: input.care_type,
          contacts: input.contacts,
          emergency_contact: input.emergency_contact,
        };
        const scope = aad(c, "student", id);
        if (recovery && old && (old.displayRef !== input.name ||
          !isDeepStrictEqual(profile ? this.privateData.open(profile.private_payload, scope) : defaultStudent, fields)))
          directoryReject(409, "RESTORE_CHANGED");
        // A lost create response may be retried, but never overwrite a later edit.
        if (
          input.version === 0 && profile?.version === 1 &&
          old?.status === "ACTIVE" && input.record_status === "ACTIVE" &&
          old.displayRef === input.name &&
          isDeepStrictEqual(this.privateData.open(profile.private_payload, scope), fields)
        ) return;
        if ((profile?.version ?? 0) !== input.version) directoryReject(409, "VERSION_CONFLICT");
        const version = input.version + 1;
        const privatePayload = this.privateData.seal(fields, scope);
        if (old)
          await tx.student.update({
            where: { tenantId_campusId_id: { tenantId: c.tenantId, campusId: c.campusId, id } },
            data: {
              ...(recovery ? { classRef: input.class_ref } : {}),
              displayRef: input.name,
              status: input.record_status === "ACTIVE" ? "ACTIVE" : "ARCHIVED",
            },
          });
        else
          await tx.student.create({
            data: {
              tenantId: c.tenantId,
              campusId: c.campusId,
              id,
              displayRef: input.name,
              classRef: input.class_ref,
              status: "ACTIVE",
            },
          });
        await tx.$executeRaw`INSERT INTO campus_student_profiles(tenant_id,campus_id,student_id,private_payload,version)
    VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${id}::uuid,${privatePayload},${version})
    ON CONFLICT(tenant_id,campus_id,student_id) DO UPDATE SET private_payload=EXCLUDED.private_payload,version=EXCLUDED.version,updated_at=now()`;
        await event(
          tx,
          c,
          id,
          input.record_status === "ARCHIVED"
            ? "STUDENT_ARCHIVED"
            : old?.status === "ARCHIVED"
              ? "STUDENT_RESTORED"
              : "STUDENT_SAVED",
          version,
          recovery && old ? { from: old.classRef, to: input.class_ref, reason: "ARCHIVED_CLASS" } : {},
        );
      },
      { isolationLevel: "Serializable", timeout: 10000 },
    );
    try {
      await save();
    } catch (error) {
      // Concurrent creates must re-read the winner in a fresh, fully scoped transaction.
      if (input.version !== 0 || !(error instanceof Prisma.PrismaClientKnownRequestError) ||
          !["P2002", "P2034"].includes(error.code)) throw error;
      await save();
    }
  }
  async staff(c: DirectoryContext, id: string, input: DirectoryStaffInput) {
    if (c.role !== "admin") directoryReject(403, "FORBIDDEN_ROLE");
    await this.db.$transaction(
      async (tx) => {
        await membership(tx, c);
        const target = await tx.membership.findFirst({
          where: {
            tenantId: c.tenantId,
            userId: id,
            status: "ACTIVE",
            role: "STAFF",
            campuses: { some: { campusId: c.campusId } },
          },
        });
        if (!target) directoryReject(404, "NOT_FOUND");
        const allowed = await allowedClasses(tx, c);
        if (input.classes.some((cls) => !allowed.includes(cls)))
          directoryReject(403, "FORBIDDEN_CLASS");
        const previousClasses = (
          await tx.membershipClass.findMany({
            where: { tenantId: c.tenantId, campusId: c.campusId, membershipId: target.id },
            select: { classRef: true },
          })
        ).map((r) => r.classRef);
        const old = await tx.$queryRaw<
          { version: number }[]
        >`SELECT version FROM campus_staff_profiles WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND actor_id=${id}::uuid FOR UPDATE`;
        if ((old[0]?.version ?? 0) !== input.version) directoryReject(409, "VERSION_CONFLICT");
        const value = this.privateData.seal(
          {
            education: input.education,
            phone: input.phone,
            emergency_contact: input.emergency_contact,
            work_status: input.work_status,
          },
          aad(c, "staff", id),
        );
        await tx.$executeRaw`INSERT INTO campus_staff_profiles(tenant_id,campus_id,actor_id,private_payload,version)
    VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${id}::uuid,${value},${input.version + 1})
    ON CONFLICT(tenant_id,campus_id,actor_id) DO UPDATE SET private_payload=EXCLUDED.private_payload,version=EXCLUDED.version,updated_at=now()`;
        await tx.membershipClass.deleteMany({
          where: { tenantId: c.tenantId, campusId: c.campusId, membershipId: target.id },
        });
        if (input.classes.length)
          await tx.membershipClass.createMany({
            data: input.classes.map((classRef) => ({
              tenantId: c.tenantId,
              campusId: c.campusId,
              membershipId: target.id,
              classRef,
            })),
          });
        await event(tx, c, id, "STAFF_SAVED", input.version + 1, {
          previous_classes: previousClasses,
          classes: input.classes,
        });
      },
      { isolationLevel: "Serializable" },
    );
  }
  async contact(c: DirectoryContext, phone: string, version: number, emergency?: DirectoryContact) {
    if (c.role !== "parent") directoryReject(403, "FORBIDDEN_ROLE");
    await this.db.$transaction(
      async (tx) => {
        await membership(tx, c);
        const old = await tx.$queryRaw<
          { version: number; private_payload: string }[]
        >`SELECT version,private_payload FROM campus_guardian_contacts WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND actor_id=${c.actorId}::uuid FOR UPDATE`;
        const previous = old[0]
          ? this.privateData.open(old[0].private_payload, aad(c, "guardian", c.actorId))
          : { relations: {} };
        if ((old[0]?.version ?? 0) !== version) {
          if (old[0]?.version === version + 1 && previous.phone === phone &&
            (emergency === undefined || isDeepStrictEqual(previous.emergency_contact, emergency))) return;
          directoryReject(409, "VERSION_CONFLICT");
        }
        const value = this.privateData.seal({ ...previous, phone, ...(emergency ? { emergency_contact: emergency } : {}) }, aad(c, "guardian", c.actorId));
        await tx.$executeRaw`INSERT INTO campus_guardian_contacts(tenant_id,campus_id,actor_id,private_payload,version)
    VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${c.actorId}::uuid,${value},${version + 1})
    ON CONFLICT(tenant_id,campus_id,actor_id) DO UPDATE SET private_payload=EXCLUDED.private_payload,version=EXCLUDED.version,updated_at=now()`;
        await event(tx, c, c.actorId, "GUARDIAN_CONTACT_SAVED", version + 1);
      },
      { isolationLevel: "Serializable" },
    );
  }
}
export async function bindCreatedGuardian(
  tx: Tx,
  codec: PrivateDirectory,
  c: DirectoryContext,
  guardianId: string,
  reviewerMembershipId: string,
  link: GuardianLink,
) {
  const child = await tx.student.findUnique({
    where: {
      tenantId_campusId_id: { tenantId: c.tenantId, campusId: c.campusId, id: link.student_id },
    },
  });
  if (!child || child.status !== "ACTIVE") directoryReject(404, "STUDENT_NOT_FOUND");
  const [profile] = await tx.$queryRaw<{ version: number }[]>`
    SELECT version FROM campus_student_profiles
    WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND student_id=${child.id}::uuid`;
  if (link.review.campus_id !== c.campusId || child.displayRef !== link.review.student_name ||
      child.classRef !== link.review.class_ref || (profile?.version ?? 0) !== link.review.student_version)
    directoryReject(409, "GUARDIAN_REVIEW_REQUIRED");
  const application = randomUUID(),
    relationship = randomUUID();
  await tx.bindingApplication.create({
    data: {
      tenantId: c.tenantId,
      campusId: c.campusId,
      id: application,
      applicantUserId: guardianId,
      onboardingScopeRef: randomUUID(),
      studentCandidateRef: link.student_id,
      status: "APPROVED",
      version: 1,
      reviewedByMembershipId: reviewerMembershipId,
      reviewedAt: new Date(),
    },
  });
  await tx.guardianRelationship.create({
    data: {
      tenantId: c.tenantId,
      campusId: c.campusId,
      id: relationship,
      bindingApplicationId: application,
      guardianUserId: guardianId,
      studentId: link.student_id,
      status: "ACTIVE",
      version: 1,
      approvedByMembershipId: reviewerMembershipId,
      approvedAt: new Date(),
    },
  });
  await tx.guardianRelationshipAuditEvent.create({
    data: {
      tenantId: c.tenantId,
      campusId: c.campusId,
      guardianRelationshipId: relationship,
      actorMembershipId: reviewerMembershipId,
      action: "ACTIVATED",
      relationshipVersion: 1,
    },
  });
  const value = codec.seal(
    { phone: link.phone, relations: { [link.student_id]: link.relation } },
    aad(c, "guardian", guardianId),
  );
  await tx.$executeRaw`INSERT INTO campus_guardian_contacts(tenant_id,campus_id,actor_id,private_payload,version)
 VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${guardianId}::uuid,${value},1)`;
  await event(tx, c, guardianId, "GUARDIAN_LINKED", 1);
}
