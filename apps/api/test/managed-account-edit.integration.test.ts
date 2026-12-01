import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID, randomBytes } from "node:crypto";
import { writeFile, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { AddressInfo } from "node:net";
import { PrismaPg } from "@prisma/adapter-pg";
import { parseManagedAccountEditDetail, parseManagedAccountEditReceipt } from "@student-care/contracts";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { createApiApp } from "../src/nest/api-app.js";
import { createProductionApiOptions } from "../src/nest/production-api-options.js";
import { createInvitePasswordHash, type InviteAccountConfiguration } from "../src/nest/invite-auth.service.js";
import { managedAccountCapabilities } from "../src/nest/invite-account.store.js";

test("persisted account editor changes campus/classes atomically, revokes old sessions and retains historical foreign keys", { skip: !process.env.ACCOUNT_EDIT_DATABASE_URL }, async () => {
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
  const oldKey = process.env.DIRECTORY_PRIVATE_KEY_FILE; process.env.DIRECTORY_PRIVATE_KEY_FILE = key;
  let app: Awaited<ReturnType<typeof createApiApp>> | undefined;
  try {
    await db.tenant.create({ data: { id: tenant, name: "虚构账号编辑验收机构", slug: "account-edit-" + stamp, status: "ACTIVE" } });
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
    async function request(method: string, path: string, body?: unknown, actor = admin, campus = campuses[0]!) { const r = await fetch(origin + path, { method, headers: { authorization: "Bearer " + tokens.get(actor), "x-campus-selection": campus, ...(body ? { "content-type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, body: await r.json() as { data?: unknown; error?: { code: string } } }; }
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
    const keyStillValid = await readFile(key); assert(keyStillValid.length > 0);
  } finally { await app?.close(); await db.$disconnect(); await writeFile(key, ""); if (oldKey === undefined) delete process.env.DIRECTORY_PRIVATE_KEY_FILE; else process.env.DIRECTORY_PRIVATE_KEY_FILE = oldKey; }
});
