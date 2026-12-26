import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { PrismaAttendanceService } from "../src/modules/attendance/prisma-attendance.service.js";
import { PrismaParentPickupService } from "../src/modules/pickup/prisma-parent-pickup.service.js";

const adminDatabaseUrl = process.env.DATABASE_URL;

function apiDirectory(): string {
  const candidates = [resolve(process.cwd(), "apps/api"), process.cwd()];
  const directory = candidates.find((candidate) =>
    existsSync(resolve(candidate, "prisma/schema.prisma")),
  );
  if (!directory)
    throw new Error("API Prisma folder could not be located for the disposable database test.");
  return directory;
}

function client(connectionString: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

test("active pickup authorization is valid throughout interior dates of its date range", async () => {
  const context = {
    tenantId: "00000000-0000-4000-8000-000000000001",
    campusId: "00000000-0000-4000-8000-000000000002",
    actorId: "00000000-0000-4000-8000-000000000003",
    capabilities: ["binding:read", "binding:apply"],
  } as const;
  const relationship = {
    id: "00000000-0000-4000-8000-000000000005",
    version: 1,
    guardian: { inviteAuthAccount: { displayName: "模拟监护人甲" } },
    student: {
      id: "00000000-0000-4000-8000-000000000004",
      displayRef: "模拟学生甲",
      classRef: "模拟三年级一班",
    },
  };
  const authorization = {
    id: "00000000-0000-4000-8000-000000000006",
    version: 2,
    status: "ACTIVE",
    startDate: new Date("2026-10-24T00:00:00.000Z"),
    endDate: new Date("2026-10-26T00:00:00.000Z"),
    startTime: "15:00",
    endTime: "18:00",
    guardianRelationshipId: relationship.id,
    studentId: relationship.student.id,
    authorizedPartyRef: "GUARDIAN_SELF",
    guardianRelationship: relationship,
    type: "REGULAR",
    student: { displayRef: "模拟学生甲", classRef: "模拟三年级一班" },
  };
  const prisma = {
    membershipCampus: { findMany: async () => [{ membershipId: "membership-synthetic" }] },
    guardianRelationship: { findMany: async () => [relationship] },
    pickupAuthorization: { findMany: async () => [authorization] },
    pickupRecord: { findMany: async () => [] },
  } as unknown as PrismaClient;
  const service = new PrismaParentPickupService(prisma, () => new Date("2026-10-25T04:00:00.000Z"));

  const projection = await service.list(context);

  assert.equal(projection.authorizations[0]?.currentlyValid, true);
  assert.equal(projection.bindings[0]?.recipientLabel, "模拟监护人甲");
  authorization.authorizedPartyRef = "PICKUP_ALPHA";
  assert.equal((await service.list(context)).authorizations[0]?.currentlyValid, false);
});

test("only single-day temporary delegation accepts minimally necessary identity details", async () => {
  const context = {
    tenantId: randomUUID(), campusId: randomUUID(), actorId: randomUUID(),
    capabilities: ["binding:read", "binding:apply"],
  };
  const service = new PrismaParentPickupService({} as PrismaClient, () => new Date("2026-10-25T01:00:00Z"));
  const bindingId = randomUUID();
  const delegate = {
    bindingId, recipient: "delegate", type: "TEMPORARY",
    startDate: "2026-10-25", endDate: "2026-10-25", startTime: "08:30", endTime: "09:10",
    delegateName: "模拟乙", delegateRelation: "亲属",
  };
  for (const changes of [
    { recipient: "guardian-self" }, { type: "REGULAR" }, { startTime: "09:10" },
    { startDate: "2026-10-24" }, { endDate: "2026-10-26" }, { endTime: "08:59" },
    { startDate: "2027-01-24", endDate: "2027-01-24" },
    { delegateName: undefined }, { delegateName: "   " }, { delegateName: "乙" },
    { delegateName: "模拟1" }, { delegateName: "甲".repeat(21) },
    { delegateRelation: null }, { delegateRelation: "亲属·" }, { delegateRelation: "乙".repeat(11) },
    { phone: "not-collected" }, { guardianUserId: randomUUID() },
  ]) {
    await assert.rejects(service.create(context, { ...delegate, ...changes }), { statusCode: 400 });
  }
  for (const body of [{}, { bindingId: "malformed" }, delegate, { bindingId, campusId: context.campusId }]) {
    await assert.rejects(service.issueSelfCredential(context, body), { statusCode: 400 });
  }
});

test(
  "parent pickup persists scoped drafts and versioned activation and revocation using approved relationships",
  { skip: adminDatabaseUrl === undefined },
  async () => {
    const baseUrl = new URL(adminDatabaseUrl!);
    assert.equal(baseUrl.hostname, "127.0.0.1");
    assert.equal(baseUrl.port, "55432");
    const databaseName = `student_care_a1330_${randomUUID().replaceAll("-", "")}`;
    const isolatedUrl = new URL(baseUrl);
    isolatedUrl.pathname = `/${databaseName}`;
    const admin = client(baseUrl.href);
    let databaseCreated = false;
    let prisma: PrismaClient | undefined;
    try {
      await admin.$connect();
      await admin.$executeRawUnsafe(`CREATE DATABASE "${databaseName}"`);
      databaseCreated = true;
      execFileSync(
        process.execPath,
        [
          "node_modules/prisma/build/index.js",
          "migrate",
          "deploy",
          "--config",
          "prisma7.config.ts",
        ],
        {
          cwd: apiDirectory(),
          env: { ...process.env, DATABASE_URL: isolatedUrl.href },
          stdio: "pipe",
        },
      );

      prisma = client(isolatedUrl.href);
      await prisma.$connect();
      const tenantId = randomUUID();
      const campusId = randomUUID();
      const otherCampusId = randomUUID();
      const guardianUserId = randomUUID();
      const otherGuardianUserId = randomUUID();
      const staffUserId = randomUUID();
      const guardianMembershipId = randomUUID();
      const otherGuardianMembershipId = randomUUID();
      const staffMembershipId = randomUUID();
      const studentId = randomUUID();
      const bindingApplicationId = randomUUID();
      const relationshipId = randomUUID();
      const now = new Date("2026-10-25T01:00:00.000Z");
      const context = {
        tenantId,
        campusId,
        actorId: guardianUserId,
        capabilities: ["binding:read", "binding:apply"],
      };
      const otherContext = { ...context, actorId: otherGuardianUserId };

      await prisma.tenant.create({
        data: { id: tenantId, name: "模拟托管机构", slug: `pickup-${tenantId}`, status: "ACTIVE" },
      });
      await prisma.campus.createMany({
        data: [campusId, otherCampusId].map((id, index) => ({
          tenantId,
          id,
          name: index === 0 ? "模拟东校区" : "模拟西校区",
          status: "ACTIVE",
        })),
      });
      await prisma.user.createMany({
        data: [guardianUserId, otherGuardianUserId, staffUserId].map((id) => ({
          id,
          status: "ACTIVE",
        })),
      });
      await prisma.membership.createMany({
        data: [guardianMembershipId, otherGuardianMembershipId, staffMembershipId].map(
          (id, index) => ({
            id,
            tenantId,
            userId: [guardianUserId, otherGuardianUserId, staffUserId][index]!,
            status: "ACTIVE" as const,
          }),
        ),
      });
      await prisma.membershipCampus.createMany({
        data: [guardianMembershipId, otherGuardianMembershipId, staffMembershipId].map(
          (membershipId) => ({ tenantId, campusId, membershipId }),
        ),
      });
      await prisma.student.create({
        data: {
          tenantId,
          campusId,
          id: studentId,
          classRef: "模拟三年级一班",
          status: "ACTIVE",
          displayRef: "模拟学生甲",
        },
      });
      await prisma.bindingApplication.create({
        data: {
          tenantId,
          campusId,
          id: bindingApplicationId,
          applicantUserId: guardianUserId,
          onboardingScopeRef: randomUUID(),
          studentCandidateRef: studentId,
          status: "APPROVED",
          reviewedByMembershipId: staffMembershipId,
          reviewedAt: now,
        },
      });
      await prisma.guardianRelationship.create({
        data: {
          tenantId,
          campusId,
          id: relationshipId,
          bindingApplicationId,
          guardianUserId,
          studentId,
          status: "ACTIVE",
          version: 1,
          approvedByMembershipId: staffMembershipId,
          approvedAt: now,
        },
      });

      const service = new PrismaParentPickupService(prisma, () => new Date(now));
      const initial = await service.list(context);
      assert.deepEqual(
        initial.bindings.map((binding) => binding.id),
        [relationshipId],
      );
      assert.deepEqual(initial.authorizations, []);
      assert.deepEqual(initial.records, []);
      assert.deepEqual(await service.list(otherContext), {
        bindings: [],
        authorizations: [],
        records: [],
      });

      const input = {
        bindingId: relationshipId,
        recipient: "guardian-self",
        type: "TEMPORARY",
        startDate: "2026-10-25",
        endDate: "2026-10-25",
        startTime: "09:00",
        endTime: "17:00",
      };
      await assert.rejects(service.create(context, { ...input, recipient: "pickup-alpha" }), { statusCode: 400 });
      await assert.rejects(service.create(context, input), { statusCode: 409 });
      const self = { bindingId: relationshipId };
      await assert.rejects(service.issueSelfCredential(context, self), { statusCode: 409 });
      await prisma.inviteAuthAccount.create({
        data: {
          userId: guardianUserId,
          username: "synthetic-guardian",
          normalizedUsername: "synthetic-guardian",
          displayName: "模拟监护人甲",
          passwordHash: "synthetic-disabled",
        },
      });
      const current = await service.list(context);
      assert.equal(current.bindings[0]?.recipientLabel, "模拟监护人甲");
      const draft = await service.create(context, input);
      assert.equal(draft.recipient, "guardian-self");
      assert.equal(draft.recipientLabel, "模拟监护人甲");
      assert.equal(draft.status, "DRAFT");
      assert.equal(draft.version, 1);
      assert.equal(draft.studentLabel, "模拟学生甲");
      await assert.rejects(service.create(context, { ...input, actorId: otherGuardianUserId }), {
        statusCode: 400,
      });
      await assert.rejects(
        service.create(context, { ...input, endDate: "2027-01-25", type: "REGULAR" }),
        { statusCode: 400 },
      );
      await assert.rejects(service.create(context, { ...input, endDate: "2026-10-26" }), {
        statusCode: 400,
      });
      await assert.rejects(service.activate(otherContext, draft.id, { version: 1 }), {
        statusCode: 404,
      });

      const active = await service.activate(context, draft.id, { version: 1 });
      assert.equal(active.status, "ACTIVE");
      assert.equal(active.version, 2);
      assert.equal(active.currentlyValid, true);
      await assert.rejects(service.activate(context, draft.id, { version: 1 }), {
        statusCode: 409,
      });

      await prisma.$disconnect();
      prisma = client(isolatedUrl.href);
      await prisma.$connect();
      const restarted = new PrismaParentPickupService(prisma, () => new Date(now));
      const persisted = await restarted.list(context);
      assert.equal(persisted.authorizations[0]?.id, draft.id);
      assert.equal(persisted.authorizations[0]?.status, "ACTIVE");

      await prisma.membershipClass.create({ data: { tenantId, campusId, membershipId: staffMembershipId, classRef: "模拟三年级一班" } });
      const attendanceRecordId = randomUUID();
      await prisma.attendanceRecord.create({
        data: {
          tenantId,
          campusId,
          id: attendanceRecordId,
          studentId,
          classRef: "模拟三年级一班",
          serviceDate: new Date("2026-10-25T00:00:00.000Z"),
          status: "ARRIVED",
          arrivalTime: "09:00",
          recordedByMembershipId: staffMembershipId,
          updatedByMembershipId: staffMembershipId,
        },
      });
      const correctionId = randomUUID();
      await prisma.attendanceCorrection.create({
        data: {
          tenantId,
          campusId,
          id: correctionId,
          attendanceRecordId,
          studentId,
          serviceDate: new Date("2026-10-25T00:00:00.000Z"),
          requestedByMembershipId: staffMembershipId,
          reason: "EVENT_ENTRY_ERROR",
          status: "PENDING",
          originalStatus: "ARRIVED",
          originalArrivalTime: "09:00",
          proposedStatus: "ARRIVED",
          proposedArrivalTime: "08:55",
          requestVersion: 1,
        },
      });
      type CredentialOperations = {
        issueCredential(
          actor: typeof context,
          authorizationId: string,
          value: unknown,
        ): Promise<{ authorizationId: string; authorizationVersion: number; credential: string; expiresAt: string }>;
        previewCredential(
          actor: { tenantId: string; campusId: string; actorId: string; capabilities: string[] },
          value: unknown,
        ): Promise<Record<string, unknown>>;
        confirmCredential(
          actor: { tenantId: string; campusId: string; actorId: string; capabilities: string[] },
          value: unknown,
        ): Promise<{ id: string; status: string }>;
      };
      const credentials = restarted as unknown as CredentialOperations;
      const staffContext = {
        tenantId,
        campusId,
        actorId: staffUserId,
        capabilities: ["attendance:write"],
      };
      await assert.rejects(credentials.issueCredential(context, draft.id, { version: 1 }), {
        statusCode: 409,
      });
      const first = await credentials.issueCredential(context, draft.id, { version: 2 });
      assert.equal(first.authorizationId, draft.id);
      assert.equal(first.authorizationVersion, 2);
      assert.equal(first.credential.length, 43);
      assert.equal(first.expiresAt, "2026-10-25T01:05:00.000Z");
      await assert.rejects(credentials.previewCredential(staffContext, { credential: "invalid" }), {
        statusCode: 400,
      });
      const credentialStore = (
        prisma as unknown as {
          pickupCredential: {
            findMany(args: unknown): Promise<
              {
                credentialHash: string;
                invalidatedAt: Date | null;
                consumedAt: Date | null;
              }[]
            >;
          };
        }
      ).pickupCredential;
      let storedCredentials = await credentialStore.findMany({
        where: { tenantId, campusId, authorizationId: draft.id },
      });
      assert.equal(
        storedCredentials.some((row) => row.credentialHash === first.credential),
        false,
      );
      assert.equal(
        storedCredentials.find((row) => row.invalidatedAt === null)?.credentialHash,
        createHash("sha256").update(first.credential).digest("hex"),
      );

      now.setTime(now.getTime() + 6 * 60 * 1000);
      await assert.rejects(
        credentials.previewCredential(staffContext, { credential: first.credential }),
        { statusCode: 409 },
      );
      const second = await credentials.issueCredential(context, draft.id, { version: 2 });
      const checks = { student: true, recipient: true, authorization: true };
      const previewSecond = () => credentials.previewCredential(staffContext, { credential: second.credential });
      const confirmSecond = () => credentials.confirmCredential(staffContext, { credential: second.credential, checks });
      await assert.rejects(
        credentials.previewCredential(staffContext, { credential: second.credential }),
        { statusCode: 409, code: "PICKUP_ATTENDANCE_PENDING" },
      );
      await assert.rejects(confirmSecond(), { statusCode: 409 });
      await prisma.attendanceCorrection.updateMany({
        where: { tenantId, campusId, id: correctionId, status: "PENDING" },
        data: {
          status: "RETURNED",
          reviewedByMembershipId: staffMembershipId,
          reviewedAt: now,
          updatedAt: now,
        },
      });
      storedCredentials = await credentialStore.findMany({
        where: { tenantId, campusId, authorizationId: draft.id },
      });
      const firstStored = storedCredentials.find(
        (row) => row.credentialHash === createHash("sha256").update(first.credential).digest("hex"),
      );
      assert.ok(firstStored?.invalidatedAt);
      const recordScope = { tenantId, campusId, id: attendanceRecordId };
      // A legacy overlap must not lose an actual handover. It remains visible to staff for review.
      await prisma.leaveRequest.create({
        data: {
          tenantId, campusId, studentId, guardianRelationshipId: relationshipId, requesterUserId: guardianUserId,
          startDate: new Date("2026-10-25"), endDate: new Date("2026-10-25"),
          startTime: "09:05", endTime: "10:30",
          reasonCategory: "FAMILY_ARRANGEMENT", status: "CONFIRMED", acknowledged: true,
          updatedByMembershipId: staffMembershipId,
        },
      });
      // It is 09:06 in Shanghai. A later arrival cannot be handed over yet.
      await prisma.attendanceRecord.updateMany({ where: recordScope, data: { arrivalTime: "09:07" } });
      await assert.rejects(previewSecond(), { statusCode: 409 });
      await assert.rejects(confirmSecond(), { statusCode: 409 });
      assert.equal(await prisma.pickupCredential.count({
        where: { tenantId, campusId, authorizationId: draft.id, consumedAt: { not: null } },
      }), 0);
      assert.equal(await prisma.attendanceRecordRevision.count({
        where: { tenantId, campusId, attendanceRecordId },
      }), 0);
      assert.equal(await prisma.pickupRecord.count({ where: { tenantId, campusId, studentId } }), 0);
      assert.equal((await prisma.attendanceRecord.findFirstOrThrow({ where: recordScope })).status, "ARRIVED");
      await prisma.attendanceRecord.updateMany({ where: recordScope, data: { arrivalTime: "09:06" } });
      assert.equal((await previewSecond()).studentLabel, "模拟学生甲");
      await prisma.attendanceRecord.updateMany({ where: recordScope, data: { arrivalTime: "09:00" } });
      await assert.rejects(
        credentials.previewCredential(
          { ...staffContext, campusId: otherCampusId },
          { credential: second.credential },
        ),
        { statusCode: 403 },
      );
      const preview = await credentials.previewCredential(staffContext, {
        credential: second.credential,
      });
      assert.deepEqual(Object.keys(preview).sort(), [
        "classLabel",
        "expiresAt",
        "recipientLabel",
        "studentLabel",
      ]);
      assert.deepEqual(preview, {
        studentLabel: "模拟学生甲",
        classLabel: "模拟三年级一班",
        recipientLabel: "模拟监护人甲",
        expiresAt: second.expiresAt,
      });

      await assert.rejects(
        credentials.confirmCredential(staffContext, {
          credential: second.credential,
          checks: { ...checks, recipient: false },
        }),
        { statusCode: 400 },
      );
      // A tenant may suspend a membership without suspending the global user.
      const issuer = { id: guardianMembershipId, tenantId };
      await prisma.membership.updateMany({ where: issuer, data: { status: "SUSPENDED" } });
      await assert.rejects(
        credentials.previewCredential(staffContext, { credential: second.credential }),
        { statusCode: 409 },
      );
      await assert.rejects(
        credentials.confirmCredential(staffContext, { credential: second.credential, checks }),
        { statusCode: 409 },
      );
      assert.equal(await prisma.pickupRecord.count({ where: { tenantId, campusId, studentId } }), 0);
      await prisma.membership.updateMany({ where: issuer, data: { status: "ACTIVE" } });
      await prisma.guardianRelationship.updateMany({
        where: { tenantId, campusId, id: relationshipId },
        data: { status: "RELEASED", releasedAt: now },
      });
      await assert.rejects(previewSecond(), { statusCode: 409 });
      await assert.rejects(confirmSecond(), { statusCode: 409 });
      await assert.rejects(restarted.issueSelfCredential(context, self), { statusCode: 404 });
      await prisma.guardianRelationship.updateMany({
        where: { tenantId, campusId, id: relationshipId },
        data: { status: "ACTIVE", releasedAt: null },
      });
      await prisma.attendanceRecord.updateMany({ where: recordScope, data: { arrivalTime: "09:06" } });
      const concurrent = await Promise.allSettled([
        credentials.confirmCredential(staffContext, { credential: second.credential, checks }),
        credentials.confirmCredential(staffContext, { credential: second.credential, checks }),
      ]);
      assert.equal(concurrent.filter((result) => result.status === "fulfilled").length, 1);
      const completed = concurrent.find((result) => result.status === "fulfilled");
      assert.equal(
        completed?.status === "fulfilled" ? completed.value.status : undefined,
        "COMPLETED",
      );
      await assert.rejects(
        credentials.confirmCredential(staffContext, { credential: second.credential, checks }),
        { statusCode: 409 },
      );
      const departed = await prisma.attendanceRecord.findUniqueOrThrow({
        where: { tenantId_campusId_id: { tenantId, campusId, id: attendanceRecordId } },
      });
      assert.equal(departed.status, "DEPARTED");
      assert.equal(departed.arrivalTime, "09:06");
      assert.equal(departed.departureTime, "09:06");
      assert.equal(departed.version, 2);
      const attendance = new PrismaAttendanceService(prisma, () => new Date(now));
      const staff = {
        scopes: [{ scope: { tenantId, campusId, actorId: staffUserId }, capabilities: ["attendance:write"] }],
      } as const;
      assert.equal(departed.leaveOverlap, true);
      const flagged = await attendance.getStaff(staff, departed.id);
      assert.ok(flagged.ok && flagged.data.leave_overlap);
      const reopen = await attendance.requestCorrection(staff, departed.id, {
        reason: "EVENT_ENTRY_ERROR", version: departed.version,
        proposed: { status: "NOT_ARRIVED", arrival_time: null, departure_time: null },
      });
      assert.ok(!reopen.ok && reopen.error.code === "CONFLICT_STATE");
      assert.equal((await prisma.attendanceRecord.findFirstOrThrow({ where: recordScope })).version, 2);
      assert.equal(
        await prisma.attendanceRecordRevision.count({
          where: { tenantId, campusId, attendanceRecordId, version: 2, action: "DEPARTED", leaveOverlap: true },
        }),
        1,
      );
      assert.equal(
        await prisma.pickupRecord.count({
          where: { tenantId, campusId, authorizationId: draft.id, studentId },
        }),
        1,
      );
      storedCredentials = await credentialStore.findMany({
        where: { tenantId, campusId, authorizationId: draft.id },
      });
      assert.equal(storedCredentials.filter((row) => row.consumedAt !== null).length, 1);

      const revoked = await restarted.revoke(context, draft.id, { version: 2 });
      assert.equal(revoked.status, "REVOKED");
      assert.equal(revoked.version, 3);
      await assert.rejects(restarted.revoke(context, draft.id, { version: 2 }), {
        statusCode: 409,
      });
      assert.equal((await restarted.list(otherContext)).authorizations.length, 0);

      // A five-minute credential may outlive the service day, but yesterday's attendance must not.
      now.setTime(Date.parse("2026-10-26T15:58:00.000Z"));
      const overnight = await restarted.create(context, {
        ...input, type: "REGULAR", startDate: "2026-10-26", endDate: "2026-10-27",
        startTime: "00:00", endTime: "23:59",
      });
      await restarted.activate(context, overnight.id, { version: 1 });
      await prisma.attendanceRecord.create({ data: {
        tenantId, campusId, studentId, classRef: "模拟三年级一班", serviceDate: new Date("2026-10-26"),
        status: "ARRIVED", arrivalTime: "23:50", recordedByMembershipId: staffMembershipId,
        updatedByMembershipId: staffMembershipId,
      } });
      const issued = await credentials.issueCredential(context, overnight.id, { version: 2 });
      const token = { credential: issued.credential };
      assert.equal((await credentials.previewCredential(staffContext, token)).studentLabel, "模拟学生甲");
      now.setTime(Date.parse("2026-10-26T16:01:00.000Z"));
      assert.ok(now < new Date(issued.expiresAt));
      await assert.rejects(credentials.previewCredential(staffContext, token), { statusCode: 409 });
      await assert.rejects(credentials.confirmCredential(staffContext, { ...token, checks }), { statusCode: 409 });
      assert.equal(await prisma.pickupCredential.count({
        where: { tenantId, campusId, authorizationId: overnight.id, consumedAt: null },
      }), 1);

      // On the new service day, self pickup rotates all older self codes for this binding.
      await prisma.attendanceRecord.create({ data: {
        tenantId, campusId, studentId, classRef: "模拟三年级一班", serviceDate: new Date("2026-10-27"),
        status: "ARRIVED", arrivalTime: "00:00", recordedByMembershipId: staffMembershipId,
        updatedByMembershipId: staffMembershipId,
      } });
      await assert.rejects(restarted.issueSelfCredential(otherContext, self), { statusCode: 404 });
      await assert.rejects(restarted.issueSelfCredential({ ...context, campusId: otherCampusId }, self), { statusCode: 403 });
      await assert.rejects(restarted.issueSelfCredential({ ...context, tenantId: randomUUID() }, self), { statusCode: 403 });
      const direct = await restarted.issueSelfCredential(context, self);
      assert.equal(direct.expiresAt, "2026-10-26T16:06:00.000Z");
      assert.equal(direct.credential.length, 43);
      assert.equal((await restarted.previewCredential(staffContext, { credential: direct.credential })).recipientLabel,
        "模拟监护人甲");
      await assert.rejects(restarted.previewCredential(staffContext, token), { statusCode: 409 });
      const refreshed = await restarted.issueSelfCredential(context, self);
      assert.equal(refreshed.authorizationId, direct.authorizationId);
      assert.notEqual(refreshed.credential, direct.credential);
      await assert.rejects(restarted.previewCredential(staffContext, { credential: direct.credential }), { statusCode: 409 });

      const delegateInput = {
        ...input, recipient: "delegate", delegateName: " 模拟乙 ", delegateRelation: "亲属",
        startDate: "2026-10-27", endDate: "2026-10-27", startTime: "00:01", endTime: "00:02",
      };
      await assert.rejects(restarted.create(otherContext, delegateInput), { statusCode: 404 });
      const delegate = await restarted.create(context, delegateInput);
      assert.equal(delegate.status, "DRAFT");
      assert.equal(delegate.recipient, "delegate");
      assert.equal(delegate.recipientLabel, "临时代接 · 模拟乙（亲属）");
      assert.equal("delegateName" in delegate || "delegateRelation" in delegate, false);
      await assert.rejects(restarted.issueCredential(context, delegate.id, { version: 1 }), { statusCode: 409 });
      await assert.rejects(restarted.activate(otherContext, delegate.id, { version: 1 }), { statusCode: 404 });
      await restarted.activate(context, delegate.id, { version: 1 });
      const delegated = await restarted.issueCredential(context, delegate.id, { version: 2 });
      assert.equal(delegated.expiresAt, "2026-10-26T16:03:00.000Z");
      const byDelegate = { credential: delegated.credential };
      const byParent = { credential: refreshed.credential };
      assert.equal((await restarted.previewCredential(staffContext, byParent)).recipientLabel, "模拟监护人甲");
      assert.equal((await restarted.previewCredential(staffContext, byDelegate)).recipientLabel, delegate.recipientLabel);
      await assert.rejects(restarted.previewCredential({ ...staffContext, campusId: otherCampusId }, byDelegate),
        { statusCode: 403 });
      await restarted.revoke(context, delegate.id, { version: 2 });
      await assert.rejects(restarted.previewCredential(staffContext, byDelegate), { statusCode: 409 });

      const replacement = await restarted.create(context, delegateInput);
      await restarted.activate(context, replacement.id, { version: 1 });
      const { credential } = await restarted.issueCredential(context, replacement.id, { version: 2 });
      const latestSelf = await restarted.issueSelfCredential(context, self);
      assert.equal(latestSelf.authorizationId, direct.authorizationId);
      await assert.rejects(restarted.confirmCredential(staffContext, {
        credential, checks: { ...checks, recipient: false },
      }), { statusCode: 400 });
      const pending = await restarted.create(context, delegateInput);
      const automatic = { ...checks, authorization: "server" };
      await assert.rejects(restarted.confirmCredential(staffContext, {
        credential, checks: { ...automatic, student: false },
      }), { statusCode: 400 });
      const result = await restarted.confirmCredential(staffContext, { credential, checks: automatic });
      const history = await new PrismaParentPickupService(prisma).staffRecords(staffContext);
      assert.equal(history.length, 2);
      assert.equal(history[0]?.kind, "delegate");
      assert.equal(history[0]?.studentLabel, "模拟学生甲");
      assert.equal(history[0]?.occurredAt, now.toISOString());
      assert.deepEqual(Object.keys(history[0]!).sort(), ["classLabel", "kind", "occurredAt", "studentLabel"]);
      assert.deepEqual(await restarted.staffRecords({ ...staffContext, actorId: otherGuardianUserId }), []);
      await assert.rejects(restarted.staffRecords({ ...staffContext, campusId: otherCampusId }), { statusCode: 403 });
      await assert.rejects(restarted.staffRecords({ ...staffContext, capabilities: [] }), { statusCode: 403 });
      assert.equal(result.status, "COMPLETED");
      await assert.rejects(restarted.confirmCredential(staffContext, { credential, checks }), { statusCode: 409 });
      await assert.rejects(restarted.confirmCredential(staffContext, { credential: latestSelf.credential, checks }),
        { statusCode: 409 });
      const modern = await restarted.list(context, true);
      assert.equal(modern.records[0]?.recipient, delegate.recipientLabel);
      assert.equal(modern.authorizations.some((row) => row.id === replacement.id), true);
      const previous = await restarted.list(context, false);
      assert.equal(previous.records.length, 1);
      assert.equal(previous.authorizations.some((row) => row.recipient === "delegate"), false);
      assert.equal((await restarted.list(otherContext, true)).records.length, 0);
      now.setTime(Date.parse("2026-10-26T16:03:00Z"));
      await assert.rejects(restarted.activate(context, pending.id, { version: 1 }), { statusCode: 409 });
      await assert.rejects(restarted.issueCredential(context, replacement.id, { version: 2 }), { statusCode: 409 });

      // Both role services use the same attendance record and the first, unrotated self credential.
      now.setTime(Date.parse("2026-10-28T01:20:00Z"));
      const registered = await attendance.create(staff, { student_id: studentId, service_date: "2026-10-28" });
      assert.ok(registered.ok);
      const arrival = await attendance.transition(staff, registered.data.id, {
        time: "09:20", version: registered.data.version,
      }, "arrive");
      assert.ok(arrival.ok && arrival.data.status === "ARRIVED");
      const firstSelf = await restarted.issueSelfCredential(context, self);
      const lookup = { credential: firstSelf.credential };
      const firstView = await restarted.previewCredential(staffContext, lookup);
      assert.equal(firstView.recipientLabel,"模拟监护人甲");
      assert.deepEqual(await restarted.previewCredential(staffContext, lookup),firstView);
      await assert.rejects(restarted.confirmCredential(staffContext, { ...lookup,
        checks: {...automatic, recipient:false} }),{statusCode:400});
      const verified = await restarted.confirmCredential(staffContext, { ...lookup, checks: automatic });
      assert.equal(verified.status,"COMPLETED");
      await assert.rejects(restarted.confirmCredential(staffContext, { ...lookup, checks: automatic }),
        { statusCode:409, code:"PICKUP_CREDENTIAL_USED" });
      assert.equal((await prisma.attendanceRecord.findFirstOrThrow({where:{tenantId,campusId,id:registered.data.id}})).status,"DEPARTED");
    } finally {
      await prisma?.$disconnect();
      if (databaseCreated)
        await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
      await admin.$disconnect();
    }
  },
);
