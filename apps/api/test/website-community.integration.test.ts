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
test("persistent teacher and review lifecycles preserve author, campus, approval, version and public privacy boundaries", async (t) => {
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
  const parent: CommunityContext = {
    actorId: randomUUID(),
    role: "parent",
    scopes: [{ tenantId: tenant, campusId: campus }],
  };
  const other = { ...parent, actorId: randomUUID() },
    admin: CommunityContext = { ...parent, actorId: randomUUID(), role: "admin" };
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
    assert.deepEqual(await ops.publicList(parent.scopes[0]!), { teachers: [], reviews: [] });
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
    const card = (await ops.publicList(parent.scopes[0]!)).teachers[0]!;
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
    assert.equal((await ops.publicList(parent.scopes[0]!)).teachers.length, 0);
    assert.equal(await ops.readPhoto(admin.scopes, teacher, true), undefined);
  });
  const input = {
    body: "示例服务安排清楚，沟通认真。",
    rating: 5,
    consent: true as const,
    version: 0,
  };
  await t.test(
    "parent submits; independent admin approval and homepage choice; resubmit hides and withdrawal removes consent",
    async () => {
      await ops.review(parent, review, campus, input);
      assert.equal((await ops.list(other)).reviews.length, 0);
      assert.equal((await ops.list(western)).reviews.length, 0);
      assert.equal((await ops.list(foreign)).reviews.length, 0);
      assert.equal((await ops.publicList(parent.scopes[0]!)).reviews.length, 0);
      await denied(ops.review(other, review, campus, { ...input, version: 1 }), 409);
      await denied(ops.withdraw(other, review, 1), 409);
      await denied(
        ops.decide(western, review, { status: "APPROVED", featured: true, note: "", version: 1 }),
        409,
      );
      await ops.decide(admin, review, {
        status: "APPROVED",
        featured: false,
        note: "已核对用途",
        version: 1,
      });
      assert.equal((await ops.publicList(parent.scopes[0]!)).reviews.length, 0);
      await ops.decide(admin, review, { status: "APPROVED", featured: true, note: "", version: 2 });
      assert.deepEqual((await ops.publicList(parent.scopes[0]!)).reviews, [
        { id: review, body: input.body, rating: 5, alias: "家长" },
      ]);
      await denied(
        ops.decide(admin, review, { status: "REJECTED", featured: false, note: "", version: 2 }),
        409,
      );
      await ops.review(parent, review, campus, {
        ...input,
        body: "示例修改后需要重新审核。",
        version: 3,
      });
      assert.equal((await ops.publicList(parent.scopes[0]!)).reviews.length, 0);
      const row = (await ops.list(parent)).reviews[0]!;
      assert.equal(row.status, "SUBMITTED");
      assert.equal(row.version, 4);
      assert.equal(row.review_note, "");
      await ops.decide(admin, review, {
        status: "REJECTED",
        featured: false,
        note: "请补充具体体验",
        version: 4,
      });
      await ops.review(parent, review, campus, { ...input, version: 5 });
      await ops.decide(admin, review, { status: "APPROVED", featured: true, note: "", version: 6 });
      await ops.withdraw(parent, review, 7);
      assert.equal((await ops.publicList(parent.scopes[0]!)).reviews.length, 0);
      const last = (await ops.list(parent)).reviews[0]!;
      assert.equal(last.status, "WITHDRAWN");
      assert.equal(last.consent, false);
      await denied(
        ops.decide(admin, review, { status: "APPROVED", featured: true, note: "", version: 8 }),
        409,
      );
    },
  );
  const events = await db.$queryRawUnsafe<{ action: string; version: number }[]>(
    "SELECT action,version FROM web_community_events WHERE record_id=$1::uuid ORDER BY version",
    review,
  );
  assert.deepEqual(
    events.map((r) => r.version),
    [1, 2, 3, 4, 5, 6, 7, 8],
  );
  assert.deepEqual(
    events.map((r) => r.action),
    [
      "SUBMITTED",
      "APPROVED",
      "APPROVED",
      "SUBMITTED",
      "REJECTED",
      "SUBMITTED",
      "APPROVED",
      "WITHDRAWN",
    ],
  );
});
