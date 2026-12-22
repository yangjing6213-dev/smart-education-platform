import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { HttpException } from "@nestjs/common";
import { PrismaClient } from "../src/generated/prisma/client.js";
import {
  PrismaWebsiteCommunityOperations,
  type CommunityContext,
} from "../src/nest/website-community.module.js";
const url = process.env.DATABASE_URL;
const denied = (p: Promise<unknown>, code: number) =>
  assert.rejects(p, (e) => e instanceof HttpException && e.getStatus() === code);
test("persistent teacher and review lifecycles preserve campus, approval, version and public privacy boundaries", async (t) => {
  assert.ok(url);
  assert.equal(new URL(url).hostname, "127.0.0.1");
  assert.equal(new URL(url).port, "56447");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  t.after(() => db.$disconnect());
  const tenant = randomUUID(),
    foreignTenant = randomUUID(),
    campus = randomUUID(),
    west = randomUUID(),
    foreignCampus = randomUUID();
  await db.tenant.createMany({
    data: [tenant, foreignTenant].map((id) => ({
      id,
      name: "虚构社区验证机构",
      slug: "community-" + id,
      status: "ACTIVE",
    })),
  });
  await db.campus.createMany({
    data: [
      { id: campus, tenantId: tenant, name: "虚构一校区", status: "ACTIVE" },
      { id: west, tenantId: tenant, name: "虚构二校区", status: "ACTIVE" },
      { id: foreignCampus, tenantId: foreignTenant, name: "虚构隔离校区", status: "ACTIVE" },
    ],
  });
  const admin: CommunityContext = {
    actorId: randomUUID(),
    scopes: [{ tenantId: tenant, campusId: campus }],
  };
  const western: CommunityContext = { ...admin, scopes: [{ tenantId: tenant, campusId: west }] };
  const foreign: CommunityContext = {
    ...admin,
    scopes: [{ tenantId: foreignTenant, campusId: foreignCampus }],
  };
  const ops = new PrismaWebsiteCommunityOperations(db),
    teacher = randomUUID(),
    review = randomUUID();
  const teacherInput = {
    name: "示例老师",
    education: "大学本科",
    position: "老师",
    specialties: "英语",
    status: "DRAFT" as const,
    version: 0,
  };
  await t.test("teacher draft, publish, original photo and withdrawal", async () => {
    await ops.teacher(admin, teacher, campus, teacherInput);
    assert.deepEqual(await ops.publicList(admin.scopes[0]!), { teachers: [], reviews: [] });
    await denied(ops.teacher(western, teacher, campus, teacherInput), 404);
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZQmcAAAAASUVORK5CYII=",
      "base64",
    );
    await ops.photo(admin, teacher, 1, png);
    assert.deepEqual(await ops.readPhoto(admin.scopes, teacher, false), png);
    assert.equal(await ops.readPhoto(admin.scopes, teacher, true), undefined);
    await denied(ops.photo(western, teacher, 2, png), 409);
    await denied(ops.photo(admin, teacher, 2, Buffer.from("<svg/>")), 400);
    await ops.teacher(admin, teacher, campus, { ...teacherInput, status: "PUBLISHED", version: 2 });
    assert.deepEqual(await ops.readPhoto(admin.scopes, teacher, true), png);
    const card = (await ops.publicList(admin.scopes[0]!)).teachers[0]!;
    assert.deepEqual(Object.keys(card).sort(), [
      "education",
      "has_photo",
      "id",
      "name",
      "position",
      "specialties",
    ]);
    assert.equal(card.has_photo, true);
    assert.equal((await ops.publicList(western.scopes[0]!)).teachers.length, 0);
    assert.equal((await ops.publicList(foreign.scopes[0]!)).teachers.length, 0);
    await denied(ops.teacher(admin, teacher, campus, { ...teacherInput, version: 1 }), 409);
    await ops.teacher(admin, teacher, campus, { ...teacherInput, status: "ARCHIVED", version: 3 });
    assert.equal((await ops.publicList(admin.scopes[0]!)).teachers.length, 0);
    assert.equal(await ops.readPhoto(admin.scopes, teacher, true), undefined);
  });
  const history = "示例历史评价，服务安排清楚。";
  const withdrawn = randomUUID();
  await db.$executeRaw`INSERT INTO web_parent_reviews(tenant_id,campus_id,id,author_id,body,rating,consent,status)
    VALUES(${tenant}::uuid,${campus}::uuid,${review}::uuid,${randomUUID()}::uuid,${history},5,true,'SUBMITTED'),
    (${tenant}::uuid,${campus}::uuid,${withdrawn}::uuid,${randomUUID()}::uuid,'示例已撤回',4,false,'WITHDRAWN')`;
  await t.test("historical reviews remain scoped and can be reviewed, displayed or taken down", async () => {
    const approvals = (version: number, featured: boolean) => ({ status: "APPROVED" as const, featured, note: "", version });
    assert.equal((await ops.list(admin)).reviews.length, 2);
    assert.equal((await ops.list(western)).reviews.length, 0);
    assert.equal((await ops.list(foreign)).reviews.length, 0);
    assert.equal((await ops.publicList(admin.scopes[0]!)).reviews.length, 0);
    await denied(ops.decide(western, review, approvals(1, true)), 409);
    await denied(ops.decide(foreign, review, approvals(1, true)), 409);
    await denied(ops.decide(admin, withdrawn, approvals(1, true)), 409);
    await ops.decide(admin, review, approvals(1, false));
    assert.equal((await ops.publicList(admin.scopes[0]!)).reviews.length, 0);
    await ops.decide(admin, review, approvals(2, true));
    assert.deepEqual((await ops.publicList(admin.scopes[0]!)).reviews, [
      { id: review, body: history, rating: 5, alias: "家长" },
    ]);
    await denied(ops.decide(admin, review, approvals(2, false)), 409);
    await ops.decide(admin, review, approvals(3, false));
    assert.equal((await ops.publicList(admin.scopes[0]!)).reviews.length, 0);
    const retained = (await ops.list(admin)).reviews.find((row) => row.id === review);
    assert.equal(retained?.body, history);
    assert.equal(retained?.version, 4);
    assert.equal(retained?.featured, false);
  });
  const events = await db.$queryRawUnsafe<{ action: string; version: number }[]>(
    "SELECT action,version FROM web_community_events WHERE record_id=$1::uuid ORDER BY version",
    review,
  );
  assert.deepEqual(
    events.map((r) => r.version),
    [2, 3, 4],
  );
  assert.deepEqual(
    events.map((r) => r.action),
    ["APPROVED", "APPROVED", "APPROVED"],
  );
});
