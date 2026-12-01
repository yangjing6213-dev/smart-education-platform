import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { PrismaOperationAuditService } from "../src/modules/audit/prisma-operation-audit.service.js";
import { PrismaStaffCredentialsService } from "../src/modules/staff-credentials/prisma-staff-credentials.service.js";
import { OPERATION_AUDIT_SOURCES } from "@student-care/contracts";
test(
  "persisted audit is campus-bound, read-only, redacted and lossless across microsecond cursors",
  { timeout: 60000 },
  async () => {
    const url = new URL(process.env.DATABASE_URL!);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.port, "56528");
    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) });
    try {
      const tenantId = randomUUID(),
        campusId = randomUUID(),
        west = randomUUID(),
        actorId = randomUUID(),
        member = randomUUID();
      await db.tenant.create({
        data: { id: tenantId, slug: "audit-" + tenantId, name: "虚构审计机构", status: "ACTIVE" },
      });
      await db.campus.createMany({
        data: [
          { id: campusId, tenantId, name: "四小校区", status: "ACTIVE" },
          { id: west, tenantId, name: "滨海校区", status: "ACTIVE" },
        ],
      });
      await db.user.create({ data: { id: actorId, status: "ACTIVE" } });
      await db.membership.create({
        data: {
          id: member,
          tenantId,
          userId: actorId,
          role: "INSTITUTION_ADMIN",
          status: "ACTIVE",
        },
      });
      await db.membershipCampus.createMany({
        data: [campusId, west].map((campusId) => ({ tenantId, campusId, membershipId: member })),
      });
      await db.inviteAuthAccount.create({
        data: {
          userId: actorId,
          username: "audit.synthetic.admin",
          normalizedUsername: "audit.synthetic.admin",
          passwordHash: "synthetic-unused",
          displayName: "虚构审计管理员",
        },
      });
      const c = { tenantId, campusId, actorId, capabilities: ["memberships:manage"] },
        service = new PrismaOperationAuditService(db),
        filter = { from: "2026-12-01", to: "2026-12-01" };
      for (const source of Object.keys(OPERATION_AUDIT_SOURCES))
        assert.equal((await service.list(c, { ...filter, source })).records.length, 0);
      // Synthetic immutable event fixture: 105 events include a 60-way identical timestamp
      // and distinct microseconds within the same JS millisecond. Payload is never projected.
      for (let n = 0; n < 105; n++) {
        const time =
          n < 60
            ? "2026-11-30T16:00:00.123456Z"
            : "2026-11-30T16:00:00." + String(123400 + n).padStart(6, "0") + "Z";
        await db.$executeRaw`INSERT INTO campus_directory_events(tenant_id,campus_id,id,actor_id,subject_id,action,record_version,occurred_at,details) VALUES(${tenantId}::uuid,${campusId}::uuid,${randomUUID()}::uuid,${actorId}::uuid,${"synthetic-class-" + n},'CLASS_CREATED',1,${time}::timestamptz,'{"phone":"private-do-not-project"}'::jsonb)`;
      }
      for (const [campus, time] of [
        [west, "2026-11-30T16:00:00.123456Z"],
        [campusId, "2026-11-30T15:59:59.999999Z"],
        [campusId, "2026-12-01T16:00:00.000000Z"],
      ])
        await db.$executeRaw`INSERT INTO campus_directory_events(tenant_id,campus_id,id,actor_id,subject_id,action,record_version,occurred_at) VALUES(${tenantId}::uuid,${campus}::uuid,${randomUUID()}::uuid,${actorId}::uuid,'synthetic-isolation','CLASS_CREATED',1,${time}::timestamptz)`;
      const before = await db.$queryRaw`SELECT count(*)::int AS n FROM campus_directory_events`;
      const first = await service.list(c, filter);
      assert.equal(first.records.length, 50);
      assert(first.nextCursor);
      assert.deepEqual(first, await service.list(c, filter));
      const second = await service.list(c, { ...filter, cursor: first.nextCursor });
      assert.equal(second.records.length, 50);
      assert(second.nextCursor);
      const third = await service.list(c, { ...filter, cursor: second.nextCursor });
      assert.equal(third.records.length, 5);
      assert.equal(third.nextCursor, null);
      const rows = [...first.records, ...second.records, ...third.records];
      assert.equal(new Set(rows.map((r) => r.id)).size, 105);
      assert.equal(rows[0]!.occurredAt, "2026-11-30T16:00:00.123504Z");
      assert(rows.some((r) => r.occurredAt === "2026-11-30T16:00:00.123460Z"));
      assert(!JSON.stringify(rows).includes("private-do-not-project"));
      assert(!JSON.stringify(rows).includes(actorId));
      assert(!JSON.stringify(rows).includes(tenantId));
      assert.equal(rows[0]!.actorLabel, "虚构审计管理员");
      assert.equal((await service.list({ ...c, campusId: west }, filter)).records.length, 1);
      for (const change of [{ campusId: west }, { tenantId: randomUUID() }])
        await assert.rejects(
          service.list({ ...c, ...change }, { ...filter, cursor: first.nextCursor }),
          { statusCode: change.tenantId ? 403 : 400 },
        );
      for (const raw of [
        { ...filter, source: "SUPPLY", cursor: first.nextCursor },
        { ...filter, from: "2026-11-30", cursor: first.nextCursor },
        { ...filter, cursor: "a".repeat(50) },
        { ...filter, campusId: west },
      ])
        await assert.rejects(service.list(c, raw), { statusCode: 400 });
      for (const role of ["STAFF", "GUARDIAN"]) {
        const actor = randomUUID(),
          m = randomUUID();
        await db.user.create({ data: { id: actor, status: "ACTIVE" } });
        await db.membership.create({
          data: { id: m, tenantId, userId: actor, role, status: "ACTIVE" },
        });
        await db.membershipCampus.create({ data: { tenantId, campusId, membershipId: m } });
        await assert.rejects(service.list({ ...c, actorId: actor }, filter), { statusCode: 403 });
        assert.equal(
          await service.canReadLegacy({
            trusted: true,
            activeMembership: true,
            scope: { tenantId, campusId },
            actorId: actor,
            capabilities: ["memberships:read", "memberships:manage"],
          }),
          false,
        );
      }
      const credentials = new PrismaStaffCredentialsService(db),
        created = await credentials.create(c, {
          staffId: member,
          category: "TEACHING_QUALIFICATION",
          issueDate: "2026-01-01",
          expiryDate: "2027-01-01",
          responsibleRole: "CAMPUS_OWNER",
        });
      const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10),
        audit = await service.list(c, { from: today, to: today, source: "CREDENTIAL" });
      assert.equal(audit.records.length, 1);
      assert.equal(audit.records[0]!.action, "CREATED");
      assert.equal(audit.records[0]!.actorRef, first.records[0]!.actorRef);
      assert.equal(created.records.length, 1);
      assert.deepEqual(
        await db.$queryRaw`SELECT count(*)::int AS n FROM campus_directory_events`,
        before,
      );
      await db.membership.update({
        where: { tenantId_id: { tenantId, id: member } },
        data: { status: "SUSPENDED" },
      });
      await assert.rejects(service.list(c, filter), { statusCode: 403 });
    } finally {
      await db.$disconnect();
    }
  },
);
