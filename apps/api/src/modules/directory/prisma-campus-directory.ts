import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import {
  parseDirectoryStudentInput,
  parseDirectoryStaffInput,
  CAMPUS_NAMES,
  type DirectoryPayload,
  type DirectoryStudentInput,
  type DirectoryStaffInput,
  type CampusChoice,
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
type Tx = Prisma.TransactionClient;
const aad = (ctx: DirectoryScope, kind: string, id: string) =>
  ctx.tenantId + "/" + ctx.campusId + "/" + kind + "/" + id;
const blank = { name: "", phone: "" };
async function membership(tx: Tx, c: DirectoryContext) {
  const members = await tx.membership.findMany({
    where: {
      tenantId: c.tenantId,
      userId: c.actorId,
      status: "ACTIVE",
      campuses: { some: { campusId: c.campusId } },
    },
    select: { id: true, role: true },
  });
  const role = c.role === "admin" ? "INSTITUTION_ADMIN" : c.role === "staff" ? "STAFF" : "GUARDIAN";
  const m = members.find((m) => m.role === role || m.role === null);
  if (!m) directoryReject(403, "FORBIDDEN_SCOPE");
  return m;
}
async function allowedClasses(tx: Tx, c: DirectoryContext) {
  const m = await membership(tx, c);
  if (c.role === "parent") return [];
  if (c.role === "admin") {
    const registered = await tx.$queryRaw<
      { class_ref: string }[]
    >`SELECT class_ref FROM campus_classes WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND status='ACTIVE'`;
    const existing = await tx.student.findMany({
      where: { tenantId: c.tenantId, campusId: c.campusId },
      select: { classRef: true },
      distinct: ["classRef"],
    });
    return [
      ...new Set([...registered.map((r) => r.class_ref), ...existing.map((r) => r.classRef)]),
    ];
  }
  return (
    await tx.membershipClass.findMany({
      where: { tenantId: c.tenantId, campusId: c.campusId, membershipId: m.id },
      select: { classRef: true },
    })
  ).map((r) => r.classRef);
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
export class PrismaCampusDirectory implements CampusDirectoryOperations {
  constructor(
    private readonly db: PrismaClient,
    private readonly privateData: PrivateDirectory,
  ) {}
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
        });
        const students = await tx.student.findMany({
          where: {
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
        for (const r of relevant) {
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
        const leaves = await tx.$queryRaw<
          { student_id: string }[]
        >`SELECT DISTINCT student_id FROM leave_requests WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND status='CONFIRMED' AND start_date<=(now() AT TIME ZONE 'Asia/Shanghai')::date AND end_date>=(now() AT TIME ZONE 'Asia/Shanghai')::date`;
        const output: DirectoryPayload = {
          campus: { id: campus.id, tenant_id: campus.tenantId, name: campus.name },
          classes: classes.map((name) => ({ name, status: "ACTIVE", version: 1 })),
          students: [],
          staff: [],
        };
        for (const s of students) {
          const profile = profiles.find((p) => p.student_id === s.id),
            data = profile
              ? this.privateData.open(profile.private_payload, aad(c, "student", s.id))
              : {
                  age: null,
                  gender: "UNDISCLOSED",
                  school: "",
                  grade: "",
                  care_type: "LUNCH",
                  contacts: [],
                  emergency_contact: blank,
                };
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
            attendance_status: leaves.some((l) => l.student_id === s.id) ? "LEAVE" : "NORMAL",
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
                : { education: "", phone: "", emergency_contact: blank, work_status: "NORMAL" };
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
            version: own?.version ?? 0,
          };
        }
        return output;
      },
      { isolationLevel: "RepeatableRead", timeout: 10000 },
    );
  }
  async createClass(c: DirectoryContext, name: string) {
    if (c.role !== "admin") directoryReject(403, "FORBIDDEN_ROLE");
    await this.db.$transaction(
      async (tx) => {
        await membership(tx, c);
        const existing = await tx.$queryRaw<
          { class_ref: string }[]
        >`SELECT class_ref FROM campus_classes WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND class_ref=${name}`;
        if (existing.length) directoryReject(409, "CLASS_EXISTS");
        await tx.$executeRaw`INSERT INTO campus_classes(tenant_id,campus_id,class_ref) VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${name})`;
        await event(tx, c, name, "CLASS_CREATED", 1);
      },
      { isolationLevel: "Serializable" },
    );
  }
  async student(c: DirectoryContext, id: string, input: DirectoryStudentInput) {
    if (c.role === "parent") directoryReject(403, "FORBIDDEN_ROLE");
    await this.db.$transaction(
      async (tx) => {
        const classes = await allowedClasses(tx, c);
        if (!classes.includes(input.class_ref)) directoryReject(403, "FORBIDDEN_CLASS");
        const old = await tx.student.findUnique({
          where: { tenantId_campusId_id: { tenantId: c.tenantId, campusId: c.campusId, id } },
        });
        if (old && !classes.includes(old.classRef)) directoryReject(404, "NOT_FOUND");
        // Moving an existing pupil must use the existing reviewed transfer workflow.
        if (old && old.classRef !== input.class_ref) directoryReject(409, "TRANSFER_REQUIRED");
        if (!old && (input.version !== 0 || input.record_status !== "ACTIVE"))
          directoryReject(409, "VERSION_CONFLICT");
        const profiles = await tx.$queryRaw<
          { version: number }[]
        >`SELECT version FROM campus_student_profiles WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND student_id=${id}::uuid FOR UPDATE`;
        if ((profiles[0]?.version ?? 0) !== input.version) directoryReject(409, "VERSION_CONFLICT");
        const version = input.version + 1,
          privatePayload = this.privateData.seal(
            {
              age: input.age,
              gender: input.gender,
              school: input.school,
              grade: input.grade,
              care_type: input.care_type,
              contacts: input.contacts,
              emergency_contact: input.emergency_contact,
            },
            aad(c, "student", id),
          );
        if (old)
          await tx.student.update({
            where: { tenantId_campusId_id: { tenantId: c.tenantId, campusId: c.campusId, id } },
            data: {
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
        );
      },
      { isolationLevel: "Serializable", timeout: 10000 },
    );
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
  async contact(c: DirectoryContext, phone: string, version: number) {
    if (c.role !== "parent") directoryReject(403, "FORBIDDEN_ROLE");
    await this.db.$transaction(
      async (tx) => {
        await membership(tx, c);
        const old = await tx.$queryRaw<
          { version: number; private_payload: string }[]
        >`SELECT version,private_payload FROM campus_guardian_contacts WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND actor_id=${c.actorId}::uuid FOR UPDATE`;
        if ((old[0]?.version ?? 0) !== version) directoryReject(409, "VERSION_CONFLICT");
        const previous = old[0]
          ? this.privateData.open(old[0].private_payload, aad(c, "guardian", c.actorId))
          : { relations: {} };
        const value = this.privateData.seal({ ...previous, phone }, aad(c, "guardian", c.actorId));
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
