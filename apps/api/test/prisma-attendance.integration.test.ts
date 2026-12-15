import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import test from "node:test";
import type { TrustedAuthResult } from "@student-care/auth";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { PrismaLeaveService } from "../src/modules/leave/prisma-leave.service.js";
import { createApiApp } from "../src/nest/api-app.js";
import type { ApiHttpRequest } from "../src/nest/api-tokens.js";
import { listenOnFetchSafePort } from "./support/fetch-safe-port.js";

const databaseUrl = process.env.DATABASE_URL;

function createClient(): PrismaClient {
  if (databaseUrl === undefined) throw new Error("DATABASE_URL is required for this test.");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
}

function trustedAuth(
  actorId: string,
  campusId: string,
  capabilities: readonly string[],
  tenantId: string,
): TrustedAuthResult {
  return {
    trusted: true,
    session: {
      trusted: true,
      status: "ACTIVE",
      actor_id: actorId,
      expires_at: "2099-01-01T00:00:00.000Z",
    },
    identity: { actor_id: actorId, display_name: "合成演示账号" },
    memberships: [
      {
        tenant_id: tenantId,
        campus_ids: [campusId],
        status: "ACTIVE",
        capabilities: capabilities as TrustedAuthResult["memberships"][number]["capabilities"],
      },
    ],
  };
}

async function startApi(
  prisma: PrismaClient,
  sessions: Readonly<Record<string, TrustedAuthResult>>,
  now: () => Date,
): Promise<{ readonly baseUrl: string; close(): Promise<void> }> {
  const attendanceServiceModule = "../src/modules/attendance/prisma-attendance.service.js";
  const { PrismaAttendanceService } = await import(attendanceServiceModule);
  const app = await createApiApp({
    attendanceOperations: new PrismaAttendanceService(prisma, now),
    getTrustedAuthResult: (request: ApiHttpRequest) => {
      const authorization = request.headers.authorization;
      if (typeof authorization !== "string") return undefined;
      const token = /^Bearer ([a-z-]+)$/.exec(authorization)?.[1];
      return token === undefined ? undefined : sessions[token];
    },
  } as Parameters<typeof createApiApp>[0]);
  await listenOnFetchSafePort((port) => app.listen(port, "127.0.0.1"));
  const address = app.getHttpServer().address() as AddressInfo | null;
  if (address === null) throw new Error("Local synthetic API did not bind to loopback.");
  return { baseUrl: `http://127.0.0.1:${address.port}`, close: () => app.close() };
}

async function requestJson(
  baseUrl: string,
  path: string,
  token: string,
  method: "GET" | "POST" = "GET",
  body?: unknown,
): Promise<{ readonly status: number; readonly body: Record<string, unknown> }> {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return {
    status: response.status,
    body: (await response.json()) as Record<string, unknown>,
  };
}

test(
  "attendance persistence supports scoped staff lifecycle, independent correction review, and parent summary",
  { skip: databaseUrl === undefined },
  async () => {
    const parsedUrl = new URL(databaseUrl!);
    assert.equal(parsedUrl.hostname, "127.0.0.1");
    assert.equal(parsedUrl.port, "55434");

    let prisma = createClient();
    const tenantId = randomUUID();
    const otherTenantId = randomUUID();
    const campusId = randomUUID();
    const otherCampusId = randomUUID();
    const otherTenantCampusId = randomUUID();
    const writerId = randomUUID();
    const reviewerId = randomUUID();
    const otherCampusReviewerId = randomUUID();
    const otherTenantStaffId = randomUUID();
    const guardianId = randomUUID();
    const otherGuardianId = randomUUID();
    const writerMembershipId = randomUUID();
    const reviewerMembershipId = randomUUID();
    const otherCampusReviewerMembershipId = randomUUID();
    const otherTenantMembershipId = randomUUID();
    const guardianMembershipId = randomUUID();
    const otherGuardianMembershipId = randomUUID();
    const studentId = randomUUID();
    const otherClassStudentId = randomUUID();
    const otherCampusStudentId = randomUUID();
    const otherTenantStudentId = randomUUID();
    const bindingApplicationId = randomUUID();
    const relationshipId = randomUUID();
    const serviceDate = "2026-10-17";
    let clock = new Date("2026-10-17T08:12:00+08:00");
    const today = "2026-10-19";
    const confirmedLeaveDate = "2026-10-18";
    let connected = false;
    let api: Awaited<ReturnType<typeof startApi>> | undefined;
    const sessions: Readonly<Record<string, TrustedAuthResult>> = {
      writer: trustedAuth(writerId, campusId, ["attendance:write", "attendance:review"], tenantId),
      reviewer: trustedAuth(
        reviewerId,
        campusId,
        ["attendance:write", "attendance:review"],
        tenantId,
      ),
      othercampus: trustedAuth(
        otherCampusReviewerId,
        otherCampusId,
        ["attendance:write"],
        tenantId,
      ),
      othertenant: trustedAuth(
        otherTenantStaffId,
        otherTenantCampusId,
        ["attendance:write"],
        otherTenantId,
      ),
      guardian: trustedAuth(guardianId, campusId, ["attendance:read"], tenantId),
      unrelated: trustedAuth(otherGuardianId, campusId, ["attendance:read"], tenantId),
    };

    try {
      await prisma.$connect();
      connected = true;
      await prisma.tenant.create({
        data: { id: tenantId, name: "合成机构", slug: `synthetic-${tenantId}`, status: "ACTIVE" },
      });
      await prisma.tenant.create({
        data: {
          id: otherTenantId,
          name: "合成机构-隔离样本",
          slug: `synthetic-${otherTenantId}`,
          status: "ACTIVE",
        },
      });
      await prisma.campus.createMany({
        data: [
          { id: campusId, tenantId, name: "合成校区", status: "ACTIVE" },
          { id: otherCampusId, tenantId, name: "合成校区-隔离样本", status: "ACTIVE" },
          {
            id: otherTenantCampusId,
            tenantId: otherTenantId,
            name: "合成机构-隔离校区",
            status: "ACTIVE",
          },
        ],
      });
      await prisma.user.createMany({
        data: [
          writerId,
          reviewerId,
          otherCampusReviewerId,
          otherTenantStaffId,
          guardianId,
          otherGuardianId,
        ].map((id) => ({ id, status: "ACTIVE" })),
      });
      await prisma.membership.createMany({
        data: [
          { id: writerMembershipId, tenantId, userId: writerId, status: "ACTIVE" },
          { id: reviewerMembershipId, tenantId, userId: reviewerId, status: "ACTIVE" },
          {
            id: otherCampusReviewerMembershipId,
            tenantId,
            userId: otherCampusReviewerId,
            status: "ACTIVE",
          },
          {
            id: otherTenantMembershipId,
            tenantId: otherTenantId,
            userId: otherTenantStaffId,
            status: "ACTIVE",
          },
          { id: guardianMembershipId, tenantId, userId: guardianId, status: "ACTIVE" },
          { id: otherGuardianMembershipId, tenantId, userId: otherGuardianId, status: "ACTIVE" },
        ],
      });
      await prisma.membershipCampus.createMany({
        data: [
          { tenantId, campusId, membershipId: writerMembershipId },
          { tenantId, campusId, membershipId: reviewerMembershipId },
          { tenantId, campusId: otherCampusId, membershipId: otherCampusReviewerMembershipId },
          {
            tenantId: otherTenantId,
            campusId: otherTenantCampusId,
            membershipId: otherTenantMembershipId,
          },
          { tenantId, campusId, membershipId: guardianMembershipId },
          { tenantId, campusId, membershipId: otherGuardianMembershipId },
        ],
      });
      await prisma.membershipClass.createMany({
        data: [
          { tenantId, campusId, membershipId: writerMembershipId, classRef: "合成一班" },
          { tenantId, campusId, membershipId: reviewerMembershipId, classRef: "合成一班" },
          {
            tenantId,
            campusId: otherCampusId,
            membershipId: otherCampusReviewerMembershipId,
            classRef: "其他校区合成班",
          },
          {
            tenantId: otherTenantId,
            campusId: otherTenantCampusId,
            membershipId: otherTenantMembershipId,
            classRef: "其他机构合成班",
          },
        ],
      });
      await prisma.student.createMany({
        data: [
          {
            id: studentId,
            tenantId,
            campusId,
            classRef: "合成一班",
            status: "ACTIVE",
            displayRef: "模拟学生-01",
          },
          {
            id: otherClassStudentId,
            tenantId,
            campusId,
            classRef: "合成二班",
            status: "ACTIVE",
            displayRef: "模拟学生-02",
          },
          {
            id: otherCampusStudentId,
            tenantId,
            campusId: otherCampusId,
            classRef: "其他校区合成班",
            status: "ACTIVE",
            displayRef: "模拟学生-校区隔离",
          },
          {
            id: otherTenantStudentId,
            tenantId: otherTenantId,
            campusId: otherTenantCampusId,
            classRef: "其他机构合成班",
            status: "ACTIVE",
            displayRef: "模拟学生-机构隔离",
          },
        ],
      });
      await prisma.bindingApplication.create({
        data: {
          id: bindingApplicationId,
          tenantId,
          campusId,
          applicantUserId: guardianId,
          onboardingScopeRef: randomUUID(),
          studentCandidateRef: studentId,
          status: "APPROVED",
          reviewedByMembershipId: reviewerMembershipId,
          reviewedAt: new Date("2026-10-17T08:00:00.000Z"),
        },
      });
      await prisma.guardianRelationship.create({
        data: {
          id: relationshipId,
          tenantId,
          campusId,
          bindingApplicationId,
          guardianUserId: guardianId,
          studentId,
          status: "ACTIVE",
          approvedByMembershipId: reviewerMembershipId,
          approvedAt: new Date("2026-10-01T00:00:00.000Z"),
        },
      });
      await prisma.leaveRequest.create({
        data: {
          tenantId,
          campusId,
          studentId,
          guardianRelationshipId: relationshipId,
          requesterUserId: guardianId,
          startDate: new Date(`${confirmedLeaveDate}T00:00:00.000Z`),
          endDate: new Date(`${confirmedLeaveDate}T00:00:00.000Z`),
          reasonCategory: "FAMILY_ARRANGEMENT",
          status: "CONFIRMED",
          acknowledged: true,
          updatedByMembershipId: reviewerMembershipId,
        },
      });

      api = await startApi(prisma, sessions, () => clock);
      const studentList = await requestJson(api.baseUrl, "/staff/attendance-students", "writer");
      assert.equal(studentList.status, 200);
      assert.deepEqual(studentList.body.data, [
        { id: studentId, student_display_ref: "模拟学生-01", class_ref: "合成一班" },
      ]);
      const invalidDate = await requestJson(
        api.baseUrl,
        "/staff/attendance-records",
        "writer",
        "POST",
        { student_id: studentId, service_date: "2026-02-30" },
      );
      assert.equal(invalidDate.status, 400);

      const otherCampusCreated = await requestJson(
        api.baseUrl,
        "/staff/attendance-records",
        "othercampus",
        "POST",
        { student_id: otherCampusStudentId, service_date: serviceDate },
      );
      assert.equal(otherCampusCreated.status, 201);
      const otherTenantCreated = await requestJson(
        api.baseUrl,
        "/staff/attendance-records",
        "othertenant",
        "POST",
        { student_id: otherTenantStudentId, service_date: serviceDate },
      );
      assert.equal(otherTenantCreated.status, 201);

      const writerRecordsBeforeCreate = await requestJson(
        api.baseUrl,
        "/staff/attendance-records",
        "writer",
      );
      assert.deepEqual(writerRecordsBeforeCreate.body.data, []);
      for (const [token, expectedCount] of [
        ["othercampus", 1],
        ["othertenant", 1],
      ] as const) {
        const scopedRecords = await requestJson(api.baseUrl, "/staff/attendance-records", token);
        assert.equal((scopedRecords.body.data as readonly unknown[]).length, expectedCount);
      }

      for (const outOfScopeStudentId of [otherCampusStudentId, otherTenantStudentId]) {
        const outOfScopeCreate = await requestJson(
          api.baseUrl,
          "/staff/attendance-records",
          "writer",
          "POST",
          { student_id: outOfScopeStudentId, service_date: serviceDate },
        );
        assert.equal(outOfScopeCreate.status, 404);
      }

      const otherClassStudent = await requestJson(
        api.baseUrl,
        "/staff/attendance-records",
        "writer",
        "POST",
        { student_id: otherClassStudentId, service_date: serviceDate },
      );
      assert.equal(otherClassStudent.status, 404);

      const created = await requestJson(
        api.baseUrl,
        "/staff/attendance-records",
        "writer",
        "POST",
        { student_id: studentId, service_date: serviceDate },
      );
      assert.equal(created.status, 201);
      assert.equal((created.body.data as Record<string, unknown>).status, "NOT_ARRIVED");
      const record = created.body.data as Record<string, unknown>;
      const recordId = record.id as string;
      assert.equal(typeof recordId, "string");
      const dayRows = await requestJson(
        api.baseUrl,
        "/staff/attendance-records?service_date=" + serviceDate,
        "writer",
      );
      assert.equal(dayRows.status, 200);
      assert.deepEqual(
        (dayRows.body.data as { id: string }[]).map((row) => row.id),
        [recordId],
      );
      const emptyDay = await requestJson(
        api.baseUrl,
        "/staff/attendance-records?service_date=2099-01-01",
        "writer",
      );
      assert.equal(emptyDay.status, 200);
      assert.deepEqual(emptyDay.body.data, []);

      const invalidArrival = await requestJson(
        api.baseUrl,
        `/staff/attendance-records/${recordId}/arrive`,
        "writer",
        "POST",
        { version: 1, time: "25:00" },
      );
      assert.equal(invalidArrival.status, 400);
      clock = new Date("2026-10-18T09:00:00+08:00");
      const leaveDayRecord = await requestJson(
        api.baseUrl,
        "/staff/attendance-records",
        "writer",
        "POST",
        { student_id: studentId, service_date: confirmedLeaveDate },
      );
      const leaveDayId = (leaveDayRecord.body.data as { id: string }).id;
      assert.equal(leaveDayRecord.status, 201);
      const blockedArrival = await requestJson(
        api.baseUrl,
        `/staff/attendance-records/${leaveDayId}/arrive`,
        "writer",
        "POST",
        { version: 1, time: "08:40" },
      );
      assert.equal(blockedArrival.status, 409);
      const lateArrival = {
        version: 1, reason: "LATE_ENTRY",
        proposed: { status: "ARRIVED", arrival_time: "08:40", departure_time: null },
      };
      const blockedCorrection = await requestJson(
        api.baseUrl, `/staff/attendance-records/${leaveDayId}/correction`, "writer", "POST", lateArrival,
      );
      assert.equal(blockedCorrection.status, 409);
      assert.equal(await prisma.attendanceCorrection.count({
        where: { tenantId, campusId, attendanceRecordId: leaveDayId },
      }), 0);

      clock = new Date("2026-10-17T08:12:00+08:00");
      const duplicate = await requestJson(
        api.baseUrl,
        "/staff/attendance-records",
        "writer",
        "POST",
        { student_id: studentId, service_date: serviceDate },
      );
      assert.equal(duplicate.status, 409);

      const arrive = await requestJson(
        api.baseUrl,
        `/staff/attendance-records/${recordId}/arrive`,
        "writer",
        "POST",
        { version: 1, time: "08:10" },
      );
      assert.equal(arrive.status, 200);
      assert.equal((arrive.body.data as Record<string, unknown>).status, "ARRIVED");

      assert.equal((arrive.body.data as { arrival_time: string }).arrival_time, "08:12");
      const direct = (action: string, input: object) => requestJson(
        api!.baseUrl, "/staff/attendance-records/" + recordId + "/" + action, "writer", "POST", input,
      );
      clock = new Date("2026-10-17T08:11:00+08:00");
      assert.equal((await direct("depart", { version: 2, time: "17:05" })).status, 409);
      clock = new Date("2026-10-18T00:00:00+08:00");
      assert.equal((await direct("withdraw", { version: 2 })).status, 409);
      assert.equal((await direct("depart", { version: 2, time: "17:05" })).status, 409);
      clock = new Date("2026-10-17T17:07:00+08:00");
      const staleDepart = await requestJson(
        api.baseUrl,
        `/staff/attendance-records/${recordId}/depart`,
        "writer",
        "POST",
        { version: 1, time: "17:05" },
      );
      assert.equal(staleDepart.status, 409);

      const depart = await requestJson(
        api.baseUrl,
        `/staff/attendance-records/${recordId}/depart`,
        "writer",
        "POST",
        { version: 2, time: "17:05" },
      );
      assert.equal(depart.status, 200);
      assert.equal((depart.body.data as { departure_time: string }).departure_time, "17:07");
      assert.equal((depart.body.data as Record<string, unknown>).status, "DEPARTED");

      const correction = await requestJson(
        api.baseUrl,
        `/staff/attendance-records/${recordId}/correction`,
        "writer",
        "POST",
        {
          version: 3,
          reason: "TIME_ENTRY_ERROR",
          proposed: { status: "DEPARTED", arrival_time: "08:15", departure_time: "17:00" },
        },
      );
      assert.equal(correction.status, 200);
      assert.equal((correction.body.data as Record<string, unknown>).correction_status, "PENDING");

      const selfReview = await requestJson(
        api.baseUrl,
        `/staff/attendance-records/${recordId}/review`,
        "writer",
        "POST",
        { version: 4, action: "approve" },
      );
      assert.equal(selfReview.status, 403);

      const approved = await requestJson(
        api.baseUrl,
        `/staff/attendance-records/${recordId}/review`,
        "reviewer",
        "POST",
        { version: 4, action: "approve" },
      );
      assert.equal(approved.status, 200);
      assert.equal((approved.body.data as Record<string, unknown>).corrected, true);

      const parentRecords = await requestJson(
        api.baseUrl,
        "/parent/attendance-records",
        "guardian",
      );
      assert.equal(parentRecords.status, 200);
      const parentRecord = (parentRecords.body.data as Array<Record<string, unknown>>).find(
        (item) => item.service_date === serviceDate,
      );
      assert.deepEqual(Object.keys(parentRecord ?? {}).sort(), [
        "arrival_time",
        "confirmed_leave",
        "corrected",
        "departure_time",
        "id",
        "service_date",
        "status",
      ]);
      assert.equal(parentRecord?.arrival_time, "08:15");
      assert.equal(parentRecord?.corrected, true);
      assert.equal(parentRecord?.confirmed_leave, false);
      const leaveParentRecord = (parentRecords.body.data as Array<Record<string, unknown>>).find(
        (item) => item.service_date === confirmedLeaveDate,
      );
      assert.equal(leaveParentRecord?.confirmed_leave, true);
      const unrelatedParent = await requestJson(
        api.baseUrl,
        "/parent/attendance-records",
        "unrelated",
      );
      assert.deepEqual(unrelatedParent.body.data, []);
      clock = new Date("2026-10-19T09:30:00+08:00");
      const todayRecord = await requestJson(
        api.baseUrl,
        "/staff/attendance-records",
        "writer",
        "POST",
        { student_id: studentId, service_date: today },
      );
      assert.equal(todayRecord.status, 201);
      const todayId = (todayRecord.body.data as { id: string }).id;
      const todayUrl = api.baseUrl;
      const transition = (action: string, body: object, actor = "writer") =>
        requestJson(
          todayUrl,
          `/staff/attendance-records/${todayId}/${action}`,
          actor,
          "POST",
          body,
        );
      assert.equal((await transition("withdraw", { version: 1 })).status, 409);
      assert.equal((await transition("arrive", { version: 1, time: "09:30" })).status, 200);
      assert.equal((await transition("withdraw", { version: 2, tenant_id: tenantId })).status, 400);
      assert.equal((await transition("withdraw", { version: 2 }, "guardian")).status, 403);
      for (const other of ["othercampus", "othertenant"]) {
        assert.equal((await transition("withdraw", { version: 2 }, other)).status, 404);
      }
      assert.equal((await transition("withdraw", { version: 1 })).status, 409);
      const withdrawn = await transition("withdraw", { version: 2 });
      assert.equal(withdrawn.status, 200);
      assert.equal((withdrawn.body.data as { status: string }).status, "NOT_ARRIVED");
      assert.equal((await transition("withdraw", { version: 2 })).status, 409);
      const readBack = await requestJson(
        todayUrl,
        `/parent/attendance-records/${todayId}`,
        "guardian",
      );
      assert.equal(readBack.status, 200);
      assert.equal((readBack.body.data as { arrival_time: unknown }).arrival_time, null);
      assert.equal((readBack.body.data as { status: string }).status, "NOT_ARRIVED");
      clock = new Date("2026-10-19T10:20:00+08:00");
      assert.equal((await transition("arrive", { version: 3, time: "10:20" })).status, 200);
      // Equal server minutes are valid, even if the device clock is behind.
      const equal = await transition("depart", { version: 4, time: "09:00" });
      assert.equal(equal.status, 200);
      assert.equal((equal.body.data as { departure_time: string }).departure_time, "10:20");
      assert.equal((await transition("withdraw", { version: 5 })).status, 409);
      const log = await prisma.attendanceRecordRevision.findMany({
        where: { tenantId, campusId, attendanceRecordId: todayId },
        orderBy: { version: "asc" },
      });
      assert.deepEqual(
        log.map((entry) => entry.action),
        ["CREATED", "ARRIVED", "ARRIVAL_WITHDRAWN", "ARRIVED", "DEPARTED"],
      );
      const revisions = await prisma.attendanceRecordRevision.findMany({
        where: { tenantId, campusId, attendanceRecordId: recordId },
        orderBy: { version: "asc" },
      });
      const revisionRows = revisions as unknown as ReadonlyArray<{ readonly action: string }>;
      assert.deepEqual(
        revisionRows.map(({ action }) => action),
        ["CREATED", "ARRIVED", "DEPARTED", "CORRECTION_REQUESTED", "CORRECTION_APPROVED"],
      );
      assert.equal(revisions.length, 5);
      const forbiddenStudent = await requestJson(
        api.baseUrl,
        "/staff/attendance-records",
        "writer",
        "POST",
        { student_id: otherClassStudentId, service_date: serviceDate },
      );
      assert.equal(forbiddenStudent.status, 404);

      const leaveService = new PrismaLeaveService(prisma, () => clock);
      const leaveStaff = {
        scopes: [{ scope: { tenantId, campusId, actorId: reviewerId }, capabilities: ["leave:review"] }],
      } as const;
      const reviewLeave = (id: string, action: "confirm" | "return" = "confirm") =>
        leaveService.review(leaveStaff, id, { version: 1, action });
      const submitLeave = (start: string, end: string) => prisma.leaveRequest.create({
        data: {
          tenantId, campusId, studentId, guardianRelationshipId: relationshipId, requesterUserId: guardianId,
          startDate: new Date(start), endDate: new Date(end), reasonCategory: "FAMILY_ARRANGEMENT",
          status: "SUBMITTED", updatedByMembershipId: guardianMembershipId,
        },
      });
      const spanningLeave = await submitLeave("2026-10-15", serviceDate);
      const refused = await reviewLeave(spanningLeave.id);
      assert.ok(!refused.ok && refused.error.code === "CONFLICT_STATE");
      assert.equal(await prisma.leaveRequestRevision.count({
        where: { tenantId, campusId, leaveRequestId: spanningLeave.id },
      }), 0);
      assert.equal((await reviewLeave(spanningLeave.id, "return")).ok, true);

      // The same minute on a different device must not turn an approved interval into a day off.
      const base = api.baseUrl;
      const windowDay = async (date: string, begin: string, end: string) => {
        const leave = await prisma.leaveRequest.create({
          data: {
            tenantId, campusId, studentId, guardianRelationshipId: relationshipId, requesterUserId: guardianId,
            startDate: new Date(date), endDate: new Date(date), startTime: begin, endTime: end,
            reasonCategory: "TEMPORARY_MATTER", status: "SUBMITTED", updatedByMembershipId: guardianMembershipId,
          },
        });
        const opened = await requestJson(base, "/staff/attendance-records", "writer", "POST", {
          student_id: studentId, service_date: date,
        });
        assert.equal(opened.status, 201);
        const id = String((opened.body.data as { id: string }).id);
        const action = (name: string, version: number, time = "16:30") => requestJson(
          base, "/staff/attendance-records/" + id + "/" + name, "writer", "POST", { version, time },
        );
        return { id, action, approve: () => reviewLeave(leave.id) };
      };
      clock = new Date("2026-10-26T09:00:00+08:00");
      const morning = await windowDay("2026-10-26", "09:00", "11:15");
      assert.ok((await morning.approve()).ok);
      assert.equal((await morning.action("arrive", 1)).status, 409);
      clock = new Date("2026-10-26T11:15:00+08:00");
      assert.equal((await morning.action("arrive", 1)).status, 200);
      const accepted = await requestJson(base, "/parent/attendance-records/" + morning.id, "guardian");
      assert.equal((accepted.body.data as { confirmed_leave: boolean }).confirmed_leave, false);
      const conflicted = await requestJson(base, "/staff/attendance-records/" + morning.id + "/correction",
        "writer", "POST", {
          version: 2, reason: "LATE_ENTRY",
          proposed: { status: "DEPARTED", arrival_time: "08:55", departure_time: "09:01" },
        });
      assert.equal(conflicted.status, 409);
      assert.equal((await morning.action("depart", 2)).status, 200);
      clock = new Date("2026-10-27T09:00:00+08:00");
      const early = await windowDay("2026-10-27", "11:00", "15:00");
      assert.equal((await early.action("arrive", 1)).status, 200);
      clock = new Date("2026-10-27T11:00:00+08:00");
      assert.equal((await early.action("depart", 2)).status, 200);
      assert.ok((await early.approve()).ok);
      clock = new Date("2026-10-28T09:00:00+08:00");
      const delayed = await windowDay("2026-10-28", "11:00", "15:00");
      assert.ok((await delayed.approve()).ok);
      assert.equal((await delayed.action("arrive", 1)).status, 200);
      clock = new Date("2026-10-28T11:01:00+08:00");
      const flagged = await delayed.action("depart", 2);
      assert.equal(flagged.status, 200);
      assert.equal((flagged.body.data as Record<string, unknown>).leave_overlap, true);
      const correct = await requestJson(base, "/staff/attendance-records/" + delayed.id + "/correction",
        "writer", "POST", {
          version: 3, reason: "TIME_ENTRY_ERROR",
          proposed: { status: "DEPARTED", arrival_time: "09:00", departure_time: "11:00" },
        });
      assert.equal(correct.status, 200);
      const confirmed = await requestJson(base, "/staff/attendance-records/" + delayed.id + "/review",
        "reviewer", "POST", { version: 4, action: "approve" });
      assert.equal(confirmed.status, 200);
      assert.equal("leave_overlap" in (confirmed.body.data as object), false);
      const flags = await prisma.attendanceRecordRevision.findMany({
        where: { tenantId, campusId, attendanceRecordId: delayed.id }, orderBy: { version: "asc" },
      });
      assert.deepEqual(flags.map(({ leaveOverlap }) => leaveOverlap), [false, false, true, true, false]);
      clock = new Date("2026-10-29T10:10:00+08:00");
      const simultaneous = await windowDay("2026-10-29", "10:00", "10:30");
      const [approvedSlot, checkedIn] = await Promise.all([simultaneous.approve(), simultaneous.action("arrive", 1)]);
      assert.equal(checkedIn.status, approvedSlot.ok ? 409 : 200);
      if (!approvedSlot.ok) assert.equal(approvedSlot.error.code, "CONFLICT_STATE");

      const sameDay = "2026-11-04";
      clock = new Date("2026-11-04T09:10:00+08:00");
      const raceLeave = await submitLeave("2026-11-03", "2026-11-05");
      const raceRecord = await requestJson(
        api.baseUrl, "/staff/attendance-records", "writer", "POST", { student_id: studentId, service_date: sameDay },
      );
      assert.equal(raceRecord.status, 201);
      const raceId = (raceRecord.body.data as { id: string }).id;
      const [approvedLeave, arrived] = await Promise.all([
        reviewLeave(raceLeave.id),
        requestJson(api.baseUrl, `/staff/attendance-records/${raceId}/arrive`, "writer", "POST", { version: 1, time: "09:10" }),
      ]);
      assert.equal(arrived.status, approvedLeave.ok ? 409 : 200);
      if (!approvedLeave.ok) assert.equal(approvedLeave.error.code, "CONFLICT_STATE");
      const persistedAttendance = await prisma.attendanceRecord.findFirstOrThrow({
        where: { tenantId, campusId, id: raceId },
      });
      const persistedLeave = await prisma.leaveRequest.findFirstOrThrow({
        where: { tenantId, campusId, id: raceLeave.id },
      });
      assert.equal(persistedAttendance.status, approvedLeave.ok ? "NOT_ARRIVED" : "ARRIVED");
      assert.equal(persistedLeave.status, approvedLeave.ok ? "CONFIRMED" : "SUBMITTED");
      assert.equal(await prisma.attendanceRecordRevision.count({
        where: { tenantId, campusId, attendanceRecordId: raceId },
      }), approvedLeave.ok ? 1 : 2);
      assert.equal(await prisma.leaveRequestRevision.count({
        where: { tenantId, campusId, leaveRequestId: raceLeave.id },
      }), approvedLeave.ok ? 1 : 0);

      await api.close();
      api = undefined;
      await prisma.$disconnect();
      connected = false;
      prisma = createClient();
      await prisma.$connect();
      connected = true;
      api = await startApi(prisma, sessions, () => clock);
      const afterReconnect = await requestJson(
        api.baseUrl,
        "/parent/attendance-records",
        "guardian",
      );
      assert.equal(afterReconnect.status, 200);
      assert.equal(
        (afterReconnect.body.data as Array<Record<string, unknown>>).find(
          (item) => item.service_date === serviceDate,
        )?.arrival_time,
        "08:15",
      );
      const releasedRelationship = await prisma.guardianRelationship.updateMany({
        where: { tenantId, campusId, id: relationshipId, status: "ACTIVE" },
        data: { status: "RELEASED", releasedAt: new Date("2026-10-18T09:00:00.000Z") },
      });
      assert.equal(releasedRelationship.count, 1);
      const releasedParent = await requestJson(
        api.baseUrl,
        "/parent/attendance-records",
        "guardian",
      );
      assert.deepEqual(releasedParent.body.data, []);

      // An independently reviewed correction and a later direct arrival have separate versions.
      clock = new Date("2026-10-19T10:40:00+08:00");
      const activeUrl = api.baseUrl;
      const amend = (action: string, body: object, actor = "writer") =>
        requestJson(activeUrl, `/staff/attendance-records/${todayId}/${action}`, actor, "POST", body);
      assert.equal((await amend("correction", {
        version: 5,
        reason: "EVENT_ENTRY_ERROR",
        proposed: { status: "NOT_ARRIVED", arrival_time: null, departure_time: null },
      })).status, 200);
      assert.equal((await amend("review", { version: 6, action: "approve" }, "reviewer")).status, 200);
      const again = await amend("arrive", { version: 7, time: "10:40" });
      assert.equal(again.status, 200);
      assert.equal((again.body.data as { correction_status: unknown }).correction_status, null);
      assert.equal((await amend("withdraw", { version: 8 })).status, 200);

      // Removed students are absent from staff actions even if the caller kept a prior record ID.
      const removed = await prisma.student.updateMany({
        where: { tenantId, campusId, id: studentId }, data: { status: "REMOVED" },
      });
      assert.equal(removed.count, 1);
      const listed = await requestJson(activeUrl, "/staff/attendance-records", "writer");
      assert.equal(listed.status, 200);
      assert.ok(!(listed.body.data as { student_id: string }[]).some(row => row.student_id === studentId));
      assert.equal((await requestJson(activeUrl, `/staff/attendance-records/${todayId}`, "writer")).status, 404);
      assert.equal((await amend("correction", {
        version: 9, reason: "LATE_ENTRY",
        proposed: { status: "ARRIVED", arrival_time: "10:40", departure_time: null },
      })).status, 404);
      assert.equal((await amend("review", { version: 9, action: "approve" }, "reviewer")).status, 404);
      assert.equal(await prisma.attendanceRecordRevision.count({
        where: { tenantId, campusId, attendanceRecordId: todayId },
      }), 9);
    } finally {
      await api?.close();
      if (connected) {
        const cleanup = new PrismaClient({
          adapter: new PrismaPg({ connectionString: databaseUrl! }),
        });
        await cleanup.$connect();
        try {
          for (const cleanupTenantId of [tenantId, otherTenantId]) {
            await (
              cleanup as unknown as {
                readonly attendanceCorrection: {
                  deleteMany(args: { where: { tenantId: string } }): Promise<unknown>;
                };
              }
            ).attendanceCorrection.deleteMany({ where: { tenantId: cleanupTenantId } });
            await cleanup.attendanceRecordRevision.deleteMany({
              where: { tenantId: cleanupTenantId },
            });
            await cleanup.attendanceRecord.deleteMany({ where: { tenantId: cleanupTenantId } });
            await cleanup.leaveRequestRevision.deleteMany({ where: { tenantId: cleanupTenantId } });
            await cleanup.leaveRequest.deleteMany({ where: { tenantId: cleanupTenantId } });
            await cleanup.guardianRelationship.deleteMany({ where: { tenantId: cleanupTenantId } });
            await cleanup.bindingApplication.deleteMany({ where: { tenantId: cleanupTenantId } });
            await cleanup.student.deleteMany({ where: { tenantId: cleanupTenantId } });
            await cleanup.membershipClass.deleteMany({ where: { tenantId: cleanupTenantId } });
            await cleanup.membershipCampus.deleteMany({ where: { tenantId: cleanupTenantId } });
            await cleanup.membership.deleteMany({ where: { tenantId: cleanupTenantId } });
            await cleanup.campus.deleteMany({ where: { tenantId: cleanupTenantId } });
          }
          await cleanup.user.deleteMany({
            where: {
              id: {
                in: [
                  writerId,
                  reviewerId,
                  otherCampusReviewerId,
                  otherTenantStaffId,
                  guardianId,
                  otherGuardianId,
                ],
              },
            },
          });
          await cleanup.tenant.deleteMany({ where: { id: { in: [tenantId, otherTenantId] } } });
        } finally {
          await cleanup.$disconnect();
        }
      }
      if (connected) await prisma.$disconnect();
    }
  },
);
