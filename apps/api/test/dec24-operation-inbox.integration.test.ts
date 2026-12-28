import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import type { IdentityCapability, TrailRole } from "@student-care/contracts";
import { managedAccountCapabilities } from "../src/nest/invite-account.store.js";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { PrismaSupplyRequestService } from "../src/modules/supplies/prisma-supply-request.service.js";
import { readOperationInbox } from "../src/modules/growth-trail/operation-inbox.js";
import { viewer } from "../src/modules/growth-trail/access.js";

test(
  "only the current class and the published note audience receive school messages, with stable pagination",
  { skip: !process.env.TEST_OPERATION_MESSAGE_DATABASE_URL },
  async () => {
    const url = new URL(process.env.TEST_OPERATION_MESSAGE_DATABASE_URL!);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.pathname, "/dec24_messages_synthetic");
    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) });
    const tenantId = randomUUID(),
      campusId = randomUUID(),
      studentId = randomUUID(),
      noteId = randomUUID();
    const teacher = randomUUID(),
      admin = randomUUID(),
      parent = randomUUID(),
      other = randomUUID(),
      secondTeacher = randomUUID(),
      teacherMember = randomUUID();
    try {
      await db.tenant.create({
        data: { id: tenantId, slug: "mock-" + tenantId, name: "模拟校务机构", status: "ACTIVE" },
      });
      await db.campus.create({
        data: { id: campusId, tenantId, name: "模拟校区", status: "ACTIVE" },
      });
      for (const [actor, role] of [
        [teacher, "STAFF"],
        [secondTeacher, "STAFF"],
        [admin, "INSTITUTION_ADMIN"],
        [parent, "GUARDIAN"],
        [other, "GUARDIAN"],
      ] as const) {
        const id = actor === teacher ? teacherMember : randomUUID();
        await db.user.create({ data: { id: actor, status: "ACTIVE" } });
        await db.membership.create({
          data: { id, tenantId, userId: actor, role, status: "ACTIVE" },
        });
        await db.membershipCampus.create({ data: { tenantId, campusId, membershipId: id } });
        if (actor === teacher)
          await db.membershipClass.create({
            data: { tenantId, campusId, membershipId: id, classRef: "模拟甲班" },
          });
      }
      await db.student.create({
        data: {
          id: studentId,
          tenantId,
          campusId,
          classRef: "模拟甲班",
          displayRef: "模拟学生",
          status: "ACTIVE",
        },
      });
      const application = await db.bindingApplication.create({
        data: {
          tenantId,
          campusId,
          applicantUserId: parent,
          onboardingScopeRef: randomUUID(),
          studentCandidateRef: studentId,
          status: "APPROVED",
          reviewedByMembershipId: teacherMember,
          reviewedAt: new Date(),
        },
      });
      const relationship = await db.guardianRelationship.create({
        data: {
          tenantId,
          campusId,
          studentId,
          bindingApplicationId: application.id,
          guardianUserId: parent,
          status: "ACTIVE",
          approvedByMembershipId: teacherMember,
          approvedAt: new Date(),
        },
      });
      const day = new Date(),
        common = {
          tenantId,
          campusId,
          studentId,
          classRef: "模拟甲班",
          serviceDate: day,
          status: "ARRIVED" as const,
          arrivalTime: "09:00",
          recordedByMembershipId: teacherMember,
          updatedByMembershipId: teacherMember,
        };
      const att = await db.attendanceRecord.create({ data: common });
      await db.attendanceRecordRevision.create({
        data: {
          tenantId,
          campusId,
          attendanceRecordId: att.id,
          version: 1,
          action: "ARRIVED",
          status: "ARRIVED",
          arrivalTime: "09:00",
          corrected: false,
          updatedByMembershipId: teacherMember,
          updatedAt: day,
        },
      });
      await db.$executeRaw`INSERT INTO growth_trail_notes(tenant_id,campus_id,id,kind,class_ref,author_id,day,content,excerpt,media_count)
      VALUES(${tenantId}::uuid,${campusId}::uuid,${noteId}::uuid,'homework','模拟甲班',${teacherMember}::uuid,CURRENT_DATE,'[{"type":"text","text":"模拟作业"}]','模拟作业',0)`;
      await db.$executeRaw`INSERT INTO growth_trail_audience(tenant_id,campus_id,note_id,relationship_id) VALUES(${tenantId}::uuid,${campusId}::uuid,${noteId}::uuid,${relationship.id}::uuid)`;
      const report = await db.childMonthlyReport.create({
        data: {
          tenantId,
          campusId,
          studentId,
          classRef: "模拟甲班",
          month: "2026-12",
          status: "PUBLISHED",
          publicationVersion: 1,
          reviewedByMembershipId: teacherMember,
          createdByMembershipId: teacherMember,
          updatedByMembershipId: teacherMember,
          sources: [],
          learningParticipation: "PROGRESSING",
          dailyHabits: "PROGRESSING",
          activityParticipation: "PROGRESSING",
          familySchoolCollaboration: "PROGRESSING",
        },
      });
      await db.childMonthlyEvent.create({
        data: {
          tenantId,
          campusId,
          reportId: report.id,
          version: 1,
          sourceVersion: 1,
          status: "PUBLISHED",
          action: "PUBLISH",
          actorUserId: teacher,
        },
      });
      const read = (
        actorId: string,
        role: TrailRole,
        offset = 0,
        extra: IdentityCapability[] = [],
        selectedCampus = campusId,
      ) =>
        db.$transaction(async (tx) =>
          readOperationInbox(
            tx,
            await viewer(tx, {
              tenantId,
              campusId: selectedCampus,
              actorId,
              role,
              capabilities: [
                ...managedAccountCapabilities(
                  role === "admin" ? "INSTITUTION_ADMIN" : role === "staff" ? "STAFF" : "GUARDIAN",
                ),
                ...extra,
              ],
            }),
            offset,
          ),
        );
      const kinds = (items: Awaited<ReturnType<typeof read>>) =>
        new Set(items.messages?.map((m) => m.kind));
      const received = await read(parent, "parent");
      assert.equal(received.role, "parent");
      assert.ok(
      received.messages?.every((m) => m.kind === "homework"
        ? Object.keys(m).sort().join(",") === "at,id,kind,target,title" && m.target === noteId
        : Object.keys(m).sort().join(",") === "at,id,kind,title"),
      );
      assert.deepEqual([...kinds(received)].sort(), ["arrival", "binding", "homework", "monthly"]);
      assert.equal((await read(other, "parent")).messages?.length, 0);
      assert.ok(kinds(await read(teacher, "staff")).has("arrival"));
      assert.ok(kinds(await read(admin, "admin")).has("monthly"));
      await db.attendanceRecordRevision.create({
        data: {
          tenantId,
          campusId,
          attendanceRecordId: att.id,
          version: 2,
          action: "CORRECTION_REQUESTED",
          status: "ARRIVED",
          arrivalTime: "09:00",
          corrected: false,
          updatedByMembershipId: teacherMember,
          updatedAt: day,
        },
      });
      for (const [actor, role] of [[teacher, "staff"], [admin, "admin"]] as const) {
        assert.ok((await read(actor, role)).messages!.some((m) => m.title === "学生考勤 · 已申请纠错"));
      }
      assert.equal(
        (await read(parent, "parent")).messages!.filter((m) => m.kind === "arrival").length,
        1,
      );
      // A change before the enrollment begins is a new event; retrying the same date is not.
      const setEnrollment = async (
        days: number,
        selectedCampus = campusId,
      ) => db.$executeRaw`INSERT INTO teacher_attendance_enrollments
        (tenant_id,campus_id,teacher_id,start_date,actor_id)
        VALUES (${tenantId}::uuid,${selectedCampus}::uuid,${teacher}::uuid,CURRENT_DATE+${days}::int,${admin}::uuid)
        ON CONFLICT(tenant_id,teacher_id) DO UPDATE SET start_date=excluded.start_date,campus_id=excluded.campus_id`;
      const enrollmentMessages = async (
        actor: string,
        role: TrailRole,
        selectedCampus = campusId,
      ) =>
        (await read(actor, role, 0, [], selectedCampus)).messages!.filter((m) =>
          m.title.startsWith("教师考勤 · "),
        );
      await setEnrollment(2);
      await setEnrollment(3);
      await setEnrollment(3);
      assert.deepEqual(
        (await enrollmentMessages(teacher, "staff")).map((m) => m.title),
        ["教师考勤 · 已更新", "教师考勤 · 已登记"],
      );
      assert.equal((await enrollmentMessages(admin, "admin")).length, 2);
      assert.equal((await enrollmentMessages(parent, "parent")).length, 0);
      assert.equal((await enrollmentMessages(secondTeacher, "staff")).length, 0);
      const transferCampus = randomUUID();
      await db.campus.create({
        data: { id: transferCampus, tenantId, name: "模拟乙校区", status: "ACTIVE" },
      });
      await db.membershipCampus.create({
        data: { tenantId, campusId: transferCampus, membershipId: teacherMember },
      });
      await setEnrollment(4, transferCampus);
      await setEnrollment(5, transferCampus);
      assert.equal((await enrollmentMessages(admin, "admin")).length, 0);
      assert.deepEqual(
        (await enrollmentMessages(teacher, "staff", transferCampus)).map((m) => m.title),
        ["教师考勤 · 已更新", "教师考勤 · 已更新"],
      );
      await db.$executeRaw`DELETE FROM teacher_attendance_enrollments WHERE tenant_id=${tenantId}::uuid AND teacher_id=${teacher}::uuid`;
      assert.equal((await enrollmentMessages(teacher, "staff")).length, 0);
      assert.equal(
        (
          await db.$queryRaw<
            { count: bigint }[]
          >`SELECT count(*) AS count FROM operational_message_events
        WHERE tenant_id=${tenantId}::uuid AND source='TEACHER_ENROLL' AND entity_id=${teacher}::uuid`
        )[0]?.count,
        0n,
      );

      const monthsAgo = (n: number) =>
        new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() - n, 15, 12));
      const at7 = monthsAgo(7),
        at11 = monthsAgo(11),
        at13 = monthsAgo(13);
      const fee = await db.feeDocument.create({
        data: {
          tenantId,
          campusId,
          studentId,
          documentType: "BILL",
          title: "模拟缴费",
          summary: "模拟测试",
          period: at11.toISOString().slice(0, 7),
          validFrom: at13,
          validTo: day,
          createdByMembershipId: teacherMember,
        },
      });
      for (const [index, occurred] of [at7, at11, at13].entries()) {
        await db.feeLedgerEntry.create({
          data: {
            tenantId,
            campusId,
            documentId: fee.id,
            studentId,
            entryType: "PAYMENT",
            amountMinor: 1n,
            period: occurred.toISOString().slice(0, 7),
            occurredOn: occurred,
            createdByMembershipId: teacherMember,
            createdAt: occurred,
          },
        });
        await db.feeDocumentAuditEvent.create({
          data: {
            tenantId,
            campusId,
            documentId: fee.id,
            actorMembershipId: teacherMember,
            action: "UPDATED",
            documentVersion: index + 1,
            occurredAt: occurred,
          },
        });
      }
      await db.$executeRaw`INSERT INTO campus_account_security_events(tenant_id,campus_id,id,source,subject_id,actor_user_id,action,outcome,occurred_at)
        VALUES (${tenantId}::uuid,${campusId}::uuid,gen_random_uuid(),'SESSION',${parent}::uuid,${parent}::uuid,'SESSION_STARTED','SUCCESS',${at7})`;
      const olderMessages = async (actor: string, role: TrailRole) =>
        (await read(actor, role))
          .messages!.filter((m) => m.at <= at7.toISOString())
          .map((m) => m.at);
      for (const [actor, role] of [
        [parent, "parent"],
        [admin, "admin"],
      ] as const)
        assert.deepEqual(
          await olderMessages(actor, role),
          [at7, at7, at11, at11].map((d) => d.toISOString()),
        );
      assert.deepEqual(await olderMessages(other, "parent"), []);
      assert.deepEqual(await olderMessages(teacher, "staff"), []);
      const supplies = new PrismaSupplyRequestService(db);
      const staffSupply = {
        tenantId,
        campusId,
        actorId: teacher,
        capabilities: ["supply:read", "supply:create", "supply:submit", "supply:claim"],
        detailed: true,
      };
      const managerSupply = {
        tenantId,
        campusId,
        actorId: admin,
        capabilities: ["supply:read", "supply:review"],
      };
      const draft = await supplies.create(staffSupply, {
        classRef: "校区共用",
        campusShared: true,
        catalog: "STATIONERY_SET",
        quantity: 1,
        purpose: "CLASS_ACTIVITY",
      });
      await supplies.command(staffSupply, draft.id, { action: "SUBMIT", version: 1 });
      await supplies.command(managerSupply, draft.id, { action: "CONFIRM", version: 2 });
      const rule = randomUUID();
      await db.$executeRaw`INSERT INTO teacher_attendance_rules(tenant_id,campus_id,id,effective_date,payload,actor_id)
      VALUES(${tenantId}::uuid,${campusId}::uuid,${rule}::uuid,CURRENT_DATE,'{}',${admin}::uuid)`;
      await db.$executeRaw`INSERT INTO teacher_attendance_facts(tenant_id,campus_id,teacher_id,day,slot,rule_id,definition)
      VALUES(${tenantId}::uuid,${campusId}::uuid,${teacher}::uuid,CURRENT_DATE,'AM_IN',${rule}::uuid,'{}')`;
      await db.$executeRaw`INSERT INTO teacher_attendance_corrections(tenant_id,campus_id,teacher_id,day,slot,actual_time,reason,status,reviewer_id,review_reason,reviewed_at)
      VALUES(${tenantId}::uuid,${campusId}::uuid,${teacher}::uuid,CURRENT_DATE,'AM_IN','08:10','模拟原因','APPROVED',${admin}::uuid,'模拟复核',CURRENT_TIMESTAMP)`;
      const staffMessages = (await read(teacher, "staff")).messages!;
      assert.ok(staffMessages.some((m) => m.kind === "supply" && m.title === "物资申请审核通过"));
      assert.ok(
        staffMessages.some((m) => m.kind === "attendance" && m.title === "考勤异常 · 审核通过"),
      );
      assert.ok(
        !(await read(parent, "parent")).messages?.some(
          (m) => m.kind === "supply" || m.kind === "attendance",
        ),
      );
      const notice = await db.notice.create({
        data: {
          tenantId,
          campusId,
          templateCode: "CLASS_ACTIVITY",
          target: "CLASS",
          classRef: "模拟甲班",
          createdByMembershipId: teacherMember,
        },
      });
      const noticeKey = { tenantId_campusId_id: { tenantId, campusId, id: notice.id } };
      await db.notice.update({ where: noticeKey, data: { version: 2, status: "SUBMITTED" } });
      await db.notice.update({
        where: noticeKey,
        data: { version: 3, status: "APPROVED", reviewedByMembershipId: teacherMember },
      });
      assert.ok(!(await read(parent, "parent")).messages!.some((m) => m.kind === "notice"));
      await db.notice.update({
        where: noticeKey,
        data: { version: 4, status: "PUBLISHED", published: true, publishedAt: day },
      });
      await db.notice.update({ where: noticeKey, data: { version: 4, status: "PUBLISHED" } });
      assert.deepEqual(
        (await read(parent, "parent"))
          .messages!.filter((m) => m.kind === "notice")
          .map((m) => m.title),
        ["学园通知 · 已发布"],
      );
      assert.equal(
        (await read(teacher, "staff")).messages!.filter((m) => m.kind === "notice").length,
        0,
      );
      assert.equal(
        (await read(teacher, "staff", 0, ["notice:create"])).messages!.filter(
          (m) => m.kind === "notice",
        ).length,
        4,
      );
      assert.equal((await read(other, "parent")).messages!.length, 0);
      await db.notice.update({
        where: noticeKey,
        data: { version: 5, status: "REVOKED", published: false, revokedAt: day },
      });
      assert.equal(
        (await read(parent, "parent")).messages!.filter((m) => m.kind === "notice").length,
        0,
      );
      assert.equal(
        (await read(admin, "admin")).messages!.filter((m) => m.kind === "notice").length,
        5,
      );
      // Its original author no longer holds the class assignment.
      const assignment = { tenantId, campusId, membershipId: teacherMember, classRef: "模拟甲班" };
      await db.membershipClass.deleteMany({ where: assignment });
      assert.ok(
        !(await read(teacher, "staff", 0, ["notice:create"])).messages!.some((m) => m.kind === "notice"),
      );
      await db.membershipClass.create({ data: assignment });
      await db.notice.delete({ where: noticeKey });
      assert.equal(
        (
          await db.$queryRaw<
            { count: bigint }[]
          >`SELECT count(*) AS count FROM operational_message_events WHERE entity_id=${notice.id}::uuid`
        )[0]?.count,
        0n,
      );
      await db.$executeRaw`INSERT INTO campus_account_security_events(tenant_id,campus_id,id,source,subject_id,actor_user_id,action,outcome,occurred_at)
      SELECT ${tenantId}::uuid,${campusId}::uuid,gen_random_uuid(),'SESSION',${parent}::uuid,${parent}::uuid,'SESSION_STARTED','SUCCESS',CURRENT_TIMESTAMP FROM generate_series(1,52)`;
      const first = await read(parent, "parent"),
        second = await read(parent, "parent", 50);
      assert.equal(first.more, true);
      assert.equal(first.messages?.length, 50);
      assert.equal(second.more, false);
      const ids = [...first.messages!, ...second.messages!].map((m) => m.id);
      assert.equal(new Set(ids).size, ids.length);
      assert.deepEqual((await read(parent, "parent")).messages, first.messages);
      await db.guardianRelationship.update({
        where: { tenantId_campusId_id: { tenantId, campusId, id: relationship.id } },
        data: { status: "RELEASED", releasedAt: day, version: { increment: 1 } },
      });
      const after = kinds(await read(parent, "parent", 50));
      for (const kind of ["arrival", "homework", "monthly"] as const)
        assert.equal(after.has(kind), false);
      assert.equal((await read(other, "parent")).messages?.length, 0);
    } finally {
      await db.$disconnect();
    }
  },
);
