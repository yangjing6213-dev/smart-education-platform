import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "../src/generated/prisma/client.js";
import { PrismaSupplyRequestService } from "../src/modules/supplies/prisma-supply-request.service.js";

test("supply raw-query adapter conflicts become 409 without masking infrastructure errors", async () => {
  for (const kind of [
    "UniqueConstraintViolation",
    "TransactionWriteConflict",
    "TableDoesNotExist",
    "AuthenticationFailed",
  ]) {
    const error = new Prisma.PrismaClientKnownRequestError("synthetic", {
      code: "P2010",
      clientVersion: "7.10.0",
      meta: { driverAdapterError: { cause: { kind } } },
    });
    const db = {
      $transaction: async () => {
        throw error;
      },
    } as unknown as PrismaClient;
    const result = new PrismaSupplyRequestService(db).create(
      { tenantId: "", campusId: "", actorId: "", capabilities: [] },
      { classRef: "虚构一班", catalog: "STATIONERY_SET", quantity: 1, purpose: "CLASS_ACTIVITY" },
    );
    if (["UniqueConstraintViolation", "TransactionWriteConflict"].includes(kind))
      await assert.rejects(result, { statusCode: 409 });
    else await assert.rejects(result, (value) => value === error);
  }
});

test(
  "supply lifecycle persists manual approval, ownership, concurrency and atomic audit",
  { skip: !process.env.DATABASE_URL },
  async () => {
    const url = new URL(process.env.DATABASE_URL!);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.port, "56522");
    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) });
    const tenantId = randomUUID(),
      campusId = randomUUID(),
      west = randomUUID(),
      teacher = randomUUID(),
      peer = randomUUID(),
      admin = randomUUID(),
      parent = randomUUID();
    const actors = [teacher, peer, admin, parent],
      members = actors.map(() => randomUUID());
    const staff = {
      tenantId,
      campusId,
      actorId: teacher,
      capabilities: ["supply:read", "supply:create", "supply:submit", "supply:claim"],
    };
    const manager = {
      tenantId,
      campusId,
      actorId: admin,
      capabilities: ["supply:read", "supply:review"],
    };
    const input = {
      classRef: "虚构一班",
      catalog: "STATIONERY_SET",
      quantity: 2,
      purpose: "CLASS_ACTIVITY",
    };
    try {
      await db.tenant.create({
        data: {
          id: tenantId,
          slug: "supplies-" + tenantId,
          name: "虚构物资机构",
          status: "ACTIVE",
        },
      });
      await db.campus.createMany({
        data: [campusId, west].map((id) => ({ tenantId, id, name: "虚构校区", status: "ACTIVE" })),
      });
      for (let i = 0; i < actors.length; i++) {
        await db.user.create({ data: { id: actors[i]!, status: "ACTIVE" } });
        await db.membership.create({
          data: {
            tenantId,
            id: members[i]!,
            userId: actors[i]!,
            role: i < 2 ? "STAFF" : i === 2 ? "INSTITUTION_ADMIN" : "GUARDIAN",
            status: "ACTIVE",
          },
        });
        await db.membershipCampus.create({
          data: { tenantId, campusId, membershipId: members[i]! },
        });
        if (i < 2)
          await db.membershipClass.create({
            data: { tenantId, campusId, membershipId: members[i]!, classRef: "虚构一班" },
          });
      }
      await db.membershipCampus.create({
        data: { tenantId, campusId: west, membershipId: members[2]! },
      });
      for (const classRef of ["虚构一班", "虚构二班"])
        await db.$executeRaw`INSERT INTO campus_classes(tenant_id,campus_id,class_ref) VALUES(${tenantId}::uuid,${campusId}::uuid,${classRef})`;
      const service = new PrismaSupplyRequestService(db);
      let row = await service.create(staff, input);
      assert.equal(row.status, "DRAFT");
      assert.equal(row.version, 1);
      await assert.rejects(service.create(staff, input), { statusCode: 409 });
      await assert.rejects(service.create(staff, { ...input, classRef: "虚构二班" }), {
        statusCode: 403,
      });
      await assert.rejects(service.list({ ...staff, actorId: parent }), { statusCode: 403 });
      assert.equal((await service.list({ ...staff, actorId: peer })).records.length, 0);
      await assert.rejects(
        service.command({ ...staff, actorId: peer }, row.id, { version: 1, action: "SUBMIT" }),
        { statusCode: 404 },
      );
      await assert.rejects(service.command(staff, row.id, { version: 1, action: "CONFIRM" }), {
        statusCode: 403,
      });
      row = await service.command(staff, row.id, { version: row.version, action: "SUBMIT" });
      assert.equal(row.status, "SUBMITTED");
      row = await service.command(manager, row.id, { version: row.version, action: "RETURN" });
      assert.equal(row.status, "RETURNED");
      row = await service.edit(staff, row.id, {
        version: row.version,
        catalog: "ART_ACTIVITY_SET",
        quantity: 3,
        purpose: "CLASS_ACTIVITY",
      });
      assert.equal(row.status, "DRAFT");
      row = await service.command(staff, row.id, { version: row.version, action: "SUBMIT" });
      const stale = row.version;
      row = await service.command(manager, row.id, { version: row.version, action: "CONFIRM" });
      assert.equal(row.status, "READY");
      await assert.rejects(service.command(manager, row.id, { version: stale, action: "RETURN" }), {
        statusCode: 409,
      });
      await assert.rejects(
        service.command({ ...staff, actorId: peer }, row.id, {
          version: row.version,
          action: "CLAIM",
        }),
        { statusCode: 404 },
      );
      row = await service.command(staff, row.id, { version: row.version, action: "CLAIM" });
      assert.equal(row.status, "CLAIMED");
      await assert.rejects(
        service.command(staff, row.id, { version: row.version, action: "CLAIM" }),
        { statusCode: 409 },
      );
      assert.equal((await service.list(manager)).records[0]?.status, "CLAIMED");
      assert.equal((await service.list({ ...manager, campusId: west })).records.length, 0);
      await assert.rejects(
        service.command({ ...manager, campusId: west }, row.id, {
          version: row.version,
          action: "RETURN",
        }),
        { statusCode: 404 },
      );
      await assert.rejects(service.list({ ...manager, tenantId: randomUUID() }), {
        statusCode: 403,
      });
      let cancelled = await service.create(staff, { ...input, purpose: "DAILY_OPERATION" });
      cancelled = await service.command(staff, cancelled.id, {
        version: cancelled.version,
        action: "CANCEL",
      });
      assert.equal(cancelled.status, "CANCELLED");
      let unavailable = await service.create(staff, input);
      unavailable = await service.command(staff, unavailable.id, {
        version: unavailable.version,
        action: "SUBMIT",
      });
      unavailable = await service.command(manager, unavailable.id, {
        version: unavailable.version,
        action: "OUT_OF_STOCK",
      });
      assert.equal(unavailable.status, "OUT_OF_STOCK");
      await assert.rejects(
        service.command(staff, unavailable.id, { version: unavailable.version, action: "CLAIM" }),
        { statusCode: 409 },
      );
      const races = await Promise.allSettled(
        Array.from({ length: 4 }, () =>
          service.create(staff, { ...input, purpose: "EMERGENCY_STOCK" }),
        ),
      );
      assert.equal(races.filter((x) => x.status === "fulfilled").length, 1);
      for (const result of races)
        if (result.status === "rejected") assert.equal(result.reason.statusCode, 409);
      const audit = await db.$queryRaw<
        { count: bigint }[]
      >`SELECT count(*) FROM supply_request_events WHERE tenant_id=${tenantId}::uuid AND request_id=${row.id}::uuid`;
      assert.equal(Number(audit[0]?.count), row.version);
      await db.$executeRawUnsafe(
        "CREATE FUNCTION supply_qa_reject_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic audit failure'; END $$",
      );
      await db.$executeRawUnsafe(
        "CREATE TRIGGER supply_qa_reject_audit BEFORE INSERT ON supply_request_events FOR EACH ROW EXECUTE FUNCTION supply_qa_reject_audit()",
      );
      await assert.rejects(service.create(staff, { ...input, catalog: "FIRST_AID_SET" }));
      await db.$executeRawUnsafe("DROP TRIGGER supply_qa_reject_audit ON supply_request_events");
      await db.$executeRawUnsafe("DROP FUNCTION supply_qa_reject_audit()");
      assert.equal(
        (await service.list(staff)).records.some((x) => x.catalog === "FIRST_AID_SET"),
        false,
      );
      await db.membership.update({
        where: { tenantId_id: { tenantId, id: members[0]! } },
        data: { status: "SUSPENDED" },
      });
      await assert.rejects(service.list(staff), { statusCode: 403 });
    } finally {
      await db.$disconnect();
    }
  },
);
