import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { PrismaPickupExceptionService } from "../src/modules/pickup/prisma-pickup-exception.service.js";

test("driver serialization conflicts return 409 while other database errors remain errors", async () => {
  const context = {
    tenantId: "a1652000-0000-4000-8000-000000000001",
    campusId: "a1652000-0000-4000-8000-000000000002",
    actorId: "a1652000-0000-4000-8000-000000000003",
    capabilities: ["attendance:write"],
  };
  for (const kind of ["TransactionWriteConflict", "TableDoesNotExist", "AuthenticationFailed"]) {
    const adapterError = Object.assign(new Error(kind), { name: "DriverAdapterError", cause: { kind } });
    const wrapped = Object.assign(new Error("Raw query failed"), {
      code: "P2010",
      meta: { driverAdapterError: adapterError },
    });
    for (const error of [adapterError, wrapped]) {
      const db = {
        $transaction: async () => {
          throw error;
        },
      } as unknown as PrismaClient;
      const service = new PrismaPickupExceptionService(
        db,
        () => new Date("2026-12-01T00:00:00.000Z"),
      );
      const result = service.report(context, {
        studentId: context.actorId,
        date: "2026-12-01",
        category: "OVERDUE",
      });
      if (kind === "TransactionWriteConflict") await assert.rejects(result, { statusCode: 409 });
      else await assert.rejects(result, (value) => value === error);
    }
  }
});

test(
  "pickup incidents persist scoped manual handling without changing departure evidence",
  { skip: !process.env.DATABASE_URL },
  async () => {
    const url = new URL(process.env.DATABASE_URL!);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.port, "56520");
    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) });
    const tenantId = randomUUID(),
      campusId = randomUUID(),
      otherCampusId = randomUUID();
    const teacher = randomUUID(),
      admin = randomUUID(),
      parent = randomUUID();
    const teacherMember = randomUUID(),
      adminMember = randomUUID(),
      parentMember = randomUUID();
    const child = randomUUID(),
      otherClassChild = randomUUID(),
      otherCampusChild = randomUUID();
    const clock = () => new Date("2026-12-01T08:00:00.000Z");
    const staff = { tenantId, campusId, actorId: teacher, capabilities: ["attendance:write"] };
    const manager = { tenantId, campusId, actorId: admin, capabilities: ["attendance:review"] };
    const guardian = { tenantId, campusId, actorId: parent, capabilities: ["attendance:read"] };
    try {
      await db.tenant.create({
        data: {
          id: tenantId,
          name: "虚构异常流程机构",
          slug: `incident-${tenantId}`,
          status: "ACTIVE",
        },
      });
      await db.campus.createMany({
        data: [campusId, otherCampusId].map((id) => ({
          id,
          tenantId,
          name: "虚构对照校区",
          status: "ACTIVE",
        })),
      });
      await db.user.createMany({
        data: [teacher, admin, parent].map((id) => ({ id, status: "ACTIVE" })),
      });
      await db.membership.createMany({
        data: [
          { id: teacherMember, tenantId, userId: teacher, status: "ACTIVE", role: "STAFF" },
          { id: adminMember, tenantId, userId: admin, status: "ACTIVE", role: "INSTITUTION_ADMIN" },
          { id: parentMember, tenantId, userId: parent, status: "ACTIVE", role: "GUARDIAN" },
        ],
      });
      await db.membershipCampus.createMany({
        data: [teacherMember, adminMember, parentMember].map((membershipId) => ({
          tenantId,
          campusId,
          membershipId,
        })),
      });
      await db.membershipCampus.create({
        data: { tenantId, campusId: otherCampusId, membershipId: adminMember },
      });
      await db.membershipClass.create({
        data: { tenantId, campusId, membershipId: teacherMember, classRef: "虚构一班" },
      });
      await db.student.createMany({
        data: [
          {
            id: child,
            tenantId,
            campusId,
            classRef: "虚构一班",
            displayRef: "虚构学生甲",
            status: "ACTIVE",
          },
          {
            id: otherClassChild,
            tenantId,
            campusId,
            classRef: "虚构二班",
            displayRef: "虚构学生乙",
            status: "ACTIVE",
          },
          {
            id: otherCampusChild,
            tenantId,
            campusId: otherCampusId,
            classRef: "虚构一班",
            displayRef: "虚构学生丙",
            status: "ACTIVE",
          },
        ],
      });
      const attendance = await db.attendanceRecord.create({
        data: {
          tenantId,
          campusId,
          studentId: child,
          classRef: "虚构一班",
          serviceDate: new Date("2026-12-01T00:00:00.000Z"),
          status: "DEPARTED",
          arrivalTime: "09:00",
          departureTime: "16:00",
          recordedByMembershipId: teacherMember,
          updatedByMembershipId: teacherMember,
        },
      });
      const application = await db.bindingApplication.create({
        data: {
          tenantId,
          campusId,
          applicantUserId: parent,
          onboardingScopeRef: randomUUID(),
          studentCandidateRef: child,
          status: "APPROVED",
          reviewedByMembershipId: adminMember,
          reviewedAt: clock(),
        },
      });
      const relationship = await db.guardianRelationship.create({
        data: {
          tenantId,
          campusId,
          bindingApplicationId: application.id,
          guardianUserId: parent,
          studentId: child,
          status: "ACTIVE",
          approvedByMembershipId: adminMember,
          approvedAt: clock(),
        },
      });
      const authorization = await db.pickupAuthorization.create({
        data: {
          tenantId,
          campusId,
          studentId: child,
          guardianRelationshipId: relationship.id,
          guardianUserId: parent,
          authorizedPartyRef: "PICKUP_ALPHA",
          type: "TEMPORARY",
          startDate: new Date("2026-12-01T00:00:00.000Z"),
          endDate: new Date("2026-12-01T00:00:00.000Z"),
          startTime: "09:00",
          endTime: "17:00",
          status: "ACTIVE",
          version: 2,
          createdByMembershipId: parentMember,
          updatedByMembershipId: parentMember,
        },
      });
      await db.pickupRecord.create({
        data: {
          tenantId,
          campusId,
          authorizationId: authorization.id,
          authorizationVersion: 2,
          guardianRelationshipId: relationship.id,
          guardianUserId: parent,
          studentId: child,
          attendanceRecordId: attendance.id,
          attendanceVersion: 1,
          authorizedPartyRef: "PICKUP_ALPHA",
          serviceDate: new Date("2026-12-01T00:00:00.000Z"),
          studentChecked: true,
          recipientChecked: true,
          authorizationChecked: true,
          checkedByMembershipId: teacherMember,
          occurredAt: clock(),
        },
      });
      const evidence = async () =>
        JSON.stringify(
          await Promise.all([
            db.attendanceRecord.findMany({ where: { tenantId } }),
            db.pickupAuthorization.findMany({ where: { tenantId } }),
            db.pickupRecord.findMany({ where: { tenantId } }),
          ]),
        );
      const before = await evidence();
      const service = new PrismaPickupExceptionService(db, clock);
      assert.deepEqual(
        (await service.list(staff)).candidates.map((row) => row.id),
        [child],
      );
      await assert.rejects(service.list(guardian), { statusCode: 403 });
      await assert.rejects(
        service.report(staff, {
          studentId: otherClassChild,
          date: "2026-12-01",
          category: "OVERDUE",
        }),
        { statusCode: 404 },
      );
      await assert.rejects(
        service.report(staff, {
          studentId: otherCampusChild,
          date: "2026-12-01",
          category: "OVERDUE",
        }),
        { statusCode: 404 },
      );
      await assert.rejects(
        service.report(staff, { studentId: child, date: "2026-12-02", category: "OVERDUE" }),
        { statusCode: 400 },
      );
      const first = await service.report(staff, {
        studentId: child,
        date: "2026-12-01",
        category: "INFORMATION_MISMATCH",
      });
      assert.equal(first.status, "OPEN");
      await assert.rejects(
        service.report(staff, {
          studentId: child,
          date: "2026-12-01",
          category: "INFORMATION_MISMATCH",
        }),
        { statusCode: 409 },
      );
      await assert.rejects(service.list({ ...manager, tenantId: randomUUID() }), {
        statusCode: 403,
      });
      await assert.rejects(
        service.review(staff, first.id, {
          version: 1,
          action: "FOLLOW",
          outcome: "CONTACT_GUARDIAN",
        }),
        { statusCode: 403 },
      );
      assert.deepEqual((await service.list({ ...manager, campusId: otherCampusId })).records, []);
      await assert.rejects(
        service.review({ ...manager, campusId: otherCampusId }, first.id, {
          version: 1,
          action: "FOLLOW",
          outcome: "CONTACT_GUARDIAN",
        }),
        { statusCode: 404 },
      );
      const following = await service.review(manager, first.id, {
        version: 1,
        action: "FOLLOW",
        outcome: "CONTACT_GUARDIAN",
      });
      assert.equal(following.status, "FOLLOWING");
      assert.equal(following.version, 2);
      await assert.rejects(
        service.review(manager, first.id, {
          version: 1,
          action: "FOLLOW",
          outcome: "CONTACT_GUARDIAN",
        }),
        { statusCode: 409 },
      );
      const resolved = await service.review(manager, first.id, {
        version: 2,
        action: "RESOLVE",
        outcome: "INFORMATION_RECHECKED",
      });
      assert.equal(resolved.status, "RESOLVED");
      assert.equal(resolved.version, 3);
      assert.deepEqual(
        (await new PrismaPickupExceptionService(db, clock).list(staff)).records[0],
        resolved,
      );
      await assert.rejects(
        service.review(manager, first.id, {
          version: 3,
          action: "RESOLVE",
          outcome: "CONTACT_GUARDIAN",
        }),
        { statusCode: 409 },
      );
      assert.equal(await evidence(), before);
      assert.equal(
        (
          await db.attendanceRecord.findUniqueOrThrow({
            where: { tenantId_campusId_id: { tenantId, campusId, id: attendance.id } },
          })
        ).status,
        "DEPARTED",
      );
      const audit = await db.$queryRaw<
        { action: string; version: number }[]
      >`SELECT action, version FROM pickup_exception_events WHERE tenant_id=${tenantId}::uuid ORDER BY version`;
      assert.deepEqual(audit, [
        { action: "REPORTED", version: 1 },
        { action: "FOLLOWED", version: 2 },
        { action: "RESOLVED", version: 3 },
      ]);
      const reports = await Promise.allSettled(
        [1, 2, 3, 4].map(() =>
          service.report(staff, { studentId: child, date: "2026-12-01", category: "OVERDUE" }),
        ),
      );
      assert.equal(reports.filter((row) => row.status === "fulfilled").length, 1);
      for (const failed of reports) {
        if (failed.status !== "rejected") continue;
        const error = failed.reason;
        assert.equal(
          error.statusCode,
          409,
          JSON.stringify({
            name: error.name,
            code: error.code,
            metaCode: error.meta?.code,
            driverCode: error.meta?.driverAdapterError?.cause?.originalCode,
          }),
        );
      }
      const count = await db.pickupException.count({ where: { tenantId } });
      await db.$executeRawUnsafe(
        "ALTER TABLE pickup_exception_events RENAME TO pickup_exception_events_unavailable",
      );
      try {
        await assert.rejects(
          service.report(staff, {
            studentId: child,
            date: "2026-12-01",
            category: "NO_AUTHORIZATION",
          }),
        );
        assert.equal(await db.pickupException.count({ where: { tenantId } }), count);
      } finally {
        await db.$executeRawUnsafe(
          "ALTER TABLE pickup_exception_events_unavailable RENAME TO pickup_exception_events",
        );
      }
      assert.equal(await evidence(), before);
      await db.membership.update({
        where: { tenantId_id: { tenantId, id: teacherMember } },
        data: { status: "SUSPENDED" },
      });
      await assert.rejects(service.list(staff), { statusCode: 403 });
    } finally {
      await db.$disconnect();
    }
  },
);
