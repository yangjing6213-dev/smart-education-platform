import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { PrismaAttendanceService } from "../src/modules/attendance/prisma-attendance.service.js";
import { PrismaStudentTransferService } from "../src/modules/student-transfers/prisma-student-transfer.service.js";

const databaseUrl = process.env.TRANSFER_TEST_DATABASE_URL;
const rejectStatus = (operation: Promise<unknown>, status: number) =>
  assert.rejects(
    operation,
    (error: unknown) =>
      error instanceof Error && "statusCode" in error && error.statusCode === status,
  );

test(
  "same-campus transfers require independent approval, preserve rejected classes, and commit audit atomically",
  { skip: !databaseUrl },
  async () => {
    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl! }) });
    const tenantId = randomUUID(),
      otherTenant = randomUUID();
    const campusId = randomUUID(),
      otherCampus = randomUUID(),
      foreignCampus = randomUUID();
    const requesterId = randomUUID(),
      reviewerId = randomUUID(),
      outsiderId = randomUUID();
    const requesterMember = randomUUID(),
      reviewerMember = randomUUID(),
      outsiderMember = randomUUID(),
      foreignMember = randomUUID();
    const students = Array.from({ length: 6 }, () => randomUUID());
    const targetStudent = randomUUID(),
      closingTarget = randomUUID(),
      crossStudent = randomUUID(),
      foreignStudent = randomUUID();
    const today = "2026-12-14";
    const tomorrow = "2026-12-15";
    const initial = new Date("2026-12-14T17:00:00+08:00");
    const nextDay = new Date("2026-12-15T00:00:00+08:00");
    const priorDay = new Date("2026-12-13T23:59:59+08:00");
    let clock = priorDay;
    const service = new PrismaStudentTransferService(db, () => clock);
    const requester = {
      tenantId,
      campusId,
      actorId: requesterId,
      capabilities: ["students:transfer:request"],
    };
    const reviewer = {
      tenantId,
      campusId,
      actorId: reviewerId,
      capabilities: ["students:transfer:review"],
    };
    const outsider = { ...requester, actorId: outsiderId };
    const studentClass = async (id: string) =>
      (
        await db.student.findUniqueOrThrow({
          where: { tenantId_campusId_id: { tenantId, campusId, id } },
        })
      ).classRef;
    try {
      await db.tenant.createMany({
        data: [tenantId, otherTenant].map((id) => ({
          id,
          name: "合成转班测试机构",
          slug: `transfer-${id}`,
          status: "ACTIVE",
        })),
      });
      await db.campus.createMany({
        data: [
          { tenantId, id: campusId, name: "合成东校区", status: "ACTIVE" },
          { tenantId, id: otherCampus, name: "合成西校区", status: "ACTIVE" },
          { tenantId: otherTenant, id: foreignCampus, name: "合成其他机构校区", status: "ACTIVE" },
        ],
      });
      await db.user.createMany({
        data: [requesterId, reviewerId, outsiderId].map((id) => ({ id, status: "ACTIVE" })),
      });
      await db.membership.createMany({
        data: [
          { tenantId, id: requesterMember, userId: requesterId, status: "ACTIVE" },
          { tenantId, id: reviewerMember, userId: reviewerId, status: "ACTIVE" },
          { tenantId, id: outsiderMember, userId: outsiderId, status: "ACTIVE" },
          { tenantId: otherTenant, id: foreignMember, userId: reviewerId, status: "ACTIVE" },
        ],
      });
      await db.membershipCampus.createMany({
        data: [
          ...[requesterMember, reviewerMember, outsiderMember].map((membershipId) => ({
            tenantId,
            campusId,
            membershipId,
          })),
          { tenantId, campusId: otherCampus, membershipId: reviewerMember },
          { tenantId: otherTenant, campusId: foreignCampus, membershipId: foreignMember },
        ],
      });
      await db.membershipClass.createMany({
        data: [
          { tenantId, campusId, membershipId: requesterMember, classRef: "合成甲班" },
          { tenantId, campusId, membershipId: outsiderMember, classRef: "合成乙班" },
        ],
      });
      await db.student.createMany({
        data: [
          ...students.map((id, i) => ({
            tenantId,
            campusId,
            id,
            classRef: "合成甲班",
            status: "ACTIVE",
            displayRef: `示例学生${i + 1}`,
          })),
          {
            tenantId,
            campusId,
            id: targetStudent,
            classRef: "合成乙班",
            status: "ACTIVE",
            displayRef: "示例乙班学生",
          },
          {
            tenantId,
            campusId,
            id: closingTarget,
            classRef: "合成丙班",
            status: "ACTIVE",
            displayRef: "示例丙班学生",
          },
          {
            tenantId,
            campusId: otherCampus,
            id: crossStudent,
            classRef: "外校班",
            status: "ACTIVE",
            displayRef: "示例其他校区学生",
          },
          {
            tenantId: otherTenant,
            campusId: foreignCampus,
            id: foreignStudent,
            classRef: "其他机构班",
            status: "ACTIVE",
            displayRef: "示例其他机构学生",
          },
        ],
      });
      const listing = await service.list(requester);
      assert.equal(listing.students.length, 6);
      assert.deepEqual(
        listing.destinationClasses.slice().sort(),
        ["合成丙班", "合成乙班", "合成甲班"].sort(),
      );
      const input = { student_id: students[0]!, destination_class_ref: "合成乙班" };
      const pending = await service.create(requester, input);
      assert.equal(pending.status, "PENDING");
      assert.equal(await studentClass(input.student_id), "合成甲班");
      assert.deepEqual(
        pending.events.map((e) => e.action),
        ["CREATED"],
      );
      await rejectStatus(service.create(requester, input), 409);
      await rejectStatus(service.create(outsider, { ...input, student_id: students[1] }), 403);
      await rejectStatus(service.create(requester, { ...input, student_id: crossStudent }), 404);
      await rejectStatus(service.create(requester, { ...input, student_id: foreignStudent }), 404);
      await rejectStatus(
        service.create(requester, { ...input, destination_class_ref: "外校班" }),
        409,
      );
      await rejectStatus(
        service.create(requester, { ...input, destination_class_ref: "合成甲班" }),
        409,
      );
      await rejectStatus(service.create({ ...requester, capabilities: [] }, input), 403);
      await rejectStatus(
        service.review({ ...requester, capabilities: ["students:transfer:review"] }, pending.id, {
          decision: "APPROVE",
          expected_version: 1,
        }),
        403,
      );
      await rejectStatus(
        service.review(reviewer, pending.id, { decision: "APPROVE", expected_version: 2 }),
        409,
      );
      await rejectStatus(
        service.review({ ...reviewer, campusId: otherCampus }, pending.id, {
          decision: "APPROVE",
          expected_version: 1,
        }),
        404,
      );
      await rejectStatus(
        service.review(
          { ...reviewer, tenantId: otherTenant, campusId: foreignCampus },
          pending.id,
          { decision: "APPROVE", expected_version: 1 },
        ),
        404,
      );
      assert.equal((await service.list(outsider)).requests.length, 0);
      assert.equal((await service.list(reviewer)).requests[0]?.canApprove, false);
      await rejectStatus(service.review(reviewer, pending.id, { decision: "APPROVE", expected_version: 1 }), 409);
      assert.equal(await studentClass(input.student_id), "合成甲班");
      clock = new Date("2026-12-14T00:00:00+08:00");
      assert.equal((await service.list(reviewer)).requests[0]?.canApprove, true);
      const approved = await service.review(reviewer, pending.id, {
        decision: "APPROVE",
        expected_version: 1,
      });
      assert.equal(approved.status, "APPROVED");
      assert.equal(approved.version, 2);
      assert.equal(await studentClass(input.student_id), "合成乙班");
      assert.deepEqual(
        approved.events.map((e) => [e.action, e.actorId]),
        [
          ["CREATED", requesterId],
          ["APPROVED", reviewerId],
        ],
      );
      await rejectStatus(
        service.review(reviewer, pending.id, { decision: "REJECT", expected_version: 1 }),
        409,
      );

      const rejected = await service.create(requester, { ...input, student_id: students[1] });
      assert.equal(
        (await service.review(reviewer, rejected.id, { decision: "REJECT", expected_version: 1 }))
          .status,
        "REJECTED",
      );
      assert.equal(await studentClass(students[1]!), "合成甲班");

      // Two teachers keep their own class scopes throughout the handover.
      const attendance = new PrismaAttendanceService(db, () => clock);
      const writer = (actorId: string) => ({
        scopes: [{ scope: { tenantId, campusId, actorId }, capabilities: ["attendance:write"] }],
      } as const);
      const source = writer(requesterId);
      const destination = writer(outsiderId);
      clock = priorDay;
      const handover = await service.create(requester, { ...input, student_id: students[1] });
      clock = initial;
      const approve = () => service.review(reviewer, handover.id, { decision: "APPROVE", expected_version: 1 });
      const blocked = async () => {
        const item = (await service.list(reviewer)).requests.find(row => row.id === handover.id);
        assert.equal(item?.canReview, true);
        assert.equal(item?.canApprove, false);
        await rejectStatus(approve(), 409);
        assert.equal(await studentClass(students[1]!), "合成甲班");
        assert.equal(await db.studentTransferAuditEvent.count({
          where: { tenantId, campusId, requestId: handover.id },
        }), 1);
      };
      const day = { student_id: students[1]!, service_date: today };
      const opened = await attendance.create(source, day);
      assert.ok(opened.ok);
      const record = opened.data.id;
      await blocked();
      assert.ok((await attendance.transition(source, record, { version: 1, time: "09:00" }, "arrive")).ok);
      await blocked();
      clock = nextDay;
      await blocked(); // An unresolved stay must not disappear into the former class at midnight.
      clock = initial;
      assert.ok((await attendance.withdraw(source, record, 2)).ok);
      await blocked();
      assert.ok((await attendance.transition(source, record, { version: 3, time: "09:10" }, "arrive")).ok);
      assert.ok((await attendance.transition(source, record, { version: 4, time: "17:00" }, "depart")).ok);
      const correction = {
        version: 5, reason: "TIME_ENTRY_ERROR",
        proposed: { status: "DEPARTED", arrival_time: "09:15", departure_time: "17:00" },
      } as const;
      assert.ok((await attendance.requestCorrection(source, record, correction)).ok);
      await blocked();
      clock = nextDay;
      await blocked(); // Pending corrections remain actionable only by the original class.
      clock = initial;
      await db.membershipClass.create({
        data: { tenantId, campusId, membershipId: reviewerMember, classRef: "合成甲班" },
      });
      assert.ok((await attendance.reviewCorrection({
        scopes: [{ scope: { tenantId, campusId, actorId: reviewerId }, capabilities: ["attendance:review"] }],
      }, record, { version: 6, action: "return" })).ok);
      assert.equal((await approve()).status, "APPROVED");
      assert.equal(await studentClass(students[1]!), "合成乙班");
      const history = await attendance.getStaff(source, record);
      assert.ok(history.ok && history.data.status === "DEPARTED");
      assert.deepEqual(history.data.actions, []);
      assert.ok(!(await attendance.requestCorrection(source, record, { ...correction, version: 7 })).ok);
      assert.ok(!(await attendance.getStaff(destination, record)).ok);
      assert.ok(!(await attendance.create(destination, day)).ok);
      assert.equal(await db.attendanceRecord.count({
        where: { tenantId, campusId, studentId: day.student_id, serviceDate: new Date(today) },
      }), 1);
      assert.ok(!(await attendance.create(destination, { ...day, service_date: tomorrow })).ok);
      clock = nextDay;
      assert.ok(!(await attendance.create(source, { ...day, service_date: tomorrow })).ok);
      const newDay = await attendance.create(destination, { ...day, service_date: tomorrow });
      assert.ok(newDay.ok && newDay.data.class_ref === "合成乙班");
      assert.ok(!(await attendance.getStaff(source, newDay.data.id)).ok);
      const nextArrival = await attendance.transition(destination, newDay.data.id, { version: 1, time: "08:10" }, "arrive");
      assert.ok(nextArrival.ok && nextArrival.data.arrival_time === "00:00");
      clock = initial;

      // Withdrawal clears only the arrival, not today's unique class record.
      const withdrawn = randomUUID();
      await db.student.create({
        data: { tenantId, campusId, id: withdrawn, displayRef: "模拟次日转班", classRef: "合成甲班", status: "ACTIVE" },
      });
      const transfer = await service.create(requester, { ...input, student_id: withdrawn });
      const reviewTransfer = () => service.review(reviewer, transfer.id, { decision: "APPROVE", expected_version: 1 });
      const prior = await attendance.create(source, { student_id: withdrawn, service_date: today });
      assert.ok(prior.ok);
      assert.ok((await attendance.transition(source, prior.data.id, { version: 1, time: "17:00" }, "arrive")).ok);
      assert.ok((await attendance.withdraw(source, prior.data.id, 2)).ok);
      await rejectStatus(reviewTransfer(), 409);
      clock = nextDay;
      assert.equal((await service.list(reviewer)).requests.find(r => r.id === transfer.id)?.canApprove, true);
      assert.equal(await studentClass(withdrawn), "合成甲班");
      assert.equal((await reviewTransfer()).status, "APPROVED");
      const archived = await attendance.getStaff(source, prior.data.id);
      assert.ok(archived.ok && archived.data.status === "NOT_ARRIVED");
      assert.deepEqual(archived.data.actions, []);
      const entry = await attendance.create(destination, { student_id: withdrawn, service_date: tomorrow });
      assert.ok(entry.ok && entry.data.class_ref === "合成乙班");
      assert.ok(!(await attendance.getStaff(source, entry.data.id)).ok);
      clock = initial;

      clock = priorDay;
      const stale = await service.create(requester, { ...input, student_id: students[2] });
      clock = initial;
      const staleStudentId = students[2];
      assert.ok(staleStudentId);
      await db.student.updateMany({
        where: { tenantId, campusId, id: staleStudentId },
        data: { classRef: "合成乙班" },
      });
      await rejectStatus(
        service.review(reviewer, stale.id, { decision: "APPROVE", expected_version: 1 }),
        409,
      );
      assert.equal(
        (await service.list(reviewer)).requests.find((r) => r.id === stale.id)?.canApprove,
        false,
      );
      await service.review(reviewer, stale.id, { decision: "REJECT", expected_version: 1 });

      clock = priorDay;
      const noTarget = await service.create(requester, {
        student_id: students[3],
        destination_class_ref: "合成丙班",
      });
      clock = initial;
      await db.student.updateMany({
        where: { tenantId, campusId, id: closingTarget },
        data: { status: "INACTIVE" },
      });
      await rejectStatus(
        service.review(reviewer, noTarget.id, { decision: "APPROVE", expected_version: 1 }),
        409,
      );
      await service.review(reviewer, noTarget.id, { decision: "REJECT", expected_version: 1 });

      clock = priorDay;
      const race = await service.create(requester, { ...input, student_id: students[3] });
      clock = initial;
      const [moved, registered] = await Promise.allSettled([
        service.review(reviewer, race.id, { decision: "APPROVE", expected_version: 1 }),
        attendance.create(source, { student_id: students[3]!, service_date: today }),
      ]);
      assert.ok(registered.status === "fulfilled");
      if (moved.status === "rejected") assert.equal(moved.reason.statusCode, 409);
      assert.equal(registered.value.ok, moved.status === "rejected");
      assert.equal(await studentClass(students[3]!), registered.value.ok ? "合成甲班" : "合成乙班");
      assert.equal(await db.attendanceRecord.count({
        where: { tenantId, campusId, studentId: students[3]!, serviceDate: new Date(today) },
      }), registered.value.ok ? 1 : 0);

      clock = priorDay;
      const competing = await Promise.allSettled(
        [1, 2].map(() => service.create(requester, { ...input, student_id: students[4] })),
      );
      assert.equal(competing.filter((r) => r.status === "fulfilled").length, 1);
      const created = competing.find((r) => r.status === "fulfilled");
      assert.ok(created?.status === "fulfilled");
      clock = initial;
      const reviews = await Promise.allSettled(
        ["APPROVE", "REJECT"].map((decision) =>
          service.review(reviewer, created.value.id, { decision, expected_version: 1 }),
        ),
      );
      assert.equal(reviews.filter((r) => r.status === "fulfilled").length, 1);
      assert.equal(
        await db.studentTransferAuditEvent.count({
          where: { tenantId, campusId, requestId: created.value.id },
        }),
        2,
      );

      clock = priorDay;
      const rollback = await service.create(requester, { ...input, student_id: students[5] });
      clock = initial;
      await db.$executeRawUnsafe(
        "CREATE FUNCTION transfer_test_audit_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'intentional synthetic audit failure'; END; $$",
      );
      await db.$executeRawUnsafe(
        "CREATE TRIGGER transfer_test_audit_failure BEFORE INSERT ON student_transfer_audit_events FOR EACH ROW EXECUTE FUNCTION transfer_test_audit_failure()",
      );
      try {
        await assert.rejects(
          service.review(reviewer, rollback.id, { decision: "APPROVE", expected_version: 1 }),
          /intentional synthetic audit failure/u,
        );
        assert.equal(await studentClass(students[5]!), "合成甲班");
        assert.equal(
          (
            await db.studentTransferRequest.findUniqueOrThrow({
              where: { tenantId_campusId_id: { tenantId, campusId, id: rollback.id } },
            })
          ).status,
          "PENDING",
        );
        assert.equal(
          await db.studentTransferAuditEvent.count({
            where: { tenantId, campusId, requestId: rollback.id },
          }),
          1,
        );
      } finally {
        await db.$executeRawUnsafe(
          "DROP TRIGGER transfer_test_audit_failure ON student_transfer_audit_events",
        );
        await db.$executeRawUnsafe("DROP FUNCTION transfer_test_audit_failure()");
      }
      for (const sql of [
        "UPDATE student_transfer_audit_events SET request_version = request_version",
        "DELETE FROM student_transfer_audit_events",
        "TRUNCATE student_transfer_audit_events",
      ])
        await assert.rejects(db.$executeRawUnsafe(sql), /append-only/u);
      await db.membership.update({
        where: { tenantId_id: { tenantId, id: reviewerMember } },
        data: { status: "SUSPENDED" },
      });
      await rejectStatus(service.list(reviewer), 403);
    } finally {
      await db.$disconnect();
    }
  },
);
