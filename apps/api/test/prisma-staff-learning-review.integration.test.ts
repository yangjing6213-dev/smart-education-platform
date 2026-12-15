import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { PrismaStaffLearningReviewService } from "../src/modules/learning/prisma-staff-learning-review.service.js";
import { PrismaParentLearningSummaryService } from "../src/modules/learning/prisma-parent-learning-summary.service.js";
import { campusOperationsFixture } from "./helpers/campus-operations-fixture.js";
test(
  "assigned teacher reviews actual ended sessions, sees parent requests, and publishes an immutable exact parent summary",
  { skip: !process.env.DATABASE_URL, timeout: 60000 },
  async () => {
    const url = new URL(process.env.DATABASE_URL!);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.port, "56540");
    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) });
    try {
      const f = await campusOperationsFixture(db),
        service = new PrismaStaffLearningReviewService(db, () => f.now),
        parent = new PrismaParentLearningSummaryService(db, () => f.now),
        ctx = {
          tenantId: f.tenant,
          campusId: f.campus,
          actorId: f.teacher,
          capabilities: ["care:write"],
        },
        date = "2026-12-01";
      const session = await db.parentLearningSession.create({
        data: {
          tenantId: f.tenant,
          campusId: f.campus,
          guardianRelationshipId: f.relationship,
          studentId: f.student,
          guardianUserId: f.parent,
          consentId: f.consent,
          consentVersion: "LEARNING_DEMO_V2",
          policyVersion: "AI_LEARNING_POLICY_SYNTHETIC_V1",
          durationMinutes: 15,
          startedAt: new Date(f.now.getTime() - 600000),
          endsAt: new Date(f.now.getTime() + 300000),
          status: "CLOSED",
          endedAt: f.now,
          needsTeacherFollowUp: true,
        },
      });
      const before = (await service.list(ctx, date)).students[0]!;
      assert.equal(before.usedMinutes, 10);
      assert.equal(before.sessionCount, 1);
      assert.equal(before.attentionCount, 1);
      assert.equal(before.canPublish, true);
      assert.equal(before.contactRequestedAt, null);
      await parent.recordParentLearningContact(f.parentContext, f.student, {});
      const requested = (await service.list(ctx, date)).students[0]!;
      assert(requested.contactRequestedAt);
      assert.notEqual(requested.sourceFingerprint, before.sourceFingerprint);
      const input = {
        studentId: f.student,
        date,
        sourceFingerprint: requested.sourceFingerprint,
        confirmed: true,
      };
      await assert.rejects(service.publish(ctx, { ...input, confirmed: false }), {
        statusCode: 400,
      });
      await assert.rejects(
        service.publish(ctx, { ...input, sourceFingerprint: before.sourceFingerprint }),
        { statusCode: 409 },
      );
      for (const actorId of [f.parent, f.admin])
        await assert.rejects(service.list({ ...ctx, actorId }, date), { statusCode: 403 });
      await assert.rejects(service.list({ ...ctx, campusId: f.west }, date), { statusCode: 403 });
      const classless = randomUUID(),
        member = randomUUID();
      await db.user.create({ data: { id: classless, status: "ACTIVE" } });
      await db.membership.create({
        data: {
          tenantId: f.tenant,
          id: member,
          userId: classless,
          role: "STAFF",
          status: "ACTIVE",
        },
      });
      await db.membershipCampus.create({
        data: { tenantId: f.tenant, campusId: f.campus, membershipId: member },
      });
      assert.deepEqual((await service.list({ ...ctx, actorId: classless }, date)).students, []);
      await assert.rejects(service.publish({ ...ctx, actorId: classless }, input), {
        statusCode: 404,
      });
      const published = await service.publish(ctx, input);
      assert(published.students[0]!.publishedAt);
      assert.equal(published.students[0]!.canPublish, false);
      await assert.rejects(service.publish(ctx, input), { statusCode: 409 });
      const projection = await parent.parentLearning(f.parentContext);
      assert.equal(projection.parentSummary[0]?.usedMinutes, 10);
      assert.equal(projection.parentSummary[0]?.attentionCount, 1);
      assert.equal(
        await db.parentLearningSummarySnapshot.count({
          where: { tenantId: f.tenant, studentId: f.student },
        }),
        1,
      );
      assert.equal(
        (
          await db.parentLearningSession.findUniqueOrThrow({
            where: {
              tenantId_campusId_id: { tenantId: f.tenant, campusId: f.campus, id: session.id },
            },
          })
        ).status,
        "CLOSED",
      );
      await assert.rejects(service.publish(ctx, { ...input, action: "resolve-contact" }), {
        statusCode: 409,
      });
      const close = {
        ...input,
        sourceFingerprint: published.students[0]!.sourceFingerprint,
        action: "resolve-contact",
      };
      const closed = await service.publish(ctx, close);
      assert.equal(closed.students[0]!.contactRequestedAt, null);
      await assert.rejects(service.publish(ctx, close), { statusCode: 409 });
      await parent.recordParentLearningContact(f.parentContext, f.student, {});
      assert((await service.list(ctx, date)).students[0]!.contactRequestedAt);
      const other = { ...f.parentContext, actorId: f.otherParent };
      const binding = randomUUID();
      await db.bindingApplication.create({
        data: {
          tenantId: f.tenant,
          campusId: f.campus,
          id: binding,
          applicantUserId: f.otherParent,
          onboardingScopeRef: randomUUID(),
          studentCandidateRef: f.student,
          status: "APPROVED",
          reviewedByMembershipId: f.adminMember,
          reviewedAt: f.now,
        },
      });
      await db.guardianRelationship.create({
        data: {
          tenantId: f.tenant,
          campusId: f.campus,
          bindingApplicationId: binding,
          guardianUserId: f.otherParent,
          studentId: f.student,
          status: "ACTIVE",
          version: 1,
          approvedByMembershipId: f.adminMember,
          approvedAt: f.now,
        },
      });
      await parent.recordParentLearningContact(other, f.student, {});
      await parent.recordParentLearningContact(other, f.student, {});
      const withQueue = { ...ctx, showContactQueue: true };
      assert.equal("contactQueue" in (await service.list(ctx, date)).students[0]!, false);
      const both = (await service.list(withQueue, date)).students[0]!;
      assert.equal(both.contactQueue?.pending, 2);
      const finish = () =>
        service.publish(withQueue, { ...close, sourceFingerprint: both.sourceFingerprint });
      const concurrent = await Promise.allSettled([finish(), finish()]);
      assert.equal(concurrent.filter((r) => r.status === "fulfilled").length, 1);
      const stale = concurrent.find((r) => r.status === "rejected");
      assert(stale && stale.reason.statusCode === 409);
      const one = (await service.list(withQueue, date)).students[0]!;
      assert.equal(one.contactQueue?.pending, 1);
      assert.notEqual(one.contactQueue?.guardianOrder, both.contactQueue?.guardianOrder);
      assert(one.contactRequestedAt);
      assert.notEqual(both.sourceFingerprint, one.sourceFingerprint);
      assert.equal(
        (await parent.parentLearning(f.parentContext)).parentControls[0]?.contactStatus,
        "NOT_REQUESTED",
      );
      assert.equal(
        (await parent.parentLearning(other)).parentControls[0]?.contactStatus,
        "RECORDED_LOCAL",
      );
      const receipt = (await parent.parentLearning(f.parentContext, true)).parentControls[0]?.contactReceipts;
      assert.equal(receipt?.length, 2);
      assert.ok(receipt![0]!.resolvedAt >= receipt![1]!.resolvedAt);
      assert.deepEqual(Object.keys(receipt![0]!).sort(), ["requestedAt", "resolvedAt"]);
      assert.deepEqual((await parent.parentLearning(other, true)).parentControls[0]?.contactReceipts, []);
      assert.equal("contactReceipts" in (await parent.parentLearning(f.parentContext)).parentControls[0]!, false);
      const second = {
        ...session,
        id: randomUUID(),
        startedAt: new Date(f.now.getTime() - 120000),
      };
      await db.parentLearningSession.create({ data: second });
      const pending = (await service.list(ctx, date)).students[0]!;
      assert.equal(pending.canPublish, true);
      assert.equal(pending.publishedAt, null);
      assert.equal(
        (await parent.parentLearning(f.parentContext)).parentSummary[0]?.sessionCount,
        1,
      );
      await service.publish(ctx, { ...input, sourceFingerprint: pending.sourceFingerprint });
      assert.equal(
        (await parent.parentLearning(f.parentContext)).parentSummary[0]?.sessionCount,
        2,
      );
      assert.equal(
        await db.parentLearningSummarySnapshot.count({
          where: { tenantId: f.tenant, studentId: f.student },
        }),
        1,
      );
      const revisions = await db.$queryRaw<
        { n: number }[]
      >`SELECT count(*)::int n FROM learning_review_history WHERE tenant_id=${f.tenant}::uuid AND campus_id=${f.campus}::uuid`;
      assert.equal(revisions[0]?.n, 2);
      assert.equal((await parent.parentLearning(other)).parentSummary[0]?.sessionCount, 0);
      await db.guardianConsent.updateMany({
        where: { tenantId: f.tenant, campusId: f.campus, id: f.consent },
        data: { status: "REVOKED", withdrawnAt: f.now, version: { increment: 1 } },
      });
      const revoked = await parent.parentLearning(f.parentContext, true);
      assert.deepEqual(revoked.parentControls[0]?.contactReceipts, []);
      assert.equal(revoked.approvedStudents.length, 1);
      assert.equal(revoked.parentSummary[0]?.sessionCount, 0);
      assert.deepEqual(revoked.parentSummary[0]?.knowledgePoints, []);
      const hidden = (await service.list(ctx, date)).students[0]!;
      assert.equal(hidden.sessionCount, 0);
      assert.equal(hidden.canPublish, false);
    } finally {
      await db.$disconnect();
    }
  },
);
