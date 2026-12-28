import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import { HttpException } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { PrismaCampusDirectory } from "../src/modules/directory/prisma-campus-directory.js";
import { PrivateDirectory } from "../src/modules/directory/private-directory.js";
import { PrismaInviteAccountStore } from "../src/nest/prisma-invite-account.store.js";
import { managedAccountCapabilities } from "../src/nest/invite-account.store.js";
import { InviteAuthService, createInvitePasswordHash } from "../src/nest/invite-auth.service.js";
import { createApiApp } from "../src/nest/api-app.js";
import { guardianReview, type DirectoryPayload } from "@student-care/contracts";
import type { DirectoryContext } from "../src/nest/campus-directory.module.js";
const denied = (promise: Promise<unknown>, status: number) =>
  assert.rejects(promise, (e) => e instanceof HttpException && e.getStatus() === status);
test("campus directories persist encrypted contacts and enforce roles, assigned classes, account bindings and campus switches", async (t) => {
  const url = process.env.DATABASE_URL;
  assert.ok(url);
  assert.equal(new URL(url).hostname, "127.0.0.1");
  assert.equal(new URL(url).port, "56448");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  t.after(() => db.$disconnect());
  const tenant = randomUUID(),
    campus = randomUUID(),
    west = randomUUID(),
    adminId = randomUUID(),
    teacherId = randomUUID(),
    otherId = randomUUID();
  await db.tenant.create({
    data: { id: tenant, slug: "directory-" + tenant, name: "虚构名单验收机构", status: "ACTIVE" },
  });
  await db.campus.createMany({
    data: [
      { tenantId: tenant, id: campus, name: "四小校区", status: "ACTIVE" },
      { tenantId: tenant, id: west, name: "滨海校区", status: "ACTIVE" },
    ],
  });
  await db.user.createMany({
    data: [adminId, teacherId, otherId].map((id) => ({ id, status: "ACTIVE" })),
  });
  const adminMember = randomUUID(),
    teacherMember = randomUUID(),
    otherMember = randomUUID();
  await db.membership.createMany({
    data: [
      {
        tenantId: tenant,
        id: adminMember,
        userId: adminId,
        role: "INSTITUTION_ADMIN",
        status: "ACTIVE",
      },
      { tenantId: tenant, id: teacherMember, userId: teacherId, role: "STAFF", status: "ACTIVE" },
      { tenantId: tenant, id: otherMember, userId: otherId, role: "STAFF", status: "ACTIVE" },
    ],
  });
  await db.membershipCampus.createMany({
    data: [
      { tenantId: tenant, membershipId: adminMember, campusId: campus },
      { tenantId: tenant, membershipId: adminMember, campusId: west },
      { tenantId: tenant, membershipId: teacherMember, campusId: campus },
      { tenantId: tenant, membershipId: otherMember, campusId: campus },
    ],
  });
  await db.membershipClass.createMany({
    data: [
      { tenantId: tenant, membershipId: teacherMember, campusId: campus, classRef: "虚构一班" },
      { tenantId: tenant, membershipId: otherMember, campusId: campus, classRef: "虚构二班" },
    ],
  });
  const privateData = new PrivateDirectory(randomBytes(32)),
    ops = new PrismaCampusDirectory(db, privateData),
    store = new PrismaInviteAccountStore(db, privateData),
    hash = await createInvitePasswordHash("Synthetic2026");
  const configurations = [
    { id: adminId, role: "INSTITUTION_ADMIN" as const, campuses: [campus, west] },
    { id: teacherId, role: "STAFF" as const, campuses: [campus] },
  ].map((a) => ({
    username: ("directory." + a.role).toLowerCase(),
    password_hash: hash,
    identity: { actor_id: a.id, display_name: "虚构" + a.role },
    memberships: [
      {
        tenant_id: tenant,
        campus_ids: a.campuses,
        status: "ACTIVE" as const,
        capabilities: managedAccountCapabilities(a.role),
      },
    ],
  }));
  await store.initialize(configurations);
  const admin: DirectoryContext = {
      tenantId: tenant,
      campusId: campus,
      actorId: adminId,
      role: "admin",
    },
    teacher: DirectoryContext = { ...admin, actorId: teacherId, role: "staff" },
    western = { ...admin, campusId: west };
  for (const cls of ["虚构一班", "虚构二班"]) await ops.createClass(admin, cls);
  await ops.createClass(western, "虚构一班");
  const studentId = randomUUID(),
    otherStudent = randomUUID(),
    input = {
      name: "虚构同名学生",
      age: 9,
      gender: "UNDISCLOSED" as const,
      school: "虚构学校",
      grade: "三年级",
      class_ref: "虚构一班",
      care_type: "LUNCH" as const,
      contacts: [{ relation: "接送人", name: "虚构联系人", phone: "00000000000" }],
      emergency_contact: { name: "虚构紧急联系人", phone: "00000000000" },
      record_status: "ACTIVE" as const,
      version: 0,
    };
  await Promise.all([ops.student(teacher, studentId, input), ops.student(teacher, studentId, input)]);
  await ops.student(admin, otherStudent, { ...input, class_ref: "虚构二班" });
  await ops.student(admin, otherStudent, { ...input, class_ref: "虚构二班" });
  await ops.student(western, studentId, input);
  assert.deepEqual(
    (await ops.list(teacher)).students.map((s) => s.id),
    [studentId],
  );
  await denied(
    ops.student(teacher, otherStudent, { ...input, class_ref: "虚构二班", version: 1 }),
    403,
  );
  await denied(
    ops.student(teacher, studentId, { ...input, class_ref: "虚构二班", version: 1 }),
    403,
  );
  await denied(ops.student(admin, studentId, { ...input, class_ref: "虚构二班", version: 1 }), 409);
  await ops.student(teacher, studentId, {
    ...input, contacts: [{ name: "虚构联系人", phone: "00000000000", relation: "接送人" }],
  });
  await denied(ops.student(teacher, studentId, { ...input, name: "虚构另一个学生" }), 409);
  await denied(ops.student(teacher, studentId, { ...input, grade: "二年级" }), 409);
  await denied(ops.student(admin, otherStudent, { ...input, class_ref: "虚构二班", contacts: [] }), 409);
  const createdProfiles = await db.$queryRaw<{ student_id: string; version: number; saves: number }[]>`
    SELECT p.student_id, p.version, count(e.id)::int AS saves FROM campus_student_profiles p
      JOIN campus_directory_events e ON e.tenant_id=p.tenant_id AND e.campus_id=p.campus_id
      AND e.subject_id=p.student_id::text AND e.action='STUDENT_SAVED'
    WHERE p.tenant_id=${tenant}::uuid AND p.campus_id=${campus}::uuid
    GROUP BY p.student_id, p.version`;
  assert.deepEqual(createdProfiles.map(p => p.student_id).sort(), [studentId, otherStudent].sort());
  assert.ok(createdProfiles.every(p => p.version === 1 && p.saves === 1));
  const cipher = await db.$queryRaw<
    { private_payload: string }[]
  >`SELECT private_payload FROM campus_student_profiles WHERE tenant_id=${tenant}::uuid AND campus_id=${campus}::uuid`;
  assert.ok(
    cipher.every(
      (r) =>
        !r.private_payload.includes("00000000000") && !r.private_payload.includes("虚构联系人"),
    ),
  );
  const scope = {
    actor_id: adminId,
    tenant_id: tenant,
    campus_ids: [campus],
    capabilities: managedAccountCapabilities("INSTITUTION_ADMIN"),
  };
  const create = (role: "GUARDIAN" | "STAFF" | "INSTITUTION_ADMIN", extra: object = {}) => {
    const username = "virtual." + randomUUID();
    return store.createManagedAccount({
      actor_id: randomUUID(),
      username,
      normalized_username: username,
      display_name: "虚构新账号",
      password_hash: hash,
      role,
      scope,
      now: new Date(),
      ...extra,
    });
  };
  assert.equal((await create("GUARDIAN", { campus_id: campus })).result.ok, false);
  assert.equal(
    (await create("STAFF", { campus_id: west, class_refs: ["虚构一班"] })).result.ok,
    false,
  );
  assert.equal(
    (await create("STAFF", { campus_id: campus, class_refs: ["无权班级"] })).result.ok,
    false,
  );
  const staff = await create("STAFF", { campus_id: campus, class_refs: ["虚构一班"] });
  assert.equal(staff.result.ok, true);
  assert.ok(staff.account);
  assert.deepEqual(
    (await store.findByActorId(staff.account.actor_id))?.memberships[0]?.campus_ids,
    [campus],
  );
  const newMember = await db.membership.findFirstOrThrow({
    where: { tenantId: tenant, userId: staff.account.actor_id },
  });
  assert.equal(
    (await db.membershipClass.findMany({ where: { tenantId: tenant, membershipId: newMember.id } }))
      .length,
    1,
  );
  const parentUsername = "virtual." + randomUUID();
  const child = (await ops.list(admin)).students.find(s => s.id === studentId)!;
  const reviewed = { student_id: studentId, relation: "母亲", phone: "00000000000", confirmed: true,
    review: guardianReview(child,campus,parentUsername,"虚构新账号","00000000000","母亲") };
  const beforeInvalidBinding=await db.user.count();
  const missing = randomUUID();
  const scoped = { campus_id: campus, username: parentUsername, normalized_username: parentUsername };
  await denied(create("GUARDIAN",{...scoped,guardian:{...reviewed,student_id:missing,review:{...reviewed.review,student_id:missing}}}),404);
  await denied(create("GUARDIAN",{...scoped,guardian:{...reviewed,review:{...reviewed.review,student_version:child.version+1}}}),409);
  assert.equal((await create("GUARDIAN",{...scoped,guardian:{...reviewed,student_id:otherStudent}})).result.ok,false);
  assert.equal(await db.user.count(),beforeInvalidBinding);
  const created = await create("GUARDIAN", {
    campus_id: campus,
    username: parentUsername, normalized_username: parentUsername, guardian: reviewed,
  });
  assert.equal(created.result.ok, true);
  assert.ok(created.account);
  const parent: DirectoryContext = { ...admin, role: "parent", actorId: created.account.actor_id },
    parentData = await ops.list(parent);
  assert.deepEqual(
    parentData.students.map((s) => s.id),
    [studentId],
  );
  assert.deepEqual(parentData.students[0]?.contacts, []);
  assert.equal(parentData.students[0]?.bound_guardians[0]?.name, "虚构新账号");
  assert.equal(parentData.students[0]?.bound_guardians[0]?.contact_order, undefined);
  assert.equal((await ops.list(teacher)).students[0]?.bound_guardians[0]?.contact_order, 1);
  await store.updateProfile(parent.actorId, "虚构更新家长");
  assert.equal((await ops.list(teacher)).students[0]?.bound_guardians[0]?.name, "虚构更新家长");
  const emergency = { name: "模拟紧急联系人", phone: "00000000002" };
  await ops.contact(parent, "00000000001", 1, emergency);
  await ops.contact(parent, "00000000001", 1, emergency);
  assert.deepEqual((await ops.list(parent)).guardian_contact?.emergency_contact, emergency);
  await ops.contact(parent, "00000000001", 2);
  assert.deepEqual((await ops.list(parent)).guardian_contact?.emergency_contact, emergency);
  assert.ok(!JSON.stringify(await ops.list(teacher)).includes(emergency.name));
  assert.equal((await ops.list(teacher)).students[0]?.bound_guardians[0]?.phone, "00000000001");
  await denied(ops.student(parent, studentId, { ...input, version: 1 }), 403);
  const duplicateId = randomUUID();
  await ops.student(teacher, duplicateId, input);
  await denied(ops.removeStudent(parent, duplicateId, 1), 403);
  await denied(ops.removeStudent(western, duplicateId, 1), 404);
  await denied(ops.removeStudent(teacher, otherStudent, 1), 404);
  await denied(ops.removeStudent(teacher, duplicateId, 0), 409);
  await denied(ops.removeStudent(teacher, studentId, 1), 409);
  const present = await db.attendanceRecord.create({ data: {
    tenantId: tenant, campusId: campus, studentId: duplicateId, classRef: input.class_ref,
    serviceDate: new Date("2026-12-12"), status: "ARRIVED", arrivalTime: "09:05",
    recordedByMembershipId: teacherMember, updatedByMembershipId: teacherMember,
  } });
  await denied(ops.removeStudent(teacher, duplicateId, 1), 409);
  await db.attendanceRecord.updateMany({
    where: { tenantId: tenant, campusId: campus, id: present.id },
    data: { status: "DEPARTED", departureTime: "17:15" },
  });
  await ops.removeStudent(teacher, duplicateId, 1);
  assert.equal(await db.attendanceRecord.count({
    where: { tenantId: tenant, campusId: campus, studentId: duplicateId, status: "DEPARTED" },
  }), 1);
  assert.ok(!(await ops.list(teacher)).students.some(s => s.id === duplicateId));
  assert.ok(!(await ops.list(admin)).students.some(s => s.id === duplicateId));
  await denied(ops.removeStudent(teacher, duplicateId, 1), 404);
  await denied(ops.student(teacher, duplicateId, { ...input, version: 1 }), 404);
  assert.equal((await db.student.findFirstOrThrow({where:{tenantId:tenant,campusId:campus,id:duplicateId}})).status, "REMOVED");
  const removals = await db.$queryRaw<{n:number}[]>`SELECT count(*)::int n FROM campus_directory_events
    WHERE tenant_id=${tenant}::uuid AND campus_id=${campus}::uuid AND subject_id=${duplicateId}
      AND action='STUDENT_ARCHIVED' AND details->>'reason'='REMOVED'`;
  assert.equal(removals[0]?.n, 1);
  await denied(ops.list({ ...parent, campusId: west }), 403);
  const relation = await db.guardianRelationship.findFirstOrThrow({
    where: { tenantId: tenant, campusId: campus, studentId },
  });
  const date = new Date(
    new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai" }) + "T00:00:00.000Z",
  );
  await db.leaveRequest.create({
    data: {
      tenantId: tenant,
      campusId: campus,
      studentId,
      guardianRelationshipId: relation.id,
      requesterUserId: parent.actorId,
      startDate: date,
      endDate: date,
      reasonCategory: "FAMILY_ARRANGEMENT",
      status: "CONFIRMED",
      acknowledged: true,
      updatedByMembershipId: teacherMember,
    },
  });
  assert.equal((await ops.list(teacher)).students[0]?.attendance_status, "LEAVE");
  assert.equal((await ops.list(western)).students[0]?.attendance_status, "NORMAL");
  await ops.student(teacher, studentId, { ...input, record_status: "ARCHIVED", version: 1 });
  assert.equal((await ops.list(teacher)).students[0]?.record_status, "ARCHIVED");
  await denied(ops.student(teacher, studentId, input), 409);
  await ops.student(teacher, studentId, { ...input, version: 2 });
  assert.equal(
    await db.guardianRelationship.count({
      where: { tenantId: tenant, campusId: campus, studentId, status: "ACTIVE" },
    }),
    1,
  );
  await ops.staff(admin, teacherId, {
    education: "大学本科",
    phone: "00000000002",
    emergency_contact: { name: "虚构老师联系人", phone: "00000000003" },
    work_status: "ON_LEAVE",
    classes: ["虚构一班"],
    version: 0,
  });
  assert.equal(
    (await ops.list(admin)).staff.find((s) => s.actor_id === teacherId)?.work_status,
    "ON_LEAVE",
  );
  assert.deepEqual((await ops.list(teacher)).staff, []);
  await ops.staff(admin, teacherId, {
    education: "大学本科",
    phone: "00000000002",
    emergency_contact: { name: "虚构老师联系人", phone: "00000000003" },
    work_status: "NORMAL",
    classes: ["虚构一班", "虚构二班"],
    version: 1,
  });
  assert.equal((await ops.list(teacher)).students.length, 2);
  await ops.staff(admin, teacherId, {
    education: "大学本科",
    phone: "00000000002",
    emergency_contact: { name: "虚构老师联系人", phone: "00000000003" },
    work_status: "NORMAL",
    classes: ["虚构一班"],
    version: 2,
  });
  assert.equal((await ops.list(teacher)).students.length, 1);
  const events = await db.$queryRaw<
    { details: unknown }[]
  >`SELECT details FROM campus_directory_events WHERE tenant_id=${tenant}::uuid AND campus_id=${campus}::uuid AND subject_id=${teacherId} AND action='STAFF_SAVED' ORDER BY occurred_at DESC`;
  assert.deepEqual(events[0]?.details, {
    previous_classes: ["虚构一班", "虚构二班"],
    classes: ["虚构一班"],
  });

  const localChange = await store.createProfileChangeRequest(
    staff.account.actor_id,
    tenant,
    "虚构本校区更名",
    new Date(),
  );
  assert.equal(localChange.result.ok, true);
  assert.ok(localChange.request);
  const westStaff = await store.createManagedAccount({
    actor_id: randomUUID(),
    username: "virtual.west",
    normalized_username: "virtual.west",
    display_name: "虚构滨海老师",
    password_hash: hash,
    role: "STAFF",
    scope: { ...scope, campus_ids: [west] },
    campus_id: west,
    class_refs: ["虚构一班"],
    now: new Date(),
  });
  assert.equal(westStaff.result.ok, true);
  assert.ok(westStaff.account);
  const westChange = await store.createProfileChangeRequest(
    westStaff.account.actor_id,
    tenant,
    "虚构其他校区更名",
    new Date(),
  );
  assert.ok(westChange.request);
  assert.deepEqual(
    (await store.listProfileChangeRequests(tenant, [campus])).map((r) => r.id),
    [localChange.request.id],
  );
  assert.deepEqual(
    (await store.listProfileChangeRequests(tenant, [west])).map((r) => r.id),
    [westChange.request.id],
  );
  const wrongReview = await store.reviewProfileChangeRequest({
    requestId: westChange.request.id,
    tenantId: tenant,
    campusIds: [campus],
    reviewerId: adminId,
    expectedVersion: 1,
    approved: true,
    now: new Date(),
  });
  assert.equal(wrongReview.ok, false);
  if (!wrongReview.ok) assert.equal(wrongReview.reason, "PROFILE_CHANGE_NOT_FOUND");
  const api = await createApiApp({
    campusDirectoryOperations: ops,
    inviteAuthService: new InviteAuthService(configurations,undefined,undefined,store),
  });
  await api.listen(0, "127.0.0.1");
  t.after(() => api.close());
  const origin = "http://127.0.0.1:" + (api.getHttpServer().address() as { port: number }).port;
  const login = await fetch(origin + "/identity/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "directory.INSTITUTION_ADMIN", password: "Synthetic2026" }),
  });
  const token = ((await login.json()) as { data: { access_token: string } }).data.access_token;
  const headers = { authorization: "Bearer " + token };
  const me = await fetch(origin + "/me", { headers });
  assert.equal(me.status, 200);
  const meData = (await me.json()) as { data: { memberships: { campus_ids: string[] }[] } };
  assert.deepEqual(meData.data.memberships[0]?.campus_ids, [campus]);
  const westMe = await fetch(origin + "/me", {
    headers: { ...headers, "x-campus-selection": west },
  });
  assert.deepEqual(((await westMe.json()) as typeof meData).data.memberships[0]?.campus_ids, [
    west,
  ]);
  const catalog = await fetch(origin + "/identity/campuses", { headers });
  assert.equal(
    ((await catalog.json()) as { data: { campuses: unknown[] } }).data.campuses.length,
    2,
  );
  const forbidden = await fetch(origin + "/admin/directory", {
    headers: { ...headers, "x-campus-selection": randomUUID() },
  });
  assert.equal(forbidden.status, 403);
  const selected = await fetch(origin + "/admin/directory", {
    headers: { ...headers, "x-campus-selection": west },
  });
  assert.equal(selected.status, 200);
  assert.deepEqual(
    ((await selected.json()) as { data: DirectoryPayload }).data.students.map((s) => s.id),
    [studentId],
  );
  const currentChild = (await ops.list(admin)).students.find(s => s.id === studentId)!;
  const nativeCreate=await fetch(origin+"/admin/directory/accounts",{method:"POST",headers:{...headers,"content-type":"application/json","x-campus-selection":campus},
    body:JSON.stringify({username:"virtual.native.parent",display_name:"虚构小程序家长",password:"Synthetic2026",role:"GUARDIAN",campus_id:campus,guardian:{student_id:studentId,relation:"父亲",phone:"00000000004",confirmed:true,review:guardianReview(currentChild,campus,"virtual.native.parent","虚构小程序家长","00000000004","父亲")}})});
  assert.equal(nativeCreate.status,201);
  const removable = randomUUID();
  await ops.student(admin, removable, input);
  const remove = (path: "admin" | "staff", value: object) =>
    fetch(origin + "/" + path + "/directory/students/" + removable + "/remove", {
      method: "POST", headers: { ...headers, "content-type": "application/json", "x-campus-selection": campus },
      body: JSON.stringify(value),
    });
  assert.equal((await remove("staff", { version: 1 })).status, 403);
  assert.equal((await remove("admin", { version: 1, campus_id: campus })).status, 400);
  assert.equal((await remove("admin", { version: 1 })).status, 201);
  assert.equal((await remove("admin", { version: 1 })).status, 404);
  const writes = await Promise.all(
    [1, 2].map(() =>
      fetch(origin + "/admin/directory/students/" + studentId, {
        method: "POST",
        headers: { ...headers, "content-type": "application/json", "x-campus-selection": campus },
        body: JSON.stringify({ ...input, version: 3 }),
      }),
    ),
  );
  assert.deepEqual(writes.map((r) => r.status).sort(), [201, 409]);
  await db.student.updateMany({
    where: { tenantId: tenant, campusId: campus, classRef: input.class_ref, status: "ACTIVE" },
    data: { status: "ARCHIVED" },
  });
  await db.$executeRaw`UPDATE campus_classes SET status='ARCHIVED'
    WHERE tenant_id=${tenant}::uuid AND campus_id=${campus}::uuid AND class_ref=${input.class_ref}`;
  const historical = await create("STAFF", { campus_id: campus, class_refs: [input.class_ref] });
  assert.deepEqual(historical.result, { ok: false, reason: "FORBIDDEN_SCOPE" });
});

test("five-campus bootstrap changes only the reviewed synthetic tenant and owner scope and retains all existing records",async t=>{
 const url=process.env.DATABASE_URL;assert.ok(url);assert.equal(new URL(url).port,"56448");
 const db=new PrismaClient({adapter:new PrismaPg({connectionString:url})});t.after(()=>db.$disconnect());
 const tenant=randomUUID(),actor=randomUUID(),other=randomUUID(),member=randomUUID(),otherMember=randomUUID();
 const campusIds=[randomUUID(),randomUUID(),randomUUID()],names=["同芯试用合成校区","合成试用校区 A1580","微信审核合成校区 A1580"];
 await db.tenant.create({data:{id:tenant,slug:"bootstrap-"+tenant,name:"虚构初始化机构",status:"ACTIVE"}});
 await db.user.createMany({data:[actor,other].map(id=>({id,status:"ACTIVE"}))});
 await db.campus.createMany({data:campusIds.map((id,i)=>({id,tenantId:tenant,name:names[i]!,status:"ACTIVE"}))});
 await db.membership.createMany({data:[{tenantId:tenant,id:member,userId:actor,status:"ACTIVE",role:"INSTITUTION_ADMIN"},{tenantId:tenant,id:otherMember,userId:other,status:"ACTIVE",role:"STAFF"}]});
 await db.membershipCampus.createMany({data:[{tenantId:tenant,membershipId:member,campusId:campusIds[2]!},{tenantId:tenant,membershipId:otherMember,campusId:campusIds[1]!}]});
 const student=randomUUID();await db.student.create({data:{tenantId:tenant,campusId:campusIds[1]!,id:student,displayRef:"虚构保留学生",status:"ACTIVE",classRef:"虚构保留班级"}});
 await db.membershipClass.create({data:{tenantId:tenant,campusId:campusIds[1]!,membershipId:otherMember,classRef:"虚构保留班级"}});
 const before=await db.student.findUniqueOrThrow({where:{tenantId_campusId_id:{tenantId:tenant,campusId:campusIds[1]!,id:student}}});
 const sql=await readFile(resolve("scripts/bootstrap-tongxin-campuses.sql"),"utf8");
 await db.$transaction(async tx=>{
  await tx.$executeRawUnsafe("SET LOCAL lock_timeout='5s'");
  await tx.$queryRaw`SELECT set_config('tongxin.owner_tenant',${tenant},true),set_config('tongxin.owner_actor',${actor},true)`;
  await tx.$executeRawUnsafe(sql);
 },{isolationLevel:"Serializable"});
 const campuses=await db.campus.findMany({where:{tenantId:tenant}});
 assert.deepEqual(campuses.map(c=>c.name).sort(),["四小校区","滨海校区","八小校区","五小校区","后港校区"].sort());
 assert.equal((await db.membershipCampus.count({where:{tenantId:tenant,membershipId:member}})),5);
 assert.deepEqual((await db.membershipCampus.findMany({where:{tenantId:tenant,membershipId:otherMember}})).map(m=>m.campusId),[campusIds[1]]);
 assert.deepEqual(await db.student.findUniqueOrThrow({where:{tenantId_campusId_id:{tenantId:tenant,campusId:campusIds[1]!,id:student}}}),before);
 assert.equal((await db.$queryRaw<{class_ref:string}[]>`SELECT class_ref FROM campus_classes WHERE tenant_id=${tenant}::uuid AND campus_id=${campusIds[1]}::uuid`)[0]?.class_ref,"虚构保留班级");
 await assert.rejects(db.$transaction(async tx=>{
  await tx.$queryRaw`SELECT set_config('tongxin.owner_tenant',${tenant},true),set_config('tongxin.owner_actor',${actor},true)`;
  await tx.$executeRawUnsafe(sql);
 }));
 assert.equal((await db.campus.count({where:{tenantId:tenant}})),5);
});

test("runtime grants permit required directory writes without deletion of profiles or audit records",async t=>{
 const url=process.env.DATABASE_URL;assert.ok(url);assert.equal(new URL(url).port,"56448");
 const db=new PrismaClient({adapter:new PrismaPg({connectionString:url})});t.after(()=>db.$disconnect());
 await db.$executeRawUnsafe("CREATE ROLE enhe_trial_app_a1485 NOLOGIN");
 const sql=await readFile(resolve("scripts/grant-tongxin-community-directory.sql"),"utf8");
 for(const statement of sql.split(";").map(s=>s.trim()).filter(Boolean)){
  assert.match(statement,/^GRANT (SELECT|INSERT|UPDATE|DELETE|,| )+ ON public\.[a-z_,. ]+ TO enhe_trial_app_a1485$/u);
  await db.$executeRawUnsafe(statement);
 }
 const rights=await db.$queryRaw<{read:boolean;write:boolean;remove_profile:boolean;remove_audit:boolean;assign_class:boolean;superuser:boolean}[]>`SELECT
 has_table_privilege('enhe_trial_app_a1485','public.campus_student_profiles','SELECT') AS read,
 has_table_privilege('enhe_trial_app_a1485','public.campus_student_profiles','UPDATE') AS write,
 has_table_privilege('enhe_trial_app_a1485','public.campus_student_profiles','DELETE') AS remove_profile,
 has_table_privilege('enhe_trial_app_a1485','public.campus_directory_events','DELETE') AS remove_audit,
 has_table_privilege('enhe_trial_app_a1485','public.membership_classes','DELETE') AS assign_class,
 (SELECT rolsuper FROM pg_roles WHERE rolname='enhe_trial_app_a1485') AS superuser`;
 assert.deepEqual(rights,[{read:true,write:true,remove_profile:false,remove_audit:false,assign_class:true,superuser:false}]);
});
