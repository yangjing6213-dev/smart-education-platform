import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { PrismaCampusStatisticsService } from "../src/modules/statistics/prisma-campus-statistics.service.js";

test(
  "campus statistics read four persisted domains with date, role and campus isolation and no writes",
  { skip: !process.env.DATABASE_URL },
  async () => {
    const url = new URL(process.env.DATABASE_URL!);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.port, "56524");
    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) });
    const tenantId = randomUUID(),
      campusId = randomUUID(),
      west = randomUUID();
    const teacher = randomUUID(),
      admin = randomUUID(),
      parent = randomUUID(),
      westTeacher = randomUUID(),
      actors = [teacher, admin, parent, westTeacher],
      members = actors.map(() => randomUUID());
    const child = randomUUID(),
      second = randomUUID(),
      westChild = randomUUID();
    try {
      await db.tenant.create({
        data: {
          id: tenantId,
          slug: "statistics-" + tenantId,
          name: "虚构统计机构",
          status: "ACTIVE",
        },
      });
      await db.campus.createMany({
        data: [
          { tenantId, id: campusId, name: "四小校区", status: "ACTIVE" },
          { tenantId, id: west, name: "滨海校区", status: "ACTIVE" },
        ],
      });
      for (let i = 0; i < actors.length; i++) {
        await db.user.create({ data: { id: actors[i]!, status: "ACTIVE" } });
        await db.membership.create({
          data: {
            tenantId,
            id: members[i]!,
            userId: actors[i]!,
            status: "ACTIVE",
            role: i === 1 ? "INSTITUTION_ADMIN" : i === 2 ? "GUARDIAN" : "STAFF",
          },
        });
        await db.membershipCampus.create({
          data: { tenantId, campusId: i === 3 ? west : campusId, membershipId: members[i]! },
        });
      }
      await db.membershipCampus.create({
        data: { tenantId, campusId: west, membershipId: members[1]! },
      });
      for (const [target, classRef] of [
        [campusId, "虚构一班"],
        [campusId, "虚构二班"],
        [west, "虚构一班"],
      ] as const)
        await db.$executeRaw`INSERT INTO campus_classes(tenant_id,campus_id,class_ref) VALUES(${tenantId}::uuid,${target}::uuid,${classRef})`;
      for (const [id, campus, cls] of [
        [child, campusId, "虚构一班"],
        [second, campusId, "虚构二班"],
        [westChild, west, "虚构一班"],
      ] as const)
        await db.student.create({
          data: {
            tenantId,
            campusId: campus,
            id,
            classRef: cls,
            displayRef: "虚构统计学生",
            status: "ACTIVE",
          },
        });
      for (const date of ["2026-12-01", "2026-11-29"])
        await db.workTask.create({
          data: {
            tenantId,
            campusId,
            classRef: "虚构一班",
            code: "DAILY_CHECK",
            targetType: "CLASS",
            targetRef: "虚构一班",
            dueDate: new Date(date + "T00:00:00.000Z"),
            priority: "NORMAL",
            createdByMembershipId: members[1]!,
            assigneeMembershipId: members[0]!,
            updatedByMembershipId: members[1]!,
          },
        });
      for (const [studentId, target, cls, member] of [
        [child, campusId, "虚构一班", members[0]!],
        [second, campusId, "虚构二班", members[0]!],
        [westChild, west, "虚构一班", members[3]!],
      ] as const)
        await db.attendanceRecord.create({
          data: {
            tenantId,
            campusId: target,
            studentId,
            classRef: cls,
            serviceDate: new Date("2026-12-01T00:00:00.000Z"),
            status: "ARRIVED",
            arrivalTime: "09:00",
            recordedByMembershipId: member,
            updatedByMembershipId: member,
          },
        });
      await db.pickupException.create({
        data: {
          tenantId,
          campusId,
          studentId: child,
          classRef: "虚构一班",
          date: new Date("2026-12-01T00:00:00.000Z"),
          category: "OVERDUE",
          createdByMembershipId: members[0]!,
        },
      });
      const app = await db.bindingApplication.create({
        data: {
          tenantId,
          campusId,
          applicantUserId: parent,
          onboardingScopeRef: randomUUID(),
          studentCandidateRef: child,
          status: "APPROVED",
          reviewedByMembershipId: members[1]!,
          reviewedAt: new Date(),
        },
      });
      const link = await db.guardianRelationship.create({
        data: {
          tenantId,
          campusId,
          bindingApplicationId: app.id,
          guardianUserId: parent,
          studentId: child,
          approvedByMembershipId: members[1]!,
          approvedAt: new Date(),
        },
      });
      await db.healthIncident.create({
        data: {
          tenantId,
          campusId,
          studentId: child,
          guardianRelationshipId: link.id,
          guardianUserId: parent,
          guardianRelationshipVersion: link.version,
          observationCode: "ROUTINE_OBSERVATION",
          dispositionCode: "OBSERVATION_RECHECKED",
          createdByMembershipId: members[0]!,
          updatedByMembershipId: members[0]!,
          updatedAt: new Date("2026-12-01T16:05:00.000Z"),
        },
      });
      const clock = await db.$queryRaw<
        { timezone: string; stored_utc: string; stored_beijing: string }[]
      >`SELECT current_setting('TimeZone') AS timezone,to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI:SS') AS stored_utc,to_char(updated_at AT TIME ZONE 'Asia/Shanghai','YYYY-MM-DD HH24:MI:SS') AS stored_beijing FROM health_incidents WHERE tenant_id=${tenantId}::uuid`;
      assert.deepEqual(clock, [
        {
          timezone: "UTC",
          stored_utc: "2026-12-01 16:05:00",
          stored_beijing: "2026-12-02 00:05:00",
        },
      ]);
      const service = new PrismaCampusStatisticsService(db),
        scope = { tenantId, campusId, actorId: admin, capabilities: ["memberships:manage"] },
        filter = { from: "2026-12-01", to: "2026-12-02" };
      const snapshot = async () =>
        JSON.stringify(
          await Promise.all([
            db.workTask.findMany({ where: { tenantId } }),
            db.attendanceRecord.findMany({ where: { tenantId } }),
            db.pickupException.findMany({ where: { tenantId } }),
            db.healthIncident.findMany({ where: { tenantId } }),
          ]),
        );
      const before = await snapshot(),
        value = await service.read(scope, filter);
      assert.deepEqual(value.totals, {
        TASK: 1,
        ATTENDANCE: 2,
        PICKUP_EXCEPTION: 1,
        HEALTH_INCIDENT: 1,
        total: 5,
      });
      assert.equal(value.groups.find((g) => g.kind === "HEALTH_INCIDENT")?.date, "2026-12-02");
      assert.equal(
        (await service.read(scope, { ...filter, classRef: "虚构一班" })).totals.total,
        4,
      );
      assert.equal(
        (await service.read(scope, { from: "2026-12-01", to: "2026-12-01" })).totals
          .HEALTH_INCIDENT,
        0,
      );
      assert.equal((await service.read({ ...scope, campusId: west }, filter)).totals.total, 1);
      assert.equal(
        (await service.read(scope, { from: "2026-12-03", to: "2026-12-03" })).totals.total,
        0,
      );
      for (const actorId of [teacher, parent])
        await assert.rejects(service.read({ ...scope, actorId }, filter), { statusCode: 403 });
      await assert.rejects(service.read({ ...scope, tenantId: randomUUID() }, filter), {
        statusCode: 403,
      });
      await assert.rejects(service.read(scope, { ...filter, classRef: "其他校区班级" }), {
        statusCode: 403,
      });
      await assert.rejects(service.read(scope, { ...filter, to: "2027-01-02" }), {
        statusCode: 400,
      });
      assert.equal(await snapshot(), before);
      await db.workTask.createMany({
        data: Array.from({ length: 10000 }, () => ({
          tenantId,
          campusId,
          classRef: "虚构一班",
          code: "DAILY_CHECK" as const,
          targetType: "CLASS" as const,
          targetRef: "虚构一班",
          dueDate: new Date("2026-12-01T00:00:00.000Z"),
          priority: "NORMAL" as const,
          createdByMembershipId: members[1]!,
          assigneeMembershipId: members[0]!,
          updatedByMembershipId: members[1]!,
        })),
      });
      await assert.rejects(service.read(scope, filter), {
        statusCode: 400,
        code: "FILTER_TOO_LARGE",
      });
      assert.equal(
        (await service.read(scope, { ...filter, classRef: "虚构二班" })).totals.total,
        1,
      );
      await db.membership.update({
        where: { tenantId_id: { tenantId, id: members[1]! } },
        data: { status: "SUSPENDED" },
      });
      await assert.rejects(service.read(scope, filter), { statusCode: 403 });
    } finally {
      await db.$disconnect();
    }
  },
);
