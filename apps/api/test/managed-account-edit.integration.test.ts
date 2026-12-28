import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID, randomBytes } from "node:crypto";
import { writeFile, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { AddressInfo } from "node:net";
import { PrismaPg } from "@prisma/adapter-pg";
import { parseDirectoryClassList, parseDirectoryPayload, parseManagedAccountEditDetail, parseManagedAccountEditReceipt } from "@student-care/contracts";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { LicensingStore } from "../src/modules/licensing/store.js";
import { LicensingError } from "../src/modules/licensing/types.js";
import { PrismaInviteSessionStore } from "../src/nest/prisma-invite-session.store.js";
import { createApiApp } from "../src/nest/api-app.js";
import { createProductionApiOptions } from "../src/nest/production-api-options.js";
import { createInvitePasswordHash, type InviteAccountConfiguration } from "../src/nest/invite-auth.service.js";
import { managedAccountCapabilities } from "../src/nest/invite-account.store.js";

test("persisted account editor changes campus/classes atomically, revokes old sessions and retains historical foreign keys", { skip: !process.env.ACCOUNT_EDIT_DATABASE_URL }, async (t) => {
  const url = new URL(process.env.ACCOUNT_EDIT_DATABASE_URL!);
  assert.equal(url.hostname, "127.0.0.1"); assert.equal(url.port, "56543");
  const privateRoot = resolve(process.env.ACCOUNT_EDIT_PRIVATE!);
  assert(privateRoot.includes("account-edit-private"));
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) });
  const tenant = randomUUID(), campuses = Array.from({ length: 5 }, () => randomUUID()), stamp = randomBytes(4).toString("hex");
  const password = randomBytes(24).toString("base64url") + "A1", hash = await createInvitePasswordHash(password);
  const admin = randomUUID(), teacher = randomUUID(), limited = randomUUID(), parent = randomUUID(), adminTarget = randomUUID();
  const teacherMember = randomUUID(), classes = campuses.map((_, i) => ["虚构校区" + i + "一班", "虚构校区" + i + "二班"]);
  const key = resolve(privateRoot, "directory.key"); await writeFile(key, randomBytes(32).toString("base64"));
  const oldKey = process.env.DIRECTORY_PRIVATE_KEY_FILE;
  const oldMediaKey = process.env.CAMPUS_CONTENT_PRIVATE_KEY_FILE;
  process.env.DIRECTORY_PRIVATE_KEY_FILE = key;
  process.env.CAMPUS_CONTENT_PRIVATE_KEY_FILE = key;
  let app: Awaited<ReturnType<typeof createApiApp>> | undefined;
  try {
    await db.tenant.create({ data: { id: tenant, name: "虚构账号编辑验收机构", slug: "account-edit-" + stamp, status: "ACTIVE" } });
    await db.organizationLicense.create({
      data: { tenantId: tenant, startsAt: new Date(Date.now() - 3600000), endsAt: new Date(Date.now() + 86400000), features: ["core", "fees"] },
    });
    await db.campus.createMany({ data: campuses.map((id, i) => ({ id, tenantId: tenant, name: ["四小校区", "滨海校区", "八小校区", "五小校区", "后港校区"][i]!, status: "ACTIVE" })) });
    const configs: InviteAccountConfiguration[] = [];
    for (const [id, role, ids, label] of [[admin, "INSTITUTION_ADMIN", campuses, "admin"], [teacher, "STAFF", [campuses[0]!], "teacher"], [limited, "INSTITUTION_ADMIN", [campuses[0]!], "limited"], [parent, "GUARDIAN", [campuses[0]!], "parent"], [adminTarget, "INSTITUTION_ADMIN", [campuses[0]!], "other-admin"]] as const) {
      const member = id === teacher ? teacherMember : randomUUID();
      await db.user.create({ data: { id, status: "ACTIVE" } });
      await db.membership.create({ data: { tenantId: tenant, id: member, userId: id, role, status: "ACTIVE" } });
      await db.membershipCampus.createMany({ data: ids.map(campusId => ({ tenantId: tenant, membershipId: member, campusId })) });
      configs.push({ username: "synthetic.edit." + label + "." + stamp, password_hash: hash, identity: { actor_id: id, display_name: "虚构编辑" + label }, memberships: [{ tenant_id: tenant, campus_ids: ids, status: "ACTIVE", capabilities: managedAccountCapabilities(role) }] });
    }
    await db.membershipClass.create({ data: { tenantId: tenant, membershipId: teacherMember, campusId: campuses[0]!, classRef: classes[0]![0]! } });
    const options = createProductionApiOptions(db, configs, { tenant_id: tenant, actor_id: admin });
    const directory = options.campusDirectoryOperations!;
    for (let i = 0; i < campuses.length; i++) for (const name of classes[i]!) await directory.createClass({ tenantId: tenant, campusId: campuses[i]!, actorId: admin, role: "admin" }, name);
    const student = randomUUID();
    await directory.student({ tenantId: tenant, campusId: campuses[0]!, actorId: admin, role: "admin" }, student, { name: "虚构编辑测试孩子", age: 8, gender: "UNDISCLOSED", school: "虚构学校", grade: "二年级", class_ref: classes[0]![0]!, care_type: "LUNCH", contacts: [], emergency_contact: { name: "", phone: "" }, record_status: "ACTIVE", version: 0 });
    const history = await db.attendanceRecord.create({ data: { tenantId: tenant, campusId: campuses[0]!, studentId: student, classRef: classes[0]![0]!, serviceDate: new Date("2026-12-01"), status: "ARRIVED", arrivalTime: "15:30", recordedByMembershipId: teacherMember, updatedByMembershipId: teacherMember } });
    app = await createApiApp(options); await app.listen(0, "127.0.0.1"); let origin = "http://127.0.0.1:" + (app.getHttpServer().address() as AddressInfo).port;
    const tokens = new Map<string, string>();
    async function login(actor: string) { const c = configs.find(c => c.identity.actor_id === actor)!; const r = await fetch(origin + "/identity/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: c.username, password }) }); assert.equal(r.status, 200); const p = await r.json() as { data: { access_token: string } }; tokens.set(actor, p.data.access_token); return p.data.access_token; }
    async function request(method: string, path: string, body?: unknown, actor = admin, campus: string = campuses[0]!) { const r = await fetch(origin + path, { method, headers: { authorization: "Bearer " + tokens.get(actor), "x-campus-selection": campus, ...(body ? { "content-type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, body: await r.json() as { data?: unknown; error?: { code: string } } }; }
    for (const actor of [admin, teacher, limited, parent]) await login(actor);
    const target = "/identity/managed-accounts/" + teacher + "?tenant_id=" + tenant;
    const initial = await request("GET", target); assert.equal(initial.status, 200);
    const detail = parseManagedAccountEditDetail(initial.body.data); assert(detail); assert.equal(detail.campus_choices.length, 5); assert.equal(detail.campus_choices[1]!.class_refs.length, 2);
    const input = { display_name: "虚构编辑后老师", campus_id: campuses[0]!, class_refs: [classes[0]![1]!], revision: detail.revision };
    assert.equal((await request("GET", target, undefined, teacher)).status, 403); assert.equal((await request("GET", target, undefined, parent)).status, 403);
    assert.equal((await request("PATCH", target, { ...input, campus_id: campuses[1], class_refs: classes[1] }, limited)).status, 403);
    assert.equal((await request("PATCH", target, { ...input, campus_id: campuses[1] })).status, 403);
    assert.equal((await request("PATCH", target, { ...input, role: "INSTITUTION_ADMIN" })).status, 400);
    const same = await request("PATCH", target, input); assert.equal(same.status, 200); assert(parseManagedAccountEditReceipt(same.body.data));
    assert.equal((await request("GET", "/me", undefined, teacher)).status, 401); await login(teacher);
    assert.equal((await request("PATCH", target, input)).status, 409);
    const current = parseManagedAccountEditDetail((await request("GET", target)).body.data); assert(current); assert.deepEqual(current.class_refs, input.class_refs);
    // Even a former membership makes this a shared account. An unselected login
    // must not automatically inherit the new campus when only one org is active.
    const otherTenant = randomUUID(), otherCampus = randomUUID(), otherParentMember = randomUUID();
    await db.tenant.create({ data: { id: otherTenant, name: "模拟其他机构", slug: "other-" + stamp, status: "ACTIVE" } });
    await db.campus.create({ data: { tenantId: otherTenant, id: otherCampus, name: "模拟外校", status: "ACTIVE" } });
    await db.membership.create({ data: { tenantId: otherTenant, id: randomUUID(), userId: teacher, role: "STAFF", status: "REVOKED" } });
    assert.ok(await db.inviteAuthSession.count({ where: { userId: teacher, selectedTenantId: null } }));
    const moved = await request("PATCH", target, { ...input, revision: current.revision, campus_id: campuses[1], class_refs: classes[1] }); assert.equal(moved.status, 200);
    assert.equal((await request("GET", "/me", undefined, teacher)).status, 401); await login(teacher);
    assert.equal((await request("GET", "/staff/directory", undefined, teacher)).status, 403); assert.equal((await request("GET", "/staff/directory", undefined, teacher, campuses[1]!)).status, 200);
    const old = await db.membership.findUniqueOrThrow({ where: { tenantId_id: { tenantId: tenant, id: teacherMember } } }); assert.equal(old.status, "REVOKED");
    assert.deepEqual(await db.attendanceRecord.findUnique({ where: { tenantId_campusId_id: { tenantId: tenant, campusId: campuses[0]!, id: history.id } } }), history);
    assert.equal((await db.membershipCampus.count({ where: { tenantId: tenant, membershipId: teacherMember } })), 1);
    const audit = await db.$queryRaw<{ campus_id: string; actor_user_id: string }[]>`SELECT campus_id,actor_user_id FROM campus_account_security_events WHERE tenant_id=${tenant}::uuid AND subject_id=${teacher}::uuid AND action='ACCOUNT_CHANGED' ORDER BY campus_id`;
    assert.equal(audit.length, 3); assert(audit.every(a => a.actor_user_id === admin)); assert.equal(audit.filter(a => a.campus_id === campuses[0]).length, 2); assert.equal(audit.filter(a => a.campus_id === campuses[1]).length, 1);
    const parentPath = "/identity/managed-accounts/" + parent + "?tenant_id=" + tenant, parentDetail = parseManagedAccountEditDetail((await request("GET", parentPath)).body.data); assert(parentDetail); assert.equal(parentDetail.campus_change_allowed, false);
    assert.equal((await request("PATCH", parentPath, { display_name: "虚构家长新姓名", campus_id: campuses[1], class_refs: [], revision: parentDetail.revision })).status, 409);
    assert.equal((await request("PATCH", parentPath, { display_name: "虚构家长新姓名", campus_id: campuses[0], class_refs: [], revision: parentDetail.revision })).status, 200);
    assert.equal((await request("GET", "/identity/managed-accounts/" + admin + "?tenant_id=" + tenant)).status, 409);
    await app.close(); app = await createApiApp(createProductionApiOptions(db, configs, { tenant_id: tenant, actor_id: admin })); await app.listen(0, "127.0.0.1"); origin = "http://127.0.0.1:" + (app.getHttpServer().address() as AddressInfo).port;
    await login(teacher); assert.equal((await request("GET", "/staff/directory", undefined, teacher, campuses[1]!)).status, 200);
    assert.equal((await request("GET", target, undefined, admin)).status, 403);
    await login(admin);
    const campusB = campuses[1]!;
    const classPath = "/admin/directory/classes";
    const listClass = async () => {
      const response = await request("GET", classPath, undefined, admin, campusB);
      assert.equal(response.status, 200);
      const list = parseDirectoryClassList(response.body.data);
      assert(list);
      return list.classes.find((cls) => cls.ref === classes[1]![0]!)!;
    };
    const staffInput = async () => {
      const response = await request("GET", "/admin/directory", undefined, admin, campusB);
      assert.equal(response.status, 200);
      const staff = parseDirectoryPayload(response.body.data)?.staff.find((member) => member.actor_id === teacher);
      assert(staff);
      const { actor_id, account_status, name, ...input } = staff;
      assert.equal(actor_id, teacher);
      assert.equal(account_status, "ACTIVE");
      assert.equal(name, current.display_name);
      return input;
    };
    const oldClass = await listClass();
    const oldProfile = await staffInput();
    const classInput = (cls: Awaited<ReturnType<typeof listClass>>, teacher_actor_ids: string[]) => ({
      class_ref: cls.ref, name: cls.name, version: cls.version, teacher_actor_ids,
      assignment_revision: cls.assignment_revision,
    });
    const profilePath = "/admin/directory/staff/" + teacher;
    assert.equal((await request("POST", profilePath, { ...oldProfile, classes: [classes[1]![1]!] }, admin, campusB)).status, 201);
    assert.equal((await request("POST", classPath + "/rename", classInput(oldClass, [teacher]), admin, campusB)).status, 409);
    const currentClass = await listClass();
    assert.deepEqual(currentClass.teachers, []);
    const currentProfile = await staffInput();
    assert.equal((await request("POST", classPath + "/rename", classInput(currentClass, [teacher]), admin, campusB)).status, 201);
    assert.equal((await request("POST", profilePath, currentProfile, admin, campusB)).status, 409);
    assert.deepEqual((await listClass()).teachers.map(({ actor_id }) => actor_id), [teacher]);
    assert.equal((await request("GET", "/staff/directory", undefined, teacher, campusB)).status, 200);

    const otherMember = randomUUID();
    await assert.rejects(
      db.membership.create({ data: { tenantId: tenant, id: otherMember, userId: teacher, role: "STAFF", status: "SUSPENDED" } }),
      { code: "P2002" },
    );
    const statusPath = "/identity/managed-accounts/" + teacher + "/status?tenant_id=" + tenant;
    const selfPath = "/identity/managed-accounts/" + admin + "/status?tenant_id=" + tenant;
    assert.equal((await request("PATCH", selfPath, { status: "REVOKED" }, admin, campusB)).status, 409);
    assert.equal((await request("PATCH", statusPath, { status: "REVOKED" }, limited)).status, 403);
    assert.equal((await request("GET", "/staff/directory", undefined, teacher, campusB)).status, 200);
    // A restored membership must not reactivate another device's old login.
    const teacherDevice = await login(teacher);
    const teacherWeb = await login(teacher);
    assert.equal((await request("PATCH", statusPath, { status: "SUSPENDED" }, admin, campusB)).status, 200);
    assert.equal((await request("GET", "/me", undefined, teacher)).status, 401);
    assert.equal((await request("PATCH", statusPath, { status: "ACTIVE" }, admin, campusB)).status, 200);
    for (const stale of [teacherDevice, teacherWeb]) {
      tokens.set(teacher, stale);
      assert.equal((await request("GET", "/staff/directory", undefined, teacher, campusB)).status, 401);
    }
    await login(teacher);
    assert.equal((await request("GET", "/staff/directory", undefined, teacher, campusB)).status, 200);
    assert.equal((await request("PATCH", statusPath, { status: "REVOKED" }, admin, campusB)).status, 200);
    assert.equal((await request("GET", "/me", undefined, teacher)).status, 401);
    assert.deepEqual(await db.attendanceRecord.findUnique({ where: { tenantId_campusId_id: { tenantId: tenant, campusId: campuses[0]!, id: history.id } } }), history);
    await login(limited);
    const campusesPath = "/admin/directory/campuses";
    assert.equal((await request("GET", campusesPath, undefined, admin)).status, 200);
    assert.equal((await request("GET", campusesPath, undefined, limited)).status, 403);
    const campusInput = { name: "虚构新增校区", campus_id: campuses[0] };
    assert.equal((await request("POST", campusesPath, campusInput, limited)).status, 403);
    assert.equal((await request("POST", campusesPath, campusInput, admin, campusB)).status, 409);
    assert.equal((await request("POST", campusesPath, campusInput, admin)).status, 201);
    assert.equal((await request("POST", campusesPath, campusInput, admin)).status, 409);
    const created = await db.campus.findFirstOrThrow({ where: { tenantId: tenant, name: campusInput.name } });
    assert.equal(created.publicProfileRef, null);
    assert.equal((await request("GET", "/admin/directory", undefined, admin, created.id)).status, 200);
    assert.equal((await request("GET", "/admin/directory", undefined, limited, created.id)).status, 403);
    assert.equal((await db.$queryRaw<{ count: number }[]>`SELECT count(*)::int AS count FROM campus_directory_events WHERE tenant_id=${tenant}::uuid AND campus_id=${created.id}::uuid AND action='CAMPUS_CREATED'`)[0]?.count, 1);
    await login(parent);
    const pointsPath = "/admin/directory/points";
    assert.equal((await request("GET", pointsPath)).status, 200);
    assert.equal((await request("GET", pointsPath, undefined, parent)).status, 403);
    const rule = { action: "SAVE_OPTION", campus_id: campuses[0], id: randomUUID(), version: 0, kind: "AWARD", label: "虚构阅读奖励", points: 10, active: true };
    const reward = { ...rule, id: randomUUID(), kind: "REDEEM", label: "虚构奖品", points: 7 };
    assert.equal((await request("POST", pointsPath, rule)).status, 201);
    assert.equal((await request("POST", pointsPath, reward)).status, 201);
    const award = { action: "APPLY", campus_id: campuses[0], id: randomUUID(), option_id: rule.id, option_version: 1, student_id: student };
    assert.equal((await request("POST", pointsPath, { ...award, campus_id: campusB }, admin, campusB)).status, 404);
    assert.equal((await request("POST", pointsPath, award)).status, 201);
    assert.equal((await request("POST", pointsPath, award)).status, 201);
    const redeem = { ...award, id: randomUUID(), option_id: reward.id };
    assert.equal((await request("POST", pointsPath, redeem)).status, 201);
    assert.equal((await request("POST", pointsPath, { ...redeem, id: randomUUID() })).status, 409);
    const points = (await request("GET", pointsPath)).body.data as { ranking: { student_id: string; score: number; balance: number }[]; history: unknown[] };
    assert.equal(points.ranking[0]?.student_id, student);
    assert.equal(points.ranking[0]?.score, 10);
    assert.equal(points.ranking[0]?.balance, 3);
    assert.equal(points.history.length, 2);
    const fees = "/admin/fees/collections";
    const parentFees = "/parent/fees/collections";
    const from = "2025-01-01", to = "2099-12-31";
    const second = randomUUID();
    await db.student.create({ data: { tenantId: tenant, campusId: campuses[0]!, id: second, classRef: classes[0]![1]!, status: "ACTIVE", displayRef: "虚构费用学生乙" } });
    const issue = {
      request_id: randomUUID(), campus_id: campuses[0], class_refs: [classes[0]![0]!],
      student_ids: [student, second], document_type: "BILL", title: "虚构批量账单", period: "2026-12",
      amount_minor: 35000, valid_from: from, valid_to: to, summary: "虚构费用，供本机测试。",
      qr_image: { mime: "image/png", base64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGMAAQAABQABDQottAAAAABJRU5ErkJggg==" },
    };
    assert.equal((await request("POST", fees, issue, parent)).status, 403);
    const invalidClass = await request("POST", fees, { ...issue, class_refs: [classes[1]![0]!] });
    assert.equal(invalidClass.status, 404);
    const createdFees = await request("POST", fees, issue);
    assert.equal(createdFees.status, 201, createdFees.body.error?.code);
    assert.deepEqual(createdFees.body.data, { count: 2 });
    assert.deepEqual((await request("POST", fees, issue)).body.data, { count: 2 });
    assert.equal((await request("POST", fees, { ...issue, amount_minor: 1 })).status, 409);
    const document = (await db.$queryRaw<{ id: string }[]>`SELECT id::text AS id FROM fee_documents WHERE tenant_id=${tenant}::uuid AND campus_id=${campuses[0]}::uuid AND student_id=${student}::uuid AND title=${issue.title}`)[0]!;
    const codePath = "/parent/fees/" + document.id + "/collection-code";
    const confirmPath = "/parent/fees/" + document.id + "/confirm";
    assert.equal((await request("GET", codePath, undefined, parent)).status, 404);
    assert.equal((await request("POST", confirmPath, { expected_version: 1 }, parent)).status, 404);
    const adminId = (await db.membership.findFirstOrThrow({ where: { tenantId: tenant, userId: admin } })).id;
    const application = randomUUID(), relation = randomUUID();
    await db.$executeRaw`INSERT INTO binding_applications (tenant_id,campus_id,id,applicant_user_id,onboarding_scope_ref,student_candidate_ref,status,version,reviewed_by_membership_id,reviewed_at,updated_at)
      VALUES (${tenant}::uuid,${campuses[0]}::uuid,${application}::uuid,${parent}::uuid,${randomUUID()}::uuid,${student}::uuid,'APPROVED',2,${adminId}::uuid,now(),now())`;
    await db.$executeRaw`INSERT INTO guardian_relationships (tenant_id,campus_id,id,binding_application_id,guardian_user_id,student_id,status,version,approved_by_membership_id,approved_at,updated_at)
      VALUES (${tenant}::uuid,${campuses[0]}::uuid,${relation}::uuid,${application}::uuid,${parent}::uuid,${student}::uuid,'ACTIVE',1,${adminId}::uuid,now(),now())`;
    assert.deepEqual((await request("GET", codePath, undefined, parent)).body.data, issue.qr_image);
    assert.equal((await request("POST", confirmPath, { expected_version: 2 }, parent)).status, 409);
    assert.equal((await request("POST", confirmPath, { expected_version: 1 }, parent)).status, 200);
    assert.equal((await request("POST", confirmPath, { expected_version: 1 }, parent)).status, 200);
    assert.equal((await request("GET", codePath, undefined, parent)).status, 404);
    assert.deepEqual((await request("GET", parentFees, undefined, parent)).body.data, [
      { id: document.id, version: 1, has_qr: true, confirmed: true },
    ]);
    const receipts = (await request("GET", fees)).body.data as { confirmations: { id: string }[] };
    assert.deepEqual(receipts.confirmations.map(row => row.id), [document.id]);
    assert.deepEqual((await db.$queryRaw<{ count: number }[]>`SELECT count(*)::int AS count FROM fee_ledger_entries WHERE tenant_id=${tenant}::uuid AND entry_type='PAYMENT'`)[0], { count: 0 });
    assert.equal((await request("POST", "/admin/fees/" + document.id + "/revoke", { expected_version: 1 })).status, 200);
    assert.equal((await request("GET", codePath, undefined, parent)).status, 404);

    // An explicit selection in a different organization survives the status changes.
    await db.membership.create({ data: { tenantId: otherTenant, id: otherParentMember, userId: parent, role: "GUARDIAN", status: "ACTIVE" } });
    await db.membershipCampus.create({ data: { tenantId: otherTenant, membershipId: otherParentMember, campusId: otherCampus } });
    const parentStatus = "/identity/managed-accounts/" + parent + "/status?tenant_id=" + tenant;
    const device = (selectedTenantId: string | null) => ({
      tokenHash: randomBytes(32).toString("hex"), selectedTenantId, userId: parent, expiresAt: new Date(Date.now() + 3600000),
    });
    const licensing = new LicensingStore(db);
    const sessions = new PrismaInviteSessionStore(db);
    // Exercise the production clock for the earlier login as well as the new one.
    const otherDevice = device(null);
    assert.equal(await sessions.create({
      tokenHash: otherDevice.tokenHash, actorId: parent, expiresAt: otherDevice.expiresAt,
    }), true);
    await licensing.select(parent, otherDevice.tokenHash, otherTenant);
    assert.equal(await licensing.getSelection(parent, otherDevice.tokenHash), otherTenant);
    await db.inviteAuthSession.createMany({ data: [device(tenant), device(null)] });
    // Session timestamps come from PostgreSQL. A skewed API clock must neither
    // revive a previous login nor block a new login after restoration.
    for (const [status, skew] of [
      ["SUSPENDED", -30_000], ["ACTIVE", -30_000],
      ["SUSPENDED", 30_000], ["ACTIVE", 30_000], ["REVOKED", 0],
    ] as const) {
      if (status !== "SUSPENDED") await db.inviteAuthSession.createMany({ data: [device(null), device(tenant)] });
      t.mock.timers.enable({ apis: ["Date"], now: Date.now() + skew });
      try {
        assert.equal((await request("PATCH", parentStatus, { status })).status, 200);
      } finally {
        t.mock.timers.reset();
      }
      assert.equal((await request("GET", "/me", undefined, parent)).status, 401);
      assert.equal(await db.inviteAuthSession.count({ where: { userId: parent } }), 1);
      assert.equal(await db.inviteAuthSession.count({ where: { tokenHash: otherDevice.tokenHash, selectedTenantId: otherTenant } }), 1);
      if (status === "ACTIVE") {
        await assert.rejects(licensing.select(parent, otherDevice.tokenHash, tenant),
          (e: unknown) => e instanceof LicensingError && e.code === "ORGANIZATION_RELOGIN_REQUIRED");
        assert.equal(await licensing.getSelection(parent, otherDevice.tokenHash), otherTenant);
        await licensing.select(parent, otherDevice.tokenHash, otherTenant);
        const fresh = device(null);
        assert.equal(await sessions.create({
          tokenHash: fresh.tokenHash, actorId: parent, expiresAt: fresh.expiresAt,
        }), true);
        await licensing.select(parent, fresh.tokenHash, tenant);
        assert.equal(await licensing.getSelection(parent, fresh.tokenHash), tenant);
      }
    }

    const keyStillValid = await readFile(key); assert(keyStillValid.length > 0);
  } finally {
    await app?.close(); await db.$disconnect(); await writeFile(key, "");
    if (oldKey === undefined) delete process.env.DIRECTORY_PRIVATE_KEY_FILE; else process.env.DIRECTORY_PRIVATE_KEY_FILE = oldKey;
    if (oldMediaKey === undefined) delete process.env.CAMPUS_CONTENT_PRIVATE_KEY_FILE; else process.env.CAMPUS_CONTENT_PRIVATE_KEY_FILE = oldMediaKey;
  }
});
