import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import test from "node:test";
import type { TrustedAuthResult } from "@student-care/auth";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { PrismaStaffDailyService } from "../src/modules/staff-daily/prisma-staff-daily.service.js";
import { createApiApp } from "../src/nest/api-app.js";
import type { ApiHttpRequest } from "../src/nest/api-tokens.js";
import { listenOnFetchSafePort } from "./support/fetch-safe-port.js";

const databaseUrl = process.env.DATABASE_URL;
const values = {
  arrival: "ARRIVED_AS_PLANNED",
  homework: "COMPLETED",
  activity: "PARTICIPATED",
  classroom: "ROUTINE",
  followUp: "NONE",
} as const;

function createClient(): PrismaClient {
  if (databaseUrl === undefined) throw new Error("DATABASE_URL is required for this test.");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
}

function trustedAuth(
  actorId: string,
  campusId: string,
  tenantId: string,
  capabilities: TrustedAuthResult["memberships"][number]["capabilities"],
): TrustedAuthResult {
  return {
    trusted: true,
    session: {
      trusted: true,
      status: "ACTIVE",
      actor_id: actorId,
      expires_at: "2099-01-01T00:00:00.000Z",
    },
    identity: { actor_id: actorId, display_name: "合成员工" },
    memberships: [{ tenant_id: tenantId, campus_ids: [campusId], status: "ACTIVE", capabilities }],
  };
}

async function startApi(
  prisma: PrismaClient,
  sessions: Readonly<Record<string, TrustedAuthResult>>,
): Promise<{ readonly baseUrl: string; close(): Promise<void> }> {
  const app = await createApiApp({
    staffDailyOperations: new PrismaStaffDailyService(
      prisma,
      new Map(
        Object.values(sessions).map((session) => [
          session.identity.actor_id,
          session.identity.display_name,
        ]),
      ),
    ),
    getTrustedAuthResult: (request: ApiHttpRequest) => {
      const authorization = request.headers.authorization;
      if (typeof authorization !== "string") return undefined;
      const token = /^Bearer ([a-z-]+)$/u.exec(authorization)?.[1];
      return token === undefined ? undefined : sessions[token];
    },
  });
  await listenOnFetchSafePort((port) => app.listen(port, "127.0.0.1"));
  const address = app.getHttpServer().address() as AddressInfo | null;
  if (address === null) throw new Error("Synthetic API did not bind to loopback.");
  return { baseUrl: `http://127.0.0.1:${address.port}`, close: () => app.close() };
}

async function requestJson(
  baseUrl: string,
  path: string,
  token: string,
  method: "GET" | "POST" | "PATCH" = "GET",
  body?: unknown,
  currentView: boolean | string = false,
): Promise<{ readonly status: number; readonly body: Record<string, unknown> }> {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(currentView ? { "x-daily-view": typeof currentView === "string" ? currentView : "1" } : {}),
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
  "staff daily reports persist transitions and remain restricted to database class assignments",
  { skip: databaseUrl === undefined },
  async () => {
    const parsedUrl = new URL(databaseUrl!);
    assert.equal(parsedUrl.hostname, "127.0.0.1");
    assert.equal(parsedUrl.port, "55434");

    const tenantId = randomUUID();
    const otherTenantId = randomUUID();
    const campusId = randomUUID();
    const otherCampusId = randomUUID();
    const otherTenantCampusId = randomUUID();
    const writerId = randomUUID();
    const reviewerId = randomUUID();
    const reviewerMembershipId = randomUUID();
    const otherClassId = randomUUID();
    const otherCampusStaffId = randomUUID();
    const otherTenantStaffId = randomUUID();
    const writerMembershipId = randomUUID();
    const otherClassMembershipId = randomUUID();
    const otherCampusMembershipId = randomUUID();
    const otherTenantMembershipId = randomUUID();
    const reportDate = "2026-10-19";
    const sessions: Readonly<Record<string, TrustedAuthResult>> = {
      writer: trustedAuth(writerId, campusId, tenantId, [
        "daily:read",
        "daily:create",
        "daily:submit",
      ]),
      reviewer: trustedAuth(reviewerId, campusId, tenantId, ["daily:review"]),
      selfreview: trustedAuth(writerId, campusId, tenantId, ["daily:review"]),
      otherclass: trustedAuth(otherClassId, campusId, tenantId, [
        "daily:read",
        "daily:create",
        "daily:submit",
        "daily:review",
      ]),
      othercampus: trustedAuth(otherCampusStaffId, otherCampusId, tenantId, [
        "daily:read",
        "daily:create",
        "daily:submit",
        "daily:review",
      ]),
      othertenant: trustedAuth(otherTenantStaffId, otherTenantCampusId, otherTenantId, [
        "daily:read",
        "daily:create",
        "daily:submit",
        "daily:review",
      ]),
    };
    let prisma = createClient();
    let connected = false;
    let api: Awaited<ReturnType<typeof startApi>> | undefined;
    let restartedApi: Awaited<ReturnType<typeof startApi>> | undefined;
    let restartedPrisma: PrismaClient | undefined;

    try {
      await prisma.$connect();
      connected = true;
      await prisma.tenant.createMany({
        data: [
          { id: tenantId, name: "合成机构甲", slug: `synthetic-${tenantId}`, status: "ACTIVE" },
          {
            id: otherTenantId,
            name: "合成机构乙",
            slug: `synthetic-${otherTenantId}`,
            status: "ACTIVE",
          },
        ],
      });
      await prisma.campus.createMany({
        data: [
          { id: campusId, tenantId, name: "合成东校区", status: "ACTIVE" },
          { id: otherCampusId, tenantId, name: "合成西校区", status: "ACTIVE" },
          {
            id: otherTenantCampusId,
            tenantId: otherTenantId,
            name: "合成外部校区",
            status: "ACTIVE",
          },
        ],
      });
      await prisma.user.createMany({
        data: [writerId, reviewerId, otherClassId, otherCampusStaffId, otherTenantStaffId].map(
          (id) => ({
            id,
            status: "ACTIVE",
          }),
        ),
      });
      await prisma.membership.createMany({
        data: [
          { id: writerMembershipId, tenantId, userId: writerId, status: "ACTIVE" },
          { id: reviewerMembershipId, tenantId, userId: reviewerId, status: "ACTIVE" },
          { id: otherClassMembershipId, tenantId, userId: otherClassId, status: "ACTIVE" },
          { id: otherCampusMembershipId, tenantId, userId: otherCampusStaffId, status: "ACTIVE" },
          {
            id: otherTenantMembershipId,
            tenantId: otherTenantId,
            userId: otherTenantStaffId,
            status: "ACTIVE",
          },
        ],
      });
      await prisma.membershipCampus.createMany({
        data: [
          { tenantId, membershipId: writerMembershipId, campusId },
          { tenantId, membershipId: reviewerMembershipId, campusId },
          { tenantId, membershipId: otherClassMembershipId, campusId },
          { tenantId, membershipId: otherCampusMembershipId, campusId: otherCampusId },
          {
            tenantId: otherTenantId,
            membershipId: otherTenantMembershipId,
            campusId: otherTenantCampusId,
          },
        ],
      });
      await prisma.membershipClass.createMany({
        data: [
          { tenantId, membershipId: writerMembershipId, campusId, classRef: "class-synthetic-a" },
          { tenantId, membershipId: reviewerMembershipId, campusId, classRef: "class-synthetic-a" },
          {
            tenantId,
            membershipId: otherClassMembershipId,
            campusId,
            classRef: "class-synthetic-b",
          },
          {
            tenantId,
            membershipId: otherCampusMembershipId,
            campusId: otherCampusId,
            classRef: "class-synthetic-a",
          },
          {
            tenantId: otherTenantId,
            membershipId: otherTenantMembershipId,
            campusId: otherTenantCampusId,
            classRef: "class-synthetic-a",
          },
        ],
      });

      const sourceTask = await prisma.workTask.create({
        data: {
          tenantId,
          campusId,
          classRef: "class-synthetic-a",
          code: "DAILY_CHECK",
          targetType: "CLASS",
          targetRef: "class-synthetic-a",
          dueDate: new Date(`${reportDate}T00:00:00.000Z`),
          priority: "NORMAL",
          status: "CHECKED",
          version: 2,
          createdByMembershipId: reviewerMembershipId,
          assigneeMembershipId: writerMembershipId,
          checkedByMembershipId: reviewerMembershipId,
          updatedByMembershipId: reviewerMembershipId,
        },
      });
      api = await startApi(prisma, sessions);
      const created = await requestJson(api.baseUrl, "/staff/daily-reports", "writer", "POST", {
        date: reportDate,
        values,
      });
      assert.equal(created.status, 201, JSON.stringify(created.body));
      const createdData = created.body.data as { id: string; version: number; status: string };
      assert.equal(createdData.version, 1);
      assert.equal(createdData.status, "DRAFT");
      const recordsOf = (body: Record<string, unknown>) =>
        (
          body.data as {
            records: {
              id: string;
              status: string;
              version: number;
              actions: string[];
              values: Record<string, string>;
              authorLabel: string;
            }[];
          }
        ).records;
      const queue = (token = "reviewer") =>
        requestJson(api!.baseUrl, "/admin/daily-reports", token);
      const review = (version: number, action: string, token = "reviewer") =>
        requestJson(api!.baseUrl, `/admin/daily-reports/${createdData.id}/review`, token, "POST", {
          version,
          action,
        });
      assert.deepEqual(recordsOf((await queue()).body), [], "unsubmitted drafts stay private");
      assert.equal((await review(1, "CONFIRM")).status, 409);
      assert.equal((await queue("writer")).status, 403);
      assert.equal((await queue("unknown")).status, 401);

      const duplicate = await requestJson(api.baseUrl, "/staff/daily-reports", "writer", "POST", {
        date: reportDate,
        values,
      });
      assert.equal(duplicate.status, 409);

      const revised = {
        ...values,
        activity: "NONE",
        classroom: "CUSTOM",
        followUp: "SEE_NOTE",
        reportNote: "模拟数据：整理书架，次日检查。",
      };
      const invalidNote = await requestJson(
        api.baseUrl,
        "/staff/daily-reports/" + createdData.id,
        "writer",
        "PATCH",
        { version: 1, values: { ...revised, reportNote: "  " } },
      );
      assert.equal(invalidNote.status, 400);
      const edited = await requestJson(
        api.baseUrl,
        `/staff/daily-reports/${createdData.id}`,
        "writer",
        "PATCH",
        { version: 1, values: revised },
      );
      assert.equal(edited.status, 200);
      assert.equal((edited.body.data as { version: number }).version, 2);

      const submitted = await requestJson(
        api.baseUrl,
        `/staff/daily-reports/${createdData.id}/submit`,
        "writer",
        "POST",
        { version: 2 },
      );
      assert.equal(submitted.status, 200);
      assert.equal((submitted.body.data as { status: string }).status, "SUBMITTED");
      const submittedQueue = await queue();
      assert.equal(submittedQueue.status, 200);
      assert.equal(recordsOf(submittedQueue.body)[0]?.id, createdData.id);
      assert.deepEqual(recordsOf(submittedQueue.body)[0]?.values, revised);
      assert.equal(recordsOf(submittedQueue.body)[0]?.authorLabel, "合成员工");
      assert.deepEqual(recordsOf(submittedQueue.body)[0]?.actions, ["confirm", "return"]);
      assert.doesNotMatch(
        JSON.stringify(submittedQueue.body),
        /tenantId|campusId|classRef|MembershipId|sourceRefs|createdBy/,
      );
      assert.equal((await review(3, "CONFIRM", "writer")).status, 403);
      for (const token of ["selfreview", "otherclass", "othercampus", "othertenant"]) {
        assert.deepEqual(recordsOf((await queue(token)).body), []);
        assert.equal((await review(3, "CONFIRM", token)).status, 404);
      }
      // A replacement membership must not turn the author's own old report into another person's report.
      const replacementMembershipId = randomUUID();
      await prisma.membership.updateMany({
        where: { tenantId, id: writerMembershipId },
        data: { status: "REVOKED" },
      });
      await prisma.membership.create({
        data: { id: replacementMembershipId, tenantId, userId: writerId, status: "ACTIVE" },
      });
      await prisma.membershipCampus.create({
        data: { tenantId, campusId, membershipId: replacementMembershipId },
      });
      await prisma.membershipClass.create({
        data: {
          tenantId,
          campusId,
          membershipId: replacementMembershipId,
          classRef: "class-synthetic-a",
        },
      });
      assert.deepEqual(recordsOf((await queue("selfreview")).body), []);
      assert.equal((await review(3, "CONFIRM", "selfreview")).status, 404);
      await prisma.membership.updateMany({
        where: { tenantId, id: replacementMembershipId },
        data: { status: "REVOKED" },
      });
      await prisma.membership.updateMany({
        where: { tenantId, id: writerMembershipId },
        data: { status: "ACTIVE" },
      });
      for (const body of [
        { version: 3, action: "PUBLISH" },
        { version: 0, action: "CONFIRM" },
        { version: 3.5, action: "RETURN" },
        { version: 3, action: "CONFIRM", tenantId },
      ]) {
        assert.equal(
          (
            await requestJson(
              api.baseUrl,
              `/admin/daily-reports/${createdData.id}/review`,
              "reviewer",
              "POST",
              body,
            )
          ).status,
          400,
        );
      }
      assert.equal(
        (await requestJson(api.baseUrl, "/admin/daily-reports?campusId=forged", "reviewer")).status,
        400,
      );
      assert.equal(
        (await requestJson(api.baseUrl, "/admin/daily-reports?page=1", "reviewer")).status,
        400,
      );
      assert.equal(
        (
          await requestJson(
            api.baseUrl,
            "/admin/daily-reports/not-a-uuid/review",
            "reviewer",
            "POST",
            { version: 3, action: "CONFIRM" },
          )
        ).status,
        400,
      );
      assert.equal(
        (
          await fetch(`${api.baseUrl}/admin/daily-reports`, {
            headers: { authorization: "Bearer reviewer", "x-campus-id": campusId },
          })
        ).status,
        400,
      );

      const staleEdit = await requestJson(
        api.baseUrl,
        `/staff/daily-reports/${createdData.id}`,
        "writer",
        "PATCH",
        { version: 2, values },
      );
      assert.equal(staleEdit.status, 409);

      for (const token of ["otherclass", "othercampus", "othertenant"]) {
        const foreignEdit = await requestJson(
          api.baseUrl,
          `/staff/daily-reports/${createdData.id}`,
          token,
          "PATCH",
          { version: 3, values },
        );
        assert.equal(foreignEdit.status, 404);
      }

      await api.close();
      api = undefined;
      await prisma.$disconnect();
      connected = false;
      restartedPrisma = createClient();
      await restartedPrisma.$connect();
      restartedApi = await startApi(restartedPrisma, sessions);
      const afterReconnect = await requestJson(
        restartedApi.baseUrl,
        "/staff/daily-reports",
        "writer",
      );
      assert.equal(afterReconnect.status, 200);
      const reports = (
        afterReconnect.body.data as { records: { id: string; status: string; version: number }[] }
      ).records;
      const persisted = reports.find((record) => record.id === createdData.id);
      assert.deepEqual(
        { id: persisted?.id, status: persisted?.status, version: persisted?.version },
        { id: createdData.id, status: "SUBMITTED", version: 3 },
      );

      await restartedApi.close();
      restartedApi = undefined;
      await restartedPrisma.$disconnect();
      restartedPrisma = undefined;

      prisma = createClient();
      await prisma.$connect();
      connected = true;
      api = await startApi(prisma, sessions);
      assert.equal((await review(3, "RETURN")).status, 200);
      assert.equal((await review(3, "CONFIRM")).status, 409);
      const resubmitted = await requestJson(
        api.baseUrl,
        `/staff/daily-reports/${createdData.id}/resubmit`,
        "writer",
        "POST",
        { version: 4, values },
      );
      assert.equal(resubmitted.status, 200);
      assert.deepEqual(recordsOf((await queue()).body)[0]?.values, values);
      assert.equal(
        (resubmitted.body.data as { status: string; version: number }).status,
        "SUBMITTED",
      );
      assert.equal((resubmitted.body.data as { status: string; version: number }).version, 5);

      const sourceBefore = await prisma.staffDailyReport.findFirstOrThrow({
        where: { tenantId, campusId, id: createdData.id },
        include: {
          workTaskSources: true,
          attendanceSources: true,
          careRecordSources: true,
          pickupRecordSources: true,
          pickupExceptionSources: true,
        },
      });
      const concurrent = await Promise.all([review(5, "CONFIRM"), review(5, "CONFIRM")]);
      assert.equal(sourceBefore.workTaskSources.length, 1);
      assert.equal(sourceBefore.workTaskSources[0]?.sourceId, sourceTask.id);
      assert.equal(sourceBefore.workTaskSources[0]?.sourceVersion, 2);
      assert.deepEqual(concurrent.map((row) => row.status).sort(), [200, 409]);
      const stored = await prisma.staffDailyReport.findFirstOrThrow({
        where: { tenantId, campusId, id: createdData.id },
        include: {
          workTaskSources: true,
          attendanceSources: true,
          careRecordSources: true,
          pickupRecordSources: true,
          pickupExceptionSources: true,
        },
      });
      assert.equal(stored.status, "CONFIRMED");
      assert.equal(stored.version, 6);
      assert.equal(stored.reviewedByMembershipId, reviewerMembershipId);
      assert.equal(stored.updatedByMembershipId, reviewerMembershipId);
      for (const key of [
        "workTaskSources",
        "attendanceSources",
        "careRecordSources",
        "pickupRecordSources",
        "pickupExceptionSources",
      ] as const)
        assert.deepEqual(stored[key], sourceBefore[key]);
      assert.deepEqual(recordsOf((await queue()).body)[0]?.actions, ["return", "withdraw"]);
      assert.equal((await review(6, "CONFIRM")).status, 409);
      assert.equal((await review(6, "RETURN")).status, 200, "confirmed reports can be returned");
      assert.equal(
        (
          await requestJson(
            api.baseUrl,
            `/staff/daily-reports/${createdData.id}/resubmit`,
            "writer",
            "POST",
            { version: 7, values },
          )
        ).status,
        200,
      );
      assert.equal((await review(8, "CONFIRM")).status, 200);

      // A still-valid trusted session cannot bypass the database membership state.
      await prisma.membership.updateMany({
        where: { tenantId, id: reviewerMembershipId },
        data: { status: "SUSPENDED" },
      });
      assert.equal((await queue()).status, 403);
      assert.equal((await review(9, "RETURN")).status, 403);
      await prisma.membership.updateMany({
        where: { tenantId, id: reviewerMembershipId },
        data: { status: "ACTIVE" },
      });
      for (const target of ["user", "campus", "tenant"] as const) {
        if (target === "user")
          await prisma.user.update({ where: { id: reviewerId }, data: { status: "SUSPENDED" } });
        if (target === "campus")
          await prisma.campus.updateMany({
            where: { id: campusId, tenantId },
            data: { status: "SUSPENDED" },
          });
        if (target === "tenant")
          await prisma.tenant.update({ where: { id: tenantId }, data: { status: "SUSPENDED" } });
        assert.equal((await queue()).status, 403, `inactive ${target} cannot review`);
        assert.equal((await review(9, "RETURN")).status, 403);
        if (target === "user")
          await prisma.user.update({ where: { id: reviewerId }, data: { status: "ACTIVE" } });
        if (target === "campus")
          await prisma.campus.updateMany({
            where: { id: campusId, tenantId },
            data: { status: "ACTIVE" },
          });
        if (target === "tenant")
          await prisma.tenant.update({ where: { id: tenantId }, data: { status: "ACTIVE" } });
      }
      await prisma.membershipClass.deleteMany({
        where: { tenantId, campusId, membershipId: reviewerMembershipId },
      });
      assert.deepEqual(recordsOf((await queue()).body), []);
      assert.equal((await review(9, "RETURN")).status, 404);
      await prisma.membershipClass.create({
        data: {
          tenantId,
          campusId,
          membershipId: reviewerMembershipId,
          classRef: "class-synthetic-a",
        },
      });
      const withdrawn = await requestJson(
        api.baseUrl,
        `/admin/daily-reports/${createdData.id}/withdraw`,
        "reviewer",
        "POST",
        { version: 9 },
      );
      assert.equal(withdrawn.status, 200);
      assert.equal((withdrawn.body.data as { status: string }).status, "RETURNED");
      assert.equal(
        (
          await requestJson(
            api.baseUrl,
            `/admin/daily-reports/${createdData.id}/withdraw`,
            "reviewer",
            "POST",
            { version: 10 },
          )
        ).status,
        409,
      );

      const auditPath = `/admin/daily-reports/${createdData.id}/audit-events`;
      const auditResponse = await requestJson(api.baseUrl, auditPath, "reviewer");
      assert.equal(auditResponse.status, 200);
      const auditEvents = (
        auditResponse.body.data as {
          events: readonly {
            action: string;
            reportVersion: number;
            actorLabel: string | null;
            initiatedByLabel: string;
            occurredAt: string;
          }[];
        }
      ).events;
      assert.deepEqual(
        auditEvents.map(({ action, reportVersion }) => [action, reportVersion]),
        [
          ["CREATED", 1],
          ["EDITED", 2],
          ["SUBMITTED", 3],
          ["REVIEW_RETURNED", 4],
          ["RESUBMITTED", 5],
          ["REVIEW_CONFIRMED", 6],
          ["REVIEW_RETURNED", 7],
          ["RESUBMITTED", 8],
          ["REVIEW_CONFIRMED", 9],
          ["CONFIRMATION_WITHDRAWN", 10],
        ],
      );
      assert.ok(auditEvents.every((event) => event.actorLabel && event.initiatedByLabel));
      assert.ok(auditEvents.every((event) => Number.isFinite(Date.parse(event.occurredAt))));
      assert.doesNotMatch(
        JSON.stringify(auditResponse.body),
        /tenantId|campusId|MembershipId|studentId|sourceRefs|createdBy/,
      );
      assert.equal((await requestJson(api.baseUrl, auditPath, "writer")).status, 403);
      for (const token of ["selfreview", "otherclass", "othercampus", "othertenant"])
        assert.equal((await requestJson(api.baseUrl, auditPath, token)).status, 404);
      assert.equal(
        (await requestJson(api.baseUrl, auditPath + "?campusId=forged", "reviewer")).status,
        400,
      );

      const auditRows = await prisma.staffDailyReportAuditEvent.findMany({
        where: { tenantId, campusId, reportId: createdData.id },
        orderBy: { reportVersion: "asc" },
      });
      assert.equal(auditRows.length, 10, "conflicts must not create successful audit events");
      await assert.rejects(
        prisma.$executeRaw`UPDATE "staff_daily_report_audit_events"
          SET "report_version" = 11
          WHERE "tenant_id" = ${tenantId}::uuid AND "campus_id" = ${campusId}::uuid
            AND "report_id" = ${createdData.id}::uuid`,
        /staff daily report audit events are append-only/u,
      );
      await assert.rejects(
        prisma.$executeRaw`DELETE FROM "staff_daily_report_audit_events"
          WHERE "tenant_id" = ${tenantId}::uuid AND "campus_id" = ${campusId}::uuid
            AND "report_id" = ${createdData.id}::uuid`,
        /staff daily report audit events are append-only/u,
      );
      await assert.rejects(
        prisma.$executeRaw`TRUNCATE TABLE "staff_daily_report_audit_events"`,
        /staff daily report audit events are append-only/u,
      );

      // One report for both classes. Only a reviewer covering both may approve it.
      const sharedDate = "2026-10-21";
      const beforeExpansion = await requestJson(api.baseUrl, "/staff/daily-reports", "writer", "POST", {
        date: "2026-10-22", values,
      });
      assert.equal(beforeExpansion.status, 201);
      const earlierId = (beforeExpansion.body.data as { id: string }).id;
      const second = { tenantId, campusId, classRef: "class-synthetic-b" };
      await prisma.membershipClass.create({ data: { ...second, membershipId: writerMembershipId } });
      const earlierPath = `/staff/daily-reports/${earlierId}`;
      assert.equal((await requestJson(api.baseUrl, earlierPath + "/submit", "writer", "POST", { version: 1 })).status, 409);
      assert.equal((await requestJson(api.baseUrl, earlierPath, "writer", "PATCH", { version: 1, values })).status, 200);
      const refreshed = await prisma.staffDailyReport.findFirstOrThrow({ where: { tenantId, campusId, id: earlierId } });
      assert.deepEqual(refreshed.coveredClassRefs, ["class-synthetic-a", second.classRef]);
      await prisma.workTask.create({
        data: { ...sourceTask, ...second, id: randomUUID(), targetRef: second.classRef, dueDate: new Date(sharedDate) },
      });
      const multi = await requestJson(api.baseUrl, "/staff/daily-reports", "writer", "POST", { date: sharedDate, values });
      assert.equal(multi.status, 201);
      const multiId = (multi.body.data as { id: string }).id;
      const snapshot = await prisma.staffDailyReport.findFirstOrThrow({
        where: { tenantId, campusId, id: multiId }, include: { workTaskSources: true },
      });
      assert.deepEqual(snapshot.coveredClassRefs, ["class-synthetic-a", second.classRef]);
      assert.equal(snapshot.workTaskSources.length, 1);
      assert.equal((await requestJson(api.baseUrl, "/staff/daily-reports", "writer", "POST", { date: sharedDate, values })).status, 409);
      assert.equal((await requestJson(api.baseUrl, `/staff/daily-reports/${multiId}/submit`, "writer", "POST", { version: 1 })).status, 200);
      assert.equal(recordsOf((await queue()).body).some((r) => r.id === multiId), false);
      const reviewMulti = () => requestJson(api!.baseUrl, `/admin/daily-reports/${multiId}/review`, "reviewer", "POST", {
        version: 2, action: "CONFIRM",
      });
      assert.equal((await reviewMulti()).status, 404);
      await prisma.membershipClass.create({ data: { ...second, membershipId: reviewerMembershipId } });
      assert.equal((await reviewMulti()).status, 200);
      const { loadFreshMonthlySources } = await import("../src/modules/monthly-feedback/monthly-source-freshness.js");
      const monthlyFor = (classRef: string) => loadFreshMonthlySources(prisma, { tenantId, campusId, classRef, month: "2026-10" });
      for (const ref of snapshot.coveredClassRefs) {
        assert.equal((await monthlyFor(ref)).daily.filter((r) => r.id === multiId).length, 1);
      }
      const draftPath = "/staff/daily-reports";
      const submittedBeforeTransfer = async (date: string) => {
        const result = await requestJson(api!.baseUrl, draftPath, "writer", "POST", {
          date, values: { ...values, reportNote: "模拟原班工作内容" },
        });
        assert.equal(result.status, 201);
        const key = (result.body.data as { id: string }).id;
        assert.equal((await requestJson(api!.baseUrl, draftPath + "/" + key + "/submit", "writer", "POST", { version: 1 })).status, 200);
        return key;
      };
      const pendingId = await submittedBeforeTransfer("2026-10-23");
      const returnedId = await submittedBeforeTransfer("2026-10-24");
      assert.equal((await requestJson(api.baseUrl, "/admin/daily-reports/" + returnedId + "/review", "reviewer", "POST",
        { version: 2, action: "RETURN" })).status, 200);
      await prisma.membershipClass.deleteMany({ where: { ...second, membershipId: writerMembershipId } });
      assert.equal(recordsOf((await requestJson(api.baseUrl, "/staff/daily-reports", "writer")).body).some((r) => r.id === multiId), false);
      const readNewView = async (token = "writer") => {
        const result = await requestJson(api!.baseUrl, draftPath, token, "GET", undefined, true);
        assert.equal(result.status, 200);
        return result.body.data as { unavailable?: unknown[] };
      };
      const relinquish = (id: string, version: number, token = "writer") =>
        requestJson(api!.baseUrl, draftPath + "/" + id, token, "PATCH", { version, discard: "unavailable" });
      const legacy = (await requestJson(api.baseUrl, draftPath, "writer")).body.data as object;
      assert.deepEqual(Object.keys(legacy).sort(), ["canCreate", "records"]);
      const view = await readNewView();
      assert.deepEqual(view.unavailable, [
        { id: returnedId, date: "2026-10-24", version: 3 },
        { id: earlierId, date: "2026-10-22", version: 2 },
      ]);
      assert.doesNotMatch(JSON.stringify(view), /模拟原班工作内容|class-synthetic-b/u);
      for (const actor of ["otherclass", "othercampus", "othertenant"]) {
        assert.ok(!JSON.stringify(await readNewView(actor)).includes(earlierId));
        assert.equal((await relinquish(earlierId, 2, actor)).status, 404);
      }
      const fill = () => requestJson(api!.baseUrl, draftPath, "writer", "POST", { date: "2026-10-22", values });
      assert.equal((await fill()).status, 409);
      for (const data of [{ version: 2, discard: true }, { version: 2, values }]) {
        assert.equal((await requestJson(api.baseUrl, earlierPath, "writer", "PATCH", data)).status, 404);
      }
      assert.equal((await relinquish(earlierId, 1)).status, 409);
      assert.equal((await relinquish(pendingId, 2)).status, 409);
      assert.equal((await relinquish(multiId, 3)).status, 409);
      assert.equal((await relinquish(earlierId, 2)).status, 200);
      assert.equal((await relinquish(earlierId, 2)).status, 404);
      const remade = await fill();
      assert.equal(remade.status, 201);
      const freshId = (remade.body.data as { id: string }).id;
      assert.notEqual(freshId, earlierId);
      assert.equal((await relinquish(freshId, 1)).status, 409);
      assert.equal((await relinquish(returnedId, 3)).status, 200);
      assert.equal((await readNewView()).unavailable?.length ?? 0, 0);
      const historyFor = (id: string) => prisma.staffDailyReport.findFirstOrThrow({ where: { tenantId, campusId, id } });
      assert.ok((await historyFor(earlierId)).discardedAt);
      assert.ok((await historyFor(returnedId)).discardedAt);
      assert.equal((await historyFor(returnedId)).status, "RETURNED");
      assert.equal((await historyFor(pendingId)).discardedAt, null);
      assert.equal((await historyFor(multiId)).discardedAt, null);
      assert.deepEqual((await historyFor(freshId)).coveredClassRefs, ["class-synthetic-a"]);
      // More than 200 prior drafts, including ones whose leading class is no longer assigned.
      const backlog = Array.from({ length: 201 }, (_, i) => ({
        ...values, ...second, id: randomUUID(), coveredClassRefs: [second.classRef],
        createdByMembershipId: writerMembershipId, updatedByMembershipId: writerMembershipId,
        date: new Date(Date.UTC(2024, 0, i + 1)), reportNote: "模拟调班前内容",
      }));
      await prisma.staffDailyReport.createMany({ data: backlog });
      const chunk = await readNewView() as { records: unknown[]; unavailable: { id: string }[]; next?: string };
      assert.equal(chunk.records.length + chunk.unavailable.length, 200);
      assert.equal(chunk.next, chunk.unavailable.at(-1)?.id);
      const more = async (key: string, actor = "writer") =>
        requestJson(api!.baseUrl, draftPath, actor, "GET", undefined, "1." + key);
      assert.equal((await more(chunk.next!, "otherclass")).status, 404);
      assert.equal((await more(pendingId)).status, 404);
      const tail = await more(chunk.next!);
      assert.equal(tail.status, 200);
      const endPage = tail.body.data as { unavailable: { id: string }[]; next?: string };
      assert.ok(endPage.unavailable.length < 200);
      assert.equal(endPage.next, undefined);
      assert.deepEqual([...chunk.unavailable, ...endPage.unavailable].map(r => r.id), backlog.map(r => r.id).reverse());
      assert.doesNotMatch(JSON.stringify([chunk, endPage]), /模拟调班前内容|class-synthetic-b/u);
      await prisma.workTask.updateMany({ where: { ...second, dueDate: new Date(sharedDate) }, data: { version: { increment: 1 } } });
      assert.equal((await monthlyFor("class-synthetic-a")).daily.some((r) => r.id === multiId), false);

      await api.close();
      api = undefined;
      await prisma.$disconnect();
      connected = false;
      restartedPrisma = createClient();
      await restartedPrisma.$connect();
      restartedApi = await startApi(restartedPrisma, sessions);
      const finalReport = recordsOf(
        (await requestJson(restartedApi.baseUrl, "/staff/daily-reports", "writer")).body,
      ).find((row) => row.id === createdData.id);
      assert.deepEqual(
        {
          status: finalReport?.status,
          version: finalReport?.version,
          actions: finalReport?.actions,
        },
        { status: "RETURNED", version: 10, actions: ["resubmit"] },
      );
    } finally {
      if (api) await api.close();
      if (restartedApi) await restartedApi.close();
      if (connected) await prisma.$disconnect();
      if (restartedPrisma) await restartedPrisma.$disconnect();
    }
  },
);
