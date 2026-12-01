import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { PrismaStaffCredentialsService } from "../src/modules/staff-credentials/prisma-staff-credentials.service.js";

test(
  "staff credentials persist manual metadata with immutable history, expiry and campus boundaries",
  { timeout: 60000 },
  async () => {
    const url = new URL(process.env.DATABASE_URL!);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.port, "56526");
    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) });
    try {
      const tenantId = randomUUID(),
        campusId = randomUUID(),
        west = randomUUID();
      await db.tenant.create({
        data: {
          id: tenantId,
          slug: "credentials-" + tenantId,
          name: "虚构证照机构",
          status: "ACTIVE",
        },
      });
      await db.campus.createMany({
        data: [
          { tenantId, id: campusId, name: "四小校区", status: "ACTIVE" },
          { tenantId, id: west, name: "滨海校区", status: "ACTIVE" },
        ],
      });
      const people = Object.fromEntries(
        ["teacher", "admin", "parent", "platform", "westTeacher"].map((k) => [
          k,
          { actor: randomUUID(), member: randomUUID() },
        ]),
      );
      for (const [key, role] of [
        ["teacher", "STAFF"],
        ["admin", "INSTITUTION_ADMIN"],
        ["parent", "GUARDIAN"],
        ["platform", "PLATFORM_ADMIN"],
        ["westTeacher", "STAFF"],
      ] as const) {
        const { actor, member } = people[key]!;
        await db.user.create({ data: { id: actor, status: "ACTIVE" } });
        if (key === "platform") continue;
        await db.membership.create({
          data: { tenantId, id: member, userId: actor, role, status: "ACTIVE" },
        });
        await db.membershipCampus.createMany({
          data: (key === "admin"
            ? [campusId, west]
            : [key === "westTeacher" ? west : campusId]
          ).map((campusId) => ({ tenantId, campusId, membershipId: member })),
        });
        await db.inviteAuthAccount.create({
          data: {
            userId: actor,
            username: "synthetic.credentials." + key,
            normalizedUsername: "synthetic.credentials." + key,
            displayName: "虚构" + key,
            passwordHash: "synthetic-unused-password-hash",
          },
        });
      }
      let now = Date.parse("2026-12-01T15:59:00.000Z");
      const service = new PrismaStaffCredentialsService(db, () => now),
        context = {
          tenantId,
          campusId,
          actorId: people.admin!.actor,
          capabilities: ["memberships:manage"],
        };
      const input = {
        staffId: people.teacher!.member,
        category: "TEACHING_QUALIFICATION",
        issueDate: "2026-01-01",
        expiryDate: "2026-12-31",
        responsibleRole: "CAMPUS_OWNER",
      };
      const empty = await service.list(context);
      assert.equal(empty.records.length, 0);
      assert.equal(empty.staff.length, 2);
      assert.equal(empty.asOf, "2026-12-01");
      const created = await service.create(context, input),
        row = created.records[0]!;
      assert.equal(row.version, 1);
      assert.equal(row.expiryStatus, "EXPIRING_SOON");
      assert.equal(row.history.length, 1);
      assert.equal(row.history[0]!.action, "CREATED");
      assert.equal((await service.list(context)).records[0]!.id, row.id);
      await assert.rejects(service.create(context, input), { statusCode: 409 });
      for (const key of ["teacher", "parent", "platform"]) {
        await assert.rejects(service.list({ ...context, actorId: people[key]!.actor }), {
          statusCode: 403,
        });
        await assert.rejects(service.create({ ...context, actorId: people[key]!.actor }, input), {
          statusCode: 403,
        });
      }
      await assert.rejects(service.list({ ...context, tenantId: randomUUID() }), {
        statusCode: 403,
      });
      await assert.rejects(
        service.create(context, { ...input, staffId: people.westTeacher!.member }),
        { statusCode: 403 },
      );
      const edit = {
        version: 1,
        issueDate: input.issueDate,
        expiryDate: "2027-12-31",
        responsibleRole: "STAFF_MEMBER",
      };
      const updated = (await service.edit(context, row.id, edit)).records.find(
        (r) => r.id === row.id,
      )!;
      assert.equal(updated.version, 2);
      assert.equal(updated.history.length, 2);
      assert.equal(updated.history[0]!.expiryDate, "2026-12-31");
      assert.equal(updated.history[1]!.expiryDate, "2027-12-31");
      assert.equal(updated.expiryStatus, "VALID");
      await assert.rejects(service.edit(context, row.id, edit), { statusCode: 409 });
      const westProjection = await service.create(
        { ...context, campusId: west },
        { ...input, staffId: people.westTeacher!.member },
      );
      assert.equal(westProjection.records.length, 1);
      await assert.rejects(
        service.edit({ ...context, campusId: west }, row.id, { ...edit, version: 2 }),
        { statusCode: 404 },
      );
      assert.equal((await service.list(context)).records.length, 1);
      const firstAid = (
        await service.create(context, {
          ...input,
          category: "FIRST_AID_TRAINING",
          expiryDate: "2026-12-01",
        })
      ).records.find((r) => r.category === "FIRST_AID_TRAINING")!;
      assert.equal(firstAid.expiryStatus, "EXPIRING_SOON");
      now += 120000;
      assert.equal(
        (await service.list(context)).records.find((r) => r.id === firstAid.id)!.expiryStatus,
        "EXPIRED",
      );
      assert.equal((await service.list(context)).asOf, "2026-12-02");
      const results = await Promise.allSettled(
        Array.from({ length: 4 }, () => service.edit(context, row.id, { ...edit, version: 2 })),
      );
      assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
      for (const result of results)
        if (result.status === "rejected") assert.equal(result.reason.statusCode, 409);
      const latest = (await service.list(context)).records.find((r) => r.id === row.id)!;
      assert.equal(latest.version, 3);
      assert.equal(latest.history.length, 3);
      await db.$executeRawUnsafe(
        `CREATE FUNCTION fail_credentials_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic audit rejection'; END $$`,
      );
      await db.$executeRawUnsafe(
        `CREATE TRIGGER reject_credentials_audit BEFORE INSERT ON staff_credential_events FOR EACH ROW EXECUTE FUNCTION fail_credentials_audit()`,
      );
      await assert.rejects(service.edit(context, row.id, { ...edit, version: 3 }));
      await db.$executeRawUnsafe(
        "DROP TRIGGER reject_credentials_audit ON staff_credential_events",
      );
      assert.deepEqual(
        (await service.list(context)).records.find((r) => r.id === row.id),
        latest,
      );
      await db.membership.update({
        where: { tenantId_id: { tenantId, id: people.teacher!.member } },
        data: { status: "SUSPENDED" },
      });
      const inactive = await service.list(context);
      assert.equal(inactive.staff.find((s) => s.id === people.teacher!.member)!.status, "INACTIVE");
      assert.equal(inactive.records.find((r) => r.id === row.id)!.version, 3);
      await assert.rejects(service.edit(context, row.id, { ...edit, version: 3 }), {
        statusCode: 403,
      });
      await db.membership.update({
        where: { tenantId_id: { tenantId, id: people.admin!.member } },
        data: { status: "SUSPENDED" },
      });
      await assert.rejects(service.list(context), { statusCode: 403 });
    } finally {
      await db.$disconnect();
    }
  },
);
