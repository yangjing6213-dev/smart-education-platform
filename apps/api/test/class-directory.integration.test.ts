import assert from "node:assert/strict";
import test from "node:test";
import { randomBytes, randomUUID } from "node:crypto";
import { HttpException } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import {
  PrismaCampusDirectory,
  bindCreatedGuardian,
} from "../src/modules/directory/prisma-campus-directory.js";
import { PrivateDirectory } from "../src/modules/directory/private-directory.js";
import { PrismaStudentTransferService } from "../src/modules/student-transfers/prisma-student-transfer.service.js";
import type { DirectoryContext } from "../src/nest/campus-directory.module.js";
type ClassRow = {
  ref: string;
  name: string;
  version: number;
  students: number;
  normal: number;
  on_leave: number;
  withdrawn: number;
  teachers: { actor_id: string; name: string }[];
};
interface ClassOps {
  classList(c: DirectoryContext): Promise<{ classes: ClassRow[] }>;
  renameClass(
    c: DirectoryContext,
    ref: string,
    input: { name: string; version: number },
  ): Promise<void>;
  requestTransfer(
    c: DirectoryContext,
    id: string,
    destination: string,
  ): Promise<{ request_id: string; status: "PENDING" }>;
}
const denied = (p: Promise<unknown>, status: number) =>
  assert.rejects(p, (e) => e instanceof HttpException && e.getStatus() === status);
test("stable class labels, live counts and reviewed roster transfers preserve scope and history", async (t) => {
  assert.equal(
    typeof Reflect.get(PrismaCampusDirectory.prototype, "classList"),
    "function",
    "class list must be an implemented scoped operation",
  );
  const url = process.env.DATABASE_URL;
  assert.ok(url);
  assert.equal(new URL(url).hostname, "127.0.0.1");
  assert.equal(new URL(url).port, "56545");
  let clock = new Date("2026-12-14T09:30:00+08:00");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  t.after(() => db.$disconnect());
  const tenant = randomUUID(),
    campus = randomUUID(),
    other = randomUUID(),
    admin = randomUUID(),
    reviewer = randomUUID(),
    teacher = randomUUID(),
    outsider = randomUUID();
  await db.tenant.create({
    data: { id: tenant, slug: "classes-" + tenant, name: "合成班级验收机构", status: "ACTIVE" },
  });
  await db.campus.createMany({
    data: [
      { tenantId: tenant, id: campus, name: "四小校区", status: "ACTIVE" },
      { tenantId: tenant, id: other, name: "滨海校区", status: "ACTIVE" },
    ],
  });
  await db.user.createMany({
    data: [admin, reviewer, teacher, outsider].map((id) => ({ id, status: "ACTIVE" })),
  });
  const members = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  await db.membership.createMany({
    data: [admin, reviewer, teacher, outsider].map((userId, i) => ({
      id: members[i]!,
      tenantId: tenant,
      userId,
      role: i < 2 ? "INSTITUTION_ADMIN" : "STAFF",
      status: "ACTIVE",
    })),
  });
  await db.membershipCampus.createMany({
    data: members.map((membershipId, i) => ({
      tenantId: tenant,
      membershipId,
      campusId: i === 3 ? other : campus,
    })),
  });
  await db.membershipClass.create({
    data: { tenantId: tenant, membershipId: members[2]!, campusId: campus, classRef: "合成一班" },
  });
  const codec = new PrivateDirectory(randomBytes(32)),
    directory = new PrismaCampusDirectory(db, codec, undefined, false, () => clock),
    ops = directory as unknown as ClassOps;
  const a: DirectoryContext = { tenantId: tenant, campusId: campus, actorId: admin, role: "admin" },
    s: DirectoryContext = { ...a, actorId: teacher, role: "staff" };
  await directory.createClass(a, "合成一班");
  await directory.createClass(a, "合成空班");
  const student = randomUUID(),
    input = {
      name: "合成班级学生",
      age: 9,
      gender: "UNDISCLOSED" as const,
      school: "",
      grade: "",
      class_ref: "合成一班",
      care_type: "LUNCH" as const,
      contacts: [],
      emergency_contact: { name: "", phone: "" },
      record_status: "ACTIVE" as const,
      version: 0,
    };
  await directory.student(a, student, input);
  let rows = (await ops.classList(a)).classes;
  assert.equal(rows.find((c) => c.ref === "合成一班")?.students, 1);
  assert.equal(rows.find((c) => c.ref === "合成空班")?.students, 0);
  await ops.renameClass(a, "合成一班", { name: "合成星光班", version: 1 });
  rows = (await ops.classList(a)).classes;
  assert.equal(rows.find((c) => c.ref === "合成一班")?.name, "合成星光班");
  assert.equal(rows.find((c) => c.ref === "合成一班")?.version, 2);
  assert.equal(
    (await directory.list(s)).students[0]?.class_ref,
    "合成一班",
    "stable association survives rename",
  );
  assert.equal(
    Reflect.get(
      (await directory.list(s)).classes.find((c) => c.name === "合成一班")!,
      "display_name",
    ),
    "合成星光班",
  );
  await denied(ops.renameClass(a, "合成一班", { name: "过期标签", version: 1 }), 409);
  await denied(ops.renameClass(a, "合成空班", { name: "合成星光班", version: 1 }), 409);
  await denied(ops.classList(s), 403);
  await denied(
    ops.renameClass({ ...a, campusId: other }, "合成一班", { name: "越界", version: 2 }),
    403,
  );
  const parent = randomUUID(),
    parentMembership = randomUUID();
  await db.user.create({ data: { id: parent, status: "ACTIVE" } });
  await db.membership.create({
    data: {
      id: parentMembership,
      tenantId: tenant,
      userId: parent,
      role: "GUARDIAN",
      status: "ACTIVE",
    },
  });
  await db.membershipCampus.create({
    data: { tenantId: tenant, campusId: campus, membershipId: parentMembership },
  });
  await db.$transaction((tx) =>
    bindCreatedGuardian(tx, codec, a, parent, members[0]!, {
      review: { campus_id: campus, student_id: student, student_name: input.name, class_ref: input.class_ref, student_version: 1, username: "synthetic-family", display_name: "模拟家长", phone: "00000000000", relation: "合成监护人" },
      student_id: student,
      relation: "合成监护人",
      phone: "00000000000",
      confirmed: true,
    }),
  );
  const parentContext: DirectoryContext = { ...a, actorId: parent, role: "parent" };
  const parentView = await directory.list(parentContext);
  assert.equal(parentView.classes.length, 1);
  assert.equal(parentView.classes[0]?.display_name, "合成星光班");
  assert.deepEqual(
    parentView.students.map((s) => s.id),
    [student],
  );
  await denied(ops.classList(parentContext), 403);
  const relation = await db.guardianRelationship.findFirstOrThrow({
    where: { tenantId: tenant, campusId: campus, studentId: student, guardianUserId: parent },
  });
  await db.$executeRaw`INSERT INTO leave_requests(tenant_id,campus_id,id,student_id,guardian_relationship_id,requester_user_id,start_date,end_date,reason_category,status,version,acknowledged,updated_by_membership_id,updated_at) VALUES(${tenant}::uuid,${campus}::uuid,${randomUUID()}::uuid,${student}::uuid,${relation.id}::uuid,${parent}::uuid,'2026-12-14'::date,'2026-12-14'::date,'FAMILY_ARRANGEMENT','CONFIRMED',2,false,${members[1]}::uuid,now())`;
  const leaveClass = (await ops.classList(a)).classes.find((c) => c.ref === "合成一班")!;
  assert.equal(leaveClass.students, 1);
  assert.equal(leaveClass.normal, 0);
  assert.equal(leaveClass.on_leave, 1);
  await db.leaveRequest.updateMany({
    where: { tenantId: tenant, campusId: campus, studentId: student },
    data: { startTime: "10:00", endTime: "11:30" },
  });
  const countOnLeave = async () => (await ops.classList(a)).classes.find(c => c.ref === "合成一班")?.on_leave;
  assert.equal(await countOnLeave(), 0);
  clock = new Date("2026-12-14T10:00:00+08:00");
  assert.equal(await countOnLeave(), 1);
  clock = new Date("2026-12-14T11:30:00+08:00");
  assert.equal(await countOnLeave(), 0);
  const request = await ops.requestTransfer(s, student, "合成空班");
  assert.equal(request.status, "PENDING");
  await denied(ops.requestTransfer(s, student, "合成空班"), 409);
  assert.equal(
    (await directory.list(s)).students[0]?.class_ref,
    "合成一班",
    "unreviewed transfer is not applied",
  );
  const transfers = new PrismaStudentTransferService(db, () => clock),
    review = {
      actorId: reviewer,
      tenantId: tenant,
      campusId: campus,
      capabilities: ["students:transfer:review"],
    };
  await assert.rejects(
    transfers.review({ ...review, actorId: teacher }, request.request_id, {
      expected_version: 1,
      decision: "APPROVE",
    }),
    (e) => e instanceof Error && "statusCode" in e && e.statusCode === 403,
  );
  await assert.rejects(
    transfers.review(review, request.request_id, { expected_version: 1, decision: "APPROVE" }),
    (e) => e instanceof Error && "statusCode" in e && e.statusCode === 409,
  );
  clock = new Date("2026-12-15T00:00:00+08:00");
  await transfers.review(review, request.request_id, { expected_version: 1, decision: "APPROVE" });
  rows = (await ops.classList(a)).classes;
  assert.equal(rows.find((c) => c.ref === "合成一班")?.students, 0);
  assert.equal(rows.find((c) => c.ref === "合成空班")?.students, 1);
  assert.equal((await directory.list(s)).students.length, 0, "old teacher cannot see moved child");
  const moved = (await directory.list(a)).students.find((c) => c.id === student)!;
  await directory.student(a, student, {
    ...input,
    class_ref: moved.class_ref,
    record_status: "ARCHIVED",
    version: moved.version,
  });
  const target = (await ops.classList(a)).classes.find((c) => c.ref === "合成空班")!;
  assert.equal(target.students, 0);
  assert.equal(target.withdrawn, 1);
  await denied(directory.archiveClass(a, "合成空班", target.version), 409);
  await denied(directory.archiveClass(a, "合成一班", 2), 409);
  await directory.createClass(a, "模拟可删除空班");
  await directory.archiveClass(a, "模拟可删除空班", 1);
  assert.ok(!(await directory.classList(a)).classes.some(c => c.ref === "模拟可删除空班"));
  // Reproduce a historical archived classroom without changing the released protection.
  await db.$executeRaw`UPDATE campus_classes SET status='ARCHIVED' WHERE tenant_id=${tenant}::uuid AND campus_id=${campus}::uuid AND class_ref='合成空班'`;
  const original = (await directory.list(a)).students.find(x => x.id === student)!;
  const restore = { ...input, version: original.version };
  await db.membershipClass.create({
    data: { tenantId: tenant, campusId: campus, membershipId: members[2]!, classRef: moved.class_ref },
  });
  assert.ok(!(await directory.list(s)).students.some(item => item.id === student));
  await denied(directory.student(s, student, { ...restore, class_ref: moved.class_ref }), 403);
  await denied(directory.student(s,student,restore),404);
  await denied(directory.student(a,student,{ ...restore, name: "模拟别名" }),409);
  await directory.student(a,student,restore);
  const recovered = (await directory.list(a)).students.find(x => x.id === student)!;
  assert.equal(recovered.class_ref, input.class_ref);
  assert.equal(recovered.record_status, "ACTIVE");
  assert.equal(recovered.version, original.version + 1);
  assert.equal(recovered.bound_guardians.length, original.bound_guardians.length);
  assert.equal(
    await db.studentTransferRequest.count({
      where: { tenantId: tenant, campusId: campus, id: request.request_id, status: "APPROVED" },
    }),
    1,
  );
  await denied(ops.requestTransfer({ ...s, actorId: outsider }, student, "合成一班"), 403);
  // A legacy archived child may have neither a registered class nor a private profile.
  const missing = randomUUID(), lost = "模拟缺失班";
  await db.student.create({ data: {
    id: missing, tenantId: tenant, campusId: campus, classRef: lost, displayRef: "模拟无附表档案", status: "ARCHIVED",
  } });
  const before = await directory.list(a);
  assert.ok(!before.classes.some(row => row.name === lost));
  const defaults = { ...input, name: "模拟无附表档案", age: null };
  await denied(directory.student(a, missing, { ...defaults, age: 10 }), 409);
  await denied(directory.student(a, missing, { ...defaults, class_ref: lost }), 403);
  await directory.student(a, missing, defaults);
  const after = (await directory.list(a)).students.find(row => row.id === missing)!;
  assert.equal(after.class_ref, input.class_ref);
  assert.equal(after.record_status, "ACTIVE");
  assert.equal(after.age, null);
});
