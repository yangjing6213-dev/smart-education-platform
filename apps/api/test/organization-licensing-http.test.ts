import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import type { AddressInfo } from "node:net";
import type { TrustedAuthResult, TrustedMembership } from "@student-care/auth";
import { createApiApp } from "../src/nest/api-app.js";
import { createInvitePasswordHash, InviteAuthService } from "../src/nest/invite-auth.service.js";
import type { LicensingOperations } from "../src/modules/licensing/types.js";

test("business access stays in the selected organization; closed licenses and stale selections fail at HTTP", async () => {
  const a = randomUUID(),
    b = randomUUID(),
    user = randomUUID(),
    ca = randomUUID(),
    cb = randomUUID();
  let selected: string | null = null,
    state = "ACTIVE",
    unavailable = false;
  const auth: TrustedAuthResult = {
    trusted: true,
    session: {
      trusted: true,
      status: "ACTIVE",
      actor_id: user,
      expires_at: "2099-01-01T00:00:00Z",
    },
    identity: { actor_id: user, display_name: "模拟老师" },
    memberships: [
      { tenant_id: a, campus_ids: [ca], status: "ACTIVE", capabilities: ["identity:read"] },
      { tenant_id: b, campus_ids: [cb], status: "ACTIVE", capabilities: ["identity:read"] },
    ],
  };
  const store = {
    getSelection: async () => selected,
    effect: async () => {
      if (unavailable) throw Error();
      return { status: state, features: ["core"] };
    },
    listMemberships: async () =>
      auth.memberships.map((m) => ({
        id: m.tenant_id,
        role: "STAFF",
        name: "模拟",
        slug: m.tenant_id,
        publicRef: m.tenant_id,
      })),
    isOwner: async () => false,
  };
  const app = await createApiApp({
    licensing: store as unknown as LicensingOperations,
    getTrustedAuthResult: (r) => (r.headers.authorization ? auth : undefined),
  });
  try {
    await app.listen(0, "127.0.0.1");
    const base = "http://127.0.0.1:" + (app.getHttpServer().address() as AddressInfo).port;
    const get = (path: string, org?: string) =>
      fetch(base + path, {
        headers: {
          authorization: "Bearer " + "a".repeat(43),
          ...(org ? { "x-organization-selection": org } : {}),
        },
      });
    assert.equal((await get("/health")).status, 200);
    assert.equal((await get("/me")).status, 409);
    selected = a;
    const me = await get("/me", a);
    assert.equal(me.status, 200);
    assert.deepEqual(
      ((await me.json()) as { data: { memberships: TrustedMembership[] } }).data.memberships.map(
        (m) => m.tenant_id,
      ),
      [a],
    );
    assert.equal((await get("/me", b)).status, 409);
    state = "SUSPENDED";
    const denied = await get("/identity/managed-accounts", a);
    assert.equal(denied.status, 403);
    assert.equal(
      ((await denied.json()) as { error: { code: string } }).error.code,
      "ORGANIZATION_UNAVAILABLE",
    );
    assert.equal((await get("/licensing/context")).status, 200);
    unavailable = true;
    assert.equal((await get("/identity/managed-accounts", a)).status, 503);
    assert.equal((await get("/licensing/owner/organizations")).status, 401);
    assert.equal((await fetch(base + "/licensing/context")).status, 401);
  } finally {
    await app.close();
  }
});


test("platform credentials create a separate owner session and platform logout preserves the institution session", async (t) => {
  const tenant = randomUUID();
  const owner = randomUUID();
  const admin = randomUUID();
  const password = "SyntheticPlatformPwd123!";
  const passwordHash = await createInvitePasswordHash(password);
  const loginAccounts = [
    { actorId: owner, username: "synthetic-owner" },
    { actorId: admin, username: "synthetic-admin" },
  ];
  const inviteAuthService = new InviteAuthService(loginAccounts.map(({ actorId, username }) => ({
    username,
    password_hash: passwordHash,
    identity: { actor_id: actorId, display_name: username },
    memberships: [{ tenant_id: tenant, campus_ids: [], status: "ACTIVE", capabilities: ["identity:read"] }],
  })));
  let ownsPlatform = true;
  const organization = { id: tenant, name: "模拟机构", slug: "synthetic-org", role: "INSTITUTION_ADMIN" };
  const licensing = {
    isOwner: async (actorId: string) => ownsPlatform && actorId === owner,
    ownerList: async () => [organization],
    getSelection: async () => null,
    listMemberships: async () => [organization],
    effect: async () => ({ status: "ACTIVE", features: ["core"] }),
  };
  const app = await createApiApp({
    inviteAuthService,
    getTrustedAuthResult: (request) => inviteAuthService.getTrustedAuthResult(request),
    licensing: licensing as unknown as LicensingOperations,
  });
  t.after(() => app.close());
  await app.listen(0, "127.0.0.1");
  const base = "http://127.0.0.1:" + (app.getHttpServer().address() as AddressInfo).port;
  const call = (path: string, token?: string, body?: object) => fetch(base + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      ...(token ? { authorization: "Bearer " + token } : {}),
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const login = async (path: string, username: string) => {
    const response = await call(path, undefined, { username, password });
    assert.equal(response.status, 200);
    return ((await response.json()) as { data: { access_token: string } }).data.access_token;
  };
  assert.equal((await call("/licensing/owner/login", undefined, { username: "synthetic-admin", password })).status, 401);

  const institution = await login("/identity/login", "synthetic-owner");
  const regularContext = await call("/licensing/context", institution);
  assert.equal(regularContext.status, 200);
  assert.equal(((await regularContext.json()) as { data: { owner: boolean } }).data.owner, false);
  assert.equal((await call("/licensing/owner/organizations", institution)).status, 401);

  const platform = await login("/licensing/owner/login", "synthetic-owner");
  assert.notEqual(platform, institution);
  assert.equal((await call("/licensing/owner/context", platform)).status, 200);
  assert.equal((await call("/licensing/owner/organizations", platform)).status, 200);
  assert.equal((await call("/licensing/context", platform)).status, 401);
  assert.equal((await call("/me", platform)).status, 401);
  ownsPlatform = false;
  assert.equal((await call("/licensing/owner/organizations", platform)).status, 403);
  ownsPlatform = true;
  assert.equal((await call("/licensing/owner/logout", platform, {})).status, 200);
  assert.equal((await call("/licensing/owner/context", platform)).status, 401);
  assert.equal((await call("/licensing/context", institution)).status, 200);
});

import { createHash, randomBytes } from "node:crypto";
import { writeFile, mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  createSyntheticLicensingFixture,
  syntheticDatabase,
} from "./organization-licensing-fixture.js";
import { licensedDatabase } from "../src/nest/licensed-database.js";
import { businessScope } from "../src/nest/licensing-guard.js";
import { createProductionApiOptions } from "../src/nest/production-api-options.js";
const databaseUrl = process.env.LICENSING_TEST_DATABASE_URL;

test(
  "real PostgreSQL, invited credentials and legacy website/Mini routes: institution selection, role, fee, file and suspension",
  { skip: !databaseUrl },
  async (t) => {
    const db = syntheticDatabase(databaseUrl!);
    t.after(() => db.$disconnect());
    const f = await createSyntheticLicensingFixture(db);
    const directory = await mkdtemp(join(tmpdir(), "licensing-http-synthetic-"));
    const key = join(directory, "fixture.key");
    await writeFile(key, randomBytes(32).toString("base64"), { mode: 0o600 });
    const oldKey = process.env.DIRECTORY_PRIVATE_KEY_FILE,
      oldMedia = process.env.CAMPUS_CONTENT_PRIVATE_KEY_FILE;
    process.env.DIRECTORY_PRIVATE_KEY_FILE = key;
    process.env.CAMPUS_CONTENT_PRIVATE_KEY_FILE = key;
    const options = createProductionApiOptions(db, []);
    if (oldKey === undefined) delete process.env.DIRECTORY_PRIVATE_KEY_FILE;
    else process.env.DIRECTORY_PRIVATE_KEY_FILE = oldKey;
    if (oldMedia === undefined) delete process.env.CAMPUS_CONTENT_PRIVATE_KEY_FILE;
    else process.env.CAMPUS_CONTENT_PRIVATE_KEY_FILE = oldMedia;
    const app = await createApiApp({
      ...options,
      licensingEntries: {
        legacyPublicRef: f.a.publicRef,
        wechatCode: async ({ scene, page }) => {
          assert.equal(scene, f.a.slug);
          assert.equal(page, "pages/visitor/home/index");
          return Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jfvkAAAAASUVORK5CYII=",
            "base64",
          );
        },
      },
    });
    await app.listen(0, "127.0.0.1");
    t.after(() => app.close());
    const base = "http://127.0.0.1:" + (app.getHttpServer().address() as AddressInfo).port;
    const call = async <T = unknown>(
      path: string,
      expected: number,
      token?: string,
      b?: unknown,
      org?: string,
      method = b !== undefined ? "POST" : "GET",
    ) => {
      const response = await fetch(base + path, {
        method,
        headers: {
          ...(token ? { authorization: "Bearer " + token } : {}),
          ...(org ? { "x-organization-selection": org } : {}),
          ...(b === undefined ? {} : { "content-type": "application/json" }),
        },
        ...(b === undefined ? {} : { body: JSON.stringify(b) }),
      });
      const wire = (await response.json()) as { data: T; error?: { code: string } };
      assert.equal(
        response.status,
        expected,
        method +
          " " +
          path.split("?")[0] +
          " returned " +
          response.status +
          " " +
          (wire.error?.code ?? ""),
      );
      if (path.startsWith("/licensing/"))
        assert.match(response.headers.get("cache-control") ?? "", /no-store/);
      return wire.data;
    };
    const login = async (u: { username: string; password: string }) =>
      (
        await call<{ access_token: string }>("/identity/login", 200, undefined, {
          username: u.username,
          password: u.password,
        })
      ).access_token;
    const owner = (
      await call<{ access_token: string }>("/licensing/owner/login", 200, undefined, {
        username: f.owner.username,
        password: f.owner.password,
      })
    ).access_token,
      adminA = await login(f.a.admin),
      adminB = await login(f.b.admin),
      multi = await login(f.multi),
      teacher = await login(f.teacher),
      parent = await login(f.parent);
    const teacherAccess = await call<Record<string, unknown>>("/licensing/status", 200, teacher);
    assert.equal(teacherAccess.attendanceEnabled, true);
    for (const key of ["features", "plan", "endsAt", "contact"]) assert.equal(key in teacherAccess, false);
    const parentAccess = await call<Record<string, unknown>>("/licensing/status", 200, parent);
    assert.equal("attendanceEnabled" in parentAccess, false);
    const context = await call<{ owner: boolean }>("/licensing/owner/context", 200, owner);
    assert.equal(context.owner, true);
    await call("/admin/fees", 401, owner);
    await call("/licensing/owner/organizations", 401, adminA);
    await call("/licensing/owner/organizations", 401, teacher);
    await call("/me", 409, multi);
    await call("/licensing/select", 200, multi, { organizationId: f.a.id });
    await call("/admin/fees", 200, multi, undefined, f.a.id);
    await call("/licensing/select", 200, multi, { organizationId: f.b.id });
    await call("/admin/fees", 409, multi, undefined, f.a.id);
    await call("/admin/fees", 403, multi, undefined, f.b.id);
    const me = await call<{ memberships: { tenant_id: string }[] }>("/me", 200, multi);
    assert.deepEqual(
      me.memberships.map((m) => m.tenant_id),
      [f.b.id],
    );
    const aStudent = randomUUID(),
      bStudent = randomUUID();
    for (const [org, id] of [
      [f.a, aStudent],
      [f.b, bStudent],
    ] as const)
      await db.student.create({
        data: {
          id,
          tenantId: org.id,
          campusId: org.campusId,
          classRef: org.id === f.a.id ? "SYNTHETIC-A" : "SYNTHETIC-B",
          displayRef: "模拟学生",
          status: "ACTIVE",
        },
      });
    for (const [org, session, own, other, cls, otherCls] of [
      [f.a, adminA, aStudent, bStudent, "SYNTHETIC-A", "SYNTHETIC-B"],
      [f.b, adminB, bStudent, aStudent, "SYNTHETIC-B", "SYNTHETIC-A"],
    ] as const) {
      const directory = JSON.stringify(await call("/admin/directory", 200, session));
      assert.ok(directory.includes(own) && !directory.includes(other));
      const stats = JSON.stringify(await call("/admin/campus-statistics", 200, session));
      assert.ok(stats.includes(cls) && !stats.includes(otherCls));
      const otherOrg = org.id === f.a.id ? f.b : f.a;
      const wrongCampus = await fetch(base + "/admin/directory", {
        headers: { authorization: "Bearer " + session, "x-campus-selection": otherOrg.campusId },
      });
      assert.equal(wrongCampus.status, 403);
    }
    await call("/staff/notices", 403, teacher, { templateCode: "INSTITUTION_ANNOUNCEMENT" });
    const author = await db.membership.findFirstOrThrow({
      where: { tenantId: f.a.id, userId: f.teacher.id },
    });
    const note = await db.notice.create({
      data: {
        tenantId: f.a.id,
        campusId: f.a.campusId,
        createdByMembershipId: author.id,
        templateCode: "INSTITUTION_ANNOUNCEMENT",
        target: "INSTITUTION",
        status: "SUBMITTED",
        published: false,
        version: 1,
      },
    });
    assert.ok(JSON.stringify(await call("/staff/notices/review", 200, adminA)).includes(note.id));
    assert.ok(!JSON.stringify(await call("/staff/notices/review", 200, adminB)).includes(note.id));
    const bill = {
      student_id: aStudent,
      document_type: "BILL",
      title: "模拟甲机构账单",
      period: "2026-12",
      amount_minor: 100,
      valid_from: "2026-12-01",
      valid_to: "2026-12-31",
      summary: "授权验收合成记录",
    };
    const bulk = {
      document_type: bill.document_type,
      title: bill.title,
      period: bill.period,
      amount_minor: bill.amount_minor,
      valid_from: bill.valid_from,
      valid_to: bill.valid_to,
      summary: bill.summary,
      request_id: randomUUID(),
      campus_id: f.a.campusId,
      student_ids: [aStudent, bStudent],
      class_refs: [],
      qr_image: null,
    };
    await call("/admin/fees/collections", 404, adminA, bulk);
    assert.equal(await db.feeDocument.count({ where: { tenantId: f.a.id } }), 0);
    await call("/admin/fees/collections", 201, adminA, {
      ...bulk,
      request_id: randomUUID(),
      student_ids: [aStudent],
    });
    assert.equal(await db.feeDocument.count({ where: { tenantId: f.a.id } }), 1);
    assert.equal(await db.feeDocument.count({ where: { tenantId: f.b.id } }), 0);
    const created = await call<{ id: string }>("/admin/fees", 201, adminA, bill);
    assert.ok(created.id);
    const listA = await call("/admin/fees", 200, adminA),
      listB = await call("/admin/fees", 200, adminB);
    assert.ok(JSON.stringify(listA).includes(created.id));
    assert.ok(!JSON.stringify(listB).includes(created.id));
    await call("/admin/fees", 404, adminA, { ...bill, student_id: bStudent });
    await call("/admin/fees/" + created.id + "/revoke", 404, adminB, { expected_version: 1 });
    const bytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1]);
    const intent = await call<{ file: { id: string }; intent: { token: string } }>(
      "/files/intents",
      201,
      adminA,
      {
        declared_purpose: "ACTIVITY_MEDIA",
        mime_type: "image/png",
        size_bytes: bytes.length,
        checksum: createHash("sha256").update(bytes).digest("hex"),
      },
    );
    await call("/files/" + intent.file.id + "/complete", 200, adminA, {
      upload_intent: intent.intent.token,
      bytes_base64: bytes.toString("base64"),
    });
    const link = await call<{ read_link: string; expires_at: string }>(
      "/files/" + intent.file.id + "/read-link",
      200,
      adminA,
      {},
    );
    assert.ok(Date.parse(link.expires_at) <= Date.now() + 60_000);
    const privatePath =
      "/files/" + intent.file.id + "/read?read_token=" + encodeURIComponent(link.read_link);
    await call(privatePath, 200, adminA);
    const otherRead = await fetch(base + privatePath, {
      headers: { authorization: "Bearer " + adminB },
    });
    assert.ok([403, 404].includes(otherRead.status));
    const control = "/licensing/owner/organizations/" + f.a.id + "/state";
    await call(control, 200, owner, {
      action: "SUSPEND",
      reason: "模拟暂停",
      requestId: randomUUID(),
    });
    await call(privatePath, 403, adminA);
    await call("/admin/fees", 403, adminA);
    await call("/public/content/gallery?public_ref=" + f.a.publicRef, 403);
    assert.equal((await call<{ attendanceEnabled: boolean }>("/licensing/status", 200, teacher)).attendanceEnabled, false);
    await call("/licensing/status", 200, adminA);
    await call("/admin/fees", 200, adminB);
    const visitor = await call<{ available: boolean; brand: Record<string, string> }>(
      "/licensing/public/" + f.a.slug,
      200,
    );
    assert.equal(visitor.available, false);
    assert.ok(!visitor.brand.hero);
    await call(control, 200, owner, {
      action: "RESUME",
      reason: "模拟恢复",
      requestId: randomUUID(),
    });
    await call("/admin/fees", 200, adminA);
    await call(control, 200, owner, {
      action: "CONFIGURE",
      features: ["core"],
      reason: "模拟按模块授权",
      requestId: randomUUID(),
    });
    await call("/admin/fees", 403, adminA);
    await call("/staff/teacher-attendance", 403, teacher);
    assert.equal((await call<{ attendanceEnabled: boolean }>("/licensing/status", 200, teacher)).attendanceEnabled, false);
    await call("/identity/managed-accounts?tenant_id=" + f.a.id, 200, adminA);
    await call("/licensing/owner/organizations/" + f.a.id + "/entry-code", 200, owner, {});
    await call("/licensing/public-entry", 200);
    await call("/licensing/public-ref/" + f.a.publicRef, 200);
    const personPath = "/identity/managed-accounts/" + f.multi.id + "?tenant_id=" + f.a.id;
    const person = await call<{ revision: string; display_name: string; campus_id: string }>(
      personPath,
      200,
      adminA,
    );
    await call(
      personPath,
      409,
      adminA,
      { revision: person.revision, display_name: "模拟改全局姓名", campus_id: person.campus_id },
      f.a.id,
      "PATCH",
    );
    await call(
      personPath,
      200,
      adminA,
      { revision: person.revision, display_name: person.display_name, campus_id: person.campus_id },
      f.a.id,
      "PATCH",
    );
    await call("/parent/fees", 200, multi, undefined, f.b.id);
    const membershipPath =
      "/identity/managed-accounts/" + f.multi.id + "/status?tenant_id=" + f.b.id;
    const otherDevice = await login(f.multi);
    await call("/licensing/select", 200, otherDevice, { organizationId: f.a.id });
    await call(membershipPath, 200, adminB, { status: "SUSPENDED" }, f.b.id, "PATCH");
    await call("/parent/fees", 401, multi);
    await call("/licensing/context", 401, multi);
    await call("/licensing/select", 401, multi, { organizationId: f.a.id });
    await call("/admin/directory", 200, otherDevice, undefined, f.a.id);
    await call("/licensing/select", 403, otherDevice, { organizationId: f.b.id });
    await call("/admin/directory", 200, otherDevice, undefined, f.a.id);
    const duringSuspension = await login(f.multi);
    await call(membershipPath, 200, adminB, { status: "ACTIVE" }, f.b.id, "PATCH");
    await call("/licensing/context", 401, duringSuspension);
    await call("/licensing/select", 409, otherDevice, { organizationId: f.b.id });
    const unchanged = await call<{ selectedId: string }>("/licensing/context", 200, otherDevice);
    assert.equal(unchanged.selectedId, f.a.id);
    await call("/parent/fees", 409, otherDevice, undefined, f.b.id);
    await call("/parent/fees", 401, multi, undefined, f.b.id);
    await call("/licensing/select", 401, multi, { organizationId: f.b.id });
    await call("/admin/directory", 200, otherDevice, undefined, f.a.id);
    const restored = await login(f.multi);
    const reset = await call<{ selectedId: string | null }>("/licensing/context", 200, restored);
    assert.equal(reset.selectedId, null);
    await call("/licensing/select", 200, restored, { organizationId: f.b.id });
    await call("/parent/fees", 200, restored);
    const before = await db.campus.findUniqueOrThrow({
      where: { tenantId_id: { tenantId: f.a.id, id: f.a.campusId } },
    });
    await db.$executeRaw`UPDATE organization_licenses SET ends_at=clock_timestamp()+interval '900 milliseconds' WHERE tenant_id=${f.a.id}::uuid`;
    let editedInside = false;
    await assert.rejects(
      businessScope.run(
        {
          organizationId: f.a.id,
          feature: "core",
          actorId: f.a.admin.id,
          role: "INSTITUTION_ADMIN",
          sessionHash: createHash("sha256").update(adminA).digest("hex"),
        },
        () =>
          licensedDatabase(db).$transaction(async (tx) => {
            await tx.campus.update({
              where: { tenantId_id: { tenantId: f.a.id, id: f.a.campusId } },
              data: { name: "模拟未提交改名" },
            });
            editedInside = true;
            await tx.$executeRaw`SELECT pg_sleep(1.05)`;
          }),
      ),
    );
    assert.equal(editedInside, true);
    assert.equal(
      (
        await db.campus.findUniqueOrThrow({
          where: { tenantId_id: { tenantId: f.a.id, id: f.a.campusId } },
        })
      ).name,
      before.name,
    );
    await call("/admin/directory", 403, adminA);
  },
);
