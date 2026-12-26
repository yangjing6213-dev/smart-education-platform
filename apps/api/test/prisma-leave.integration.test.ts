import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import test from "node:test";
import type { TrustedAuthResult } from "@student-care/auth";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { createApiApp } from "../src/nest/api-app.js";
import type { ApiHttpRequest } from "../src/nest/api-tokens.js";
import { PrismaLeaveService } from "../src/modules/leave/prisma-leave.service.js";
import { listenOnFetchSafePort } from "./support/fetch-safe-port.js";

const databaseUrl = process.env.DATABASE_URL;

function createClient(): PrismaClient {
  if (databaseUrl === undefined) throw new Error("DATABASE_URL is required for this test.");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
}

function trustedAuth(
  actorId: string,
  campusId: string,
  tenantId: string,
  capabilities: readonly TrustedAuthResult["memberships"][number]["capabilities"][number][],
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
    memberships: [{ tenant_id: tenantId, campus_ids: [campusId], status: "ACTIVE", capabilities }],
  };
}

async function startApi(
  prisma: PrismaClient,
  sessions: Readonly<Record<string, TrustedAuthResult>>,
): Promise<{ readonly baseUrl: string; close(): Promise<void> }> {
  const app = await createApiApp({
    leaveOperations: new PrismaLeaveService(prisma),
    getTrustedAuthResult: (request: ApiHttpRequest) => {
      const authorization = request.headers.authorization;
      if (typeof authorization !== "string") return undefined;
      const token = /^Bearer ([a-z-]+)$/.exec(authorization)?.[1];
      return token === undefined ? undefined : sessions[token];
    },
  });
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
  intervals = false,
  notes = false,
  approved = false,
): Promise<{ readonly status: number; readonly body: Record<string, unknown> }> {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(intervals ? { "x-leave-intervals": "1" } : {}),
      ...(approved ? { "x-leave-history": "approved" } : {}),
      ...(notes ? { "x-leave-note": "1" } : {}),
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
  "leave requests persist the parent lifecycle and enforce current relationship and class scope",
  { skip: databaseUrl === undefined },
  async () => {
    const parsedUrl = new URL(databaseUrl!);
    assert.equal(parsedUrl.hostname, "127.0.0.1");
    assert.equal(parsedUrl.port, "55435");

    const prisma = createClient();
    const tenantId = randomUUID();
    const otherTenantId = randomUUID();
    const campusId = randomUUID();
    const otherCampusId = randomUUID();
    const otherTenantCampusId = randomUUID();
    const guardianId = randomUUID();
    const unrelatedGuardianId = randomUUID();
    const staffId = randomUUID();
    const otherClassStaffId = randomUUID();
    const otherCampusStaffId = randomUUID();
    const otherTenantStaffId = randomUUID();
    const guardianMembershipId = randomUUID();
    const unrelatedGuardianMembershipId = randomUUID();
    const staffMembershipId = randomUUID();
    const otherClassStaffMembershipId = randomUUID();
    const otherCampusStaffMembershipId = randomUUID();
    const otherTenantStaffMembershipId = randomUUID();
    const studentId = randomUUID();
    const relationshipId = randomUUID();
    const bindingApplicationId = randomUUID();
    let connected = false;
    let api: Awaited<ReturnType<typeof startApi>> | undefined;
    const sessions: Readonly<Record<string, TrustedAuthResult>> = {
      guardian: trustedAuth(guardianId, campusId, tenantId, ["leave:apply", "leave:read"]),
      unrelated: trustedAuth(unrelatedGuardianId, campusId, tenantId, [
        "leave:apply",
        "leave:read",
      ]),
      staff: trustedAuth(staffId, campusId, tenantId, ["leave:review", "leave:read"]),
      otherclass: trustedAuth(otherClassStaffId, campusId, tenantId, ["leave:review"]),
      othercampus: trustedAuth(otherCampusStaffId, otherCampusId, tenantId, ["leave:review"]),
      othertenant: trustedAuth(otherTenantStaffId, otherTenantCampusId, otherTenantId, [
        "leave:review",
      ]),
    };

    try {
      await prisma.$connect();
      connected = true;
      await prisma.tenant.createMany({
        data: [
          { id: tenantId, name: "合成机构", slug: `synthetic-${tenantId}`, status: "ACTIVE" },
          {
            id: otherTenantId,
            name: "隔离机构",
            slug: `synthetic-${otherTenantId}`,
            status: "ACTIVE",
          },
        ],
      });
      await prisma.campus.createMany({
        data: [
          { id: campusId, tenantId, name: "合成校区", status: "ACTIVE" },
          { id: otherCampusId, tenantId, name: "隔离校区", status: "ACTIVE" },
          {
            id: otherTenantCampusId,
            tenantId: otherTenantId,
            name: "隔离机构校区",
            status: "ACTIVE",
          },
        ],
      });
      await prisma.user.createMany({
        data: [
          guardianId,
          unrelatedGuardianId,
          staffId,
          otherClassStaffId,
          otherCampusStaffId,
          otherTenantStaffId,
        ].map((id) => ({ id, status: "ACTIVE" })),
      });
      await prisma.membership.createMany({
        data: [
          { id: guardianMembershipId, tenantId, userId: guardianId, status: "ACTIVE" },
          {
            id: unrelatedGuardianMembershipId,
            tenantId,
            userId: unrelatedGuardianId,
            status: "ACTIVE",
          },
          { id: staffMembershipId, tenantId, userId: staffId, status: "ACTIVE" },
          {
            id: otherClassStaffMembershipId,
            tenantId,
            userId: otherClassStaffId,
            status: "ACTIVE",
          },
          {
            id: otherCampusStaffMembershipId,
            tenantId,
            userId: otherCampusStaffId,
            status: "ACTIVE",
          },
          {
            id: otherTenantStaffMembershipId,
            tenantId: otherTenantId,
            userId: otherTenantStaffId,
            status: "ACTIVE",
          },
        ],
      });
      await prisma.membershipCampus.createMany({
        data: [
          { tenantId, campusId, membershipId: guardianMembershipId },
          { tenantId, campusId, membershipId: unrelatedGuardianMembershipId },
          { tenantId, campusId, membershipId: staffMembershipId },
          { tenantId, campusId, membershipId: otherClassStaffMembershipId },
          { tenantId, campusId: otherCampusId, membershipId: otherCampusStaffMembershipId },
          {
            tenantId: otherTenantId,
            campusId: otherTenantCampusId,
            membershipId: otherTenantStaffMembershipId,
          },
        ],
      });
      await prisma.membershipClass.createMany({
        data: [
          { tenantId, campusId, membershipId: staffMembershipId, classRef: "合成一班" },
          { tenantId, campusId, membershipId: otherClassStaffMembershipId, classRef: "合成二班" },
          {
            tenantId,
            campusId: otherCampusId,
            membershipId: otherCampusStaffMembershipId,
            classRef: "其他校区班",
          },
          {
            tenantId: otherTenantId,
            campusId: otherTenantCampusId,
            membershipId: otherTenantStaffMembershipId,
            classRef: "其他机构班",
          },
        ],
      });
      await prisma.student.create({
        data: {
          id: studentId,
          tenantId,
          campusId,
          classRef: "合成一班",
          status: "ACTIVE",
          displayRef: "模拟学生-请假-01",
        },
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
          reviewedByMembershipId: staffMembershipId,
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
          approvedByMembershipId: staffMembershipId,
          approvedAt: new Date("2026-10-01T00:00:00.000Z"),
        },
      });

      api = await startApi(prisma, sessions);
      const note = "模拟数据：家庭临时安排，\n下午由家长照顾。";
      const noteList = (who: string, role: "parent"|"staff") =>
        requestJson(api!.baseUrl, "/"+role+"/leave-requests", who, "GET", undefined, true, true);
      for (const reason_note of [null, 7, "文".repeat(201), "模拟\u0000文本", "模拟\u202e文本"]) {
        const invalid = await requestJson(api.baseUrl, "/parent/leave-requests", "guardian", "POST", {
          student_id: studentId, start_date: "2026-10-21", end_date: "2026-10-22",
          reason_category: "FAMILY_ARRANGEMENT", reason_note,
        }, true, true);
        assert.equal(invalid.status,400);
      }
      const created = await requestJson(api.baseUrl, "/parent/leave-requests", "guardian", "POST", {
        student_id: studentId,
        start_date: "2026-10-21",
        end_date: "2026-10-22",
        reason_category: "FAMILY_ARRANGEMENT",
        reason_note: "  "+note+"  ",
      }, true, true);
      assert.equal(created.status, 201);
      assert.equal((created.body.data as Record<string, unknown>).reason_note,note);
      for (const [who,role] of [["guardian","parent"],["staff","staff"]] as const) {
        const visible = await noteList(who,role);
        assert.equal((visible.body.data as Array<Record<string,unknown>>)[0]?.reason_note,note);
        const legacy = await requestJson(api.baseUrl,"/"+role+"/leave-requests",who,"GET",undefined,true);
        assert.ok(!("reason_note" in (legacy.body.data as Array<Record<string,unknown>>)[0]!));
      }
      for (const who of ["otherclass","othercampus","othertenant"]) {
        const reply=await noteList(who,"staff");
        assert.deepEqual(reply.body.data,[]);
      }
      const createdData = created.body.data as Record<string, unknown>;
      assert.equal(createdData.status, "SUBMITTED");
      assert.equal(createdData.version, 1);
      assert.equal(createdData.student_display_ref, "模拟学生-请假-01");
      const requestId = createdData.id as string;

      const overlap = await requestJson(api.baseUrl, "/parent/leave-requests", "guardian", "POST", {
        student_id: studentId,
        start_date: "2026-10-22",
        end_date: "2026-10-23",
        reason_category: "TEMPORARY_MATTER",
      });
      assert.equal(overlap.status, 409);

      const unrelated = await requestJson(api.baseUrl, "/parent/leave-requests", "unrelated");
      assert.equal(unrelated.status, 200);
      assert.deepEqual(unrelated.body.data, []);

      const wrongClass = await requestJson(
        api.baseUrl,
        `/staff/leave-requests/${requestId}/review`,
        "otherclass",
        "POST",
        { version: 1, action: "confirm" },
      );
      assert.equal(wrongClass.status, 404);
      const wrongCampus = await requestJson(
        api.baseUrl,
        `/staff/leave-requests/${requestId}/review`,
        "othercampus",
        "POST",
        { version: 1, action: "confirm" },
      );
      assert.equal(wrongCampus.status, 404);
      const wrongTenant = await requestJson(
        api.baseUrl,
        `/staff/leave-requests/${requestId}/review`,
        "othertenant",
        "POST",
        { version: 1, action: "confirm" },
      );
      assert.equal(wrongTenant.status, 404);

      const returned = await requestJson(
        api.baseUrl,
        `/staff/leave-requests/${requestId}/review`,
        "staff",
        "POST",
        { version: 1, action: "return" },
      );
      assert.equal(returned.status, 200);
      assert.equal((returned.body.data as Record<string, unknown>).status, "RETURNED");
      assert.equal((returned.body.data as Record<string, unknown>).version, 2);

      const stale = await requestJson(
        api.baseUrl,
        `/parent/leave-requests/${requestId}/acknowledge`,
        "guardian",
        "POST",
        { version: 1 },
      );
      assert.equal(stale.status, 409);

      const acknowledgedReturned = await requestJson(
        api.baseUrl,
        `/parent/leave-requests/${requestId}/acknowledge`,
        "guardian",
        "POST",
        { version: 2 },
      );
      assert.equal(acknowledgedReturned.status, 200);
      assert.equal((acknowledgedReturned.body.data as Record<string, unknown>).acknowledged, true);
      const resubmitted = await requestJson(
        api.baseUrl,
        `/parent/leave-requests/${requestId}/resubmit`,
        "guardian",
        "POST",
        {
          version: 3,
          start_date: "2026-10-23",
          end_date: "2026-10-24",
          reason_category: "TEMPORARY_MATTER",
          reason_note: "模拟数据：补充后的安排",
        },true,true,
      );
      assert.equal(resubmitted.status, 200);
      assert.equal((resubmitted.body.data as Record<string, unknown>).reason_note,"模拟数据：补充后的安排");
      const current=await noteList("staff","staff");
      assert.equal((current.body.data as Array<Record<string,unknown>>)[0]?.reason_note,"模拟数据：补充后的安排");
      assert.equal((resubmitted.body.data as Record<string, unknown>).status, "SUBMITTED");
      assert.equal((resubmitted.body.data as Record<string, unknown>).acknowledged, false);

      const confirmed = await requestJson(
        api.baseUrl,
        `/staff/leave-requests/${requestId}/review`,
        "staff",
        "POST",
        { version: 4, action: "confirm" },
      );
      assert.equal(confirmed.status, 200);
      assert.equal((confirmed.body.data as Record<string, unknown>).status, "CONFIRMED");
      for (const role of ["staff", "otherclass", "othercampus"]) {
        const history = await requestJson(api.baseUrl, "/staff/leave-requests", role, "GET", undefined, false, false, true);
        assert.equal(history.status, 200);
        const records = history.body.data as { id: string; status: string; actions: string[] }[];
        assert.ok(records.every(row => row.status === "CONFIRMED" && row.actions.length === 0));
        assert.equal(records.some(row => row.id === requestId), role === "staff");
      }
      const approvedHistory = async () => (await requestJson(api!.baseUrl, "/staff/leave-requests", "staff",
        "GET", undefined, false, true, true)).body.data;
      const studentScope = {tenantId_campusId_id: {tenantId, campusId, id: studentId}};
      await prisma.student.update({where: studentScope, data: {status: "ARCHIVED"}});
      assert.deepEqual(await approvedHistory(), []);
      await prisma.student.update({where: studentScope, data: {status: "ACTIVE"}});
      await prisma.$executeRaw`INSERT INTO campus_classes(tenant_id,campus_id,class_ref,status)
        VALUES(${tenantId}::uuid,${campusId}::uuid,'合成一班','ARCHIVED')`;
      try { assert.deepEqual(await approvedHistory(), []); }
      finally {
        await prisma.$executeRaw`DELETE FROM campus_classes WHERE tenant_id=${tenantId}::uuid
          AND campus_id=${campusId}::uuid AND class_ref='合成一班'`;
      }
      assert.equal((await approvedHistory() as unknown[]).length, 1);
      const acknowledged = await requestJson(
        api.baseUrl,
        `/parent/leave-requests/${requestId}/acknowledge`,
        "guardian",
        "POST",
        { version: 5 },
      );
      assert.equal(acknowledged.status, 200);
      assert.equal((acknowledged.body.data as Record<string, unknown>).version, 6);

      const history = await prisma.leaveRequestRevision.findMany({
        where: { tenantId, campusId, leaveRequestId: requestId },
        orderBy: { version: "asc" },
      });
      assert.deepEqual(
        history.map(({ version }) => version),
        [1, 2, 3, 4, 5, 6],
      );
      const parentList = await requestJson(api.baseUrl, "/parent/leave-requests", "guardian");
      assert.equal(parentList.status, 200);
      const parentData = parentList.body.data as readonly Record<string, unknown>[];
      assert.equal(parentData.length, 1);
      assert.equal(parentData[0]?.reason_note,undefined);
      assert.equal(((await noteList("guardian","parent")).body.data as Array<Record<string,unknown>>)[0]?.reason_note,"模拟数据：补充后的安排");
      assert.equal(parentData[0]?.status, "CONFIRMED");
      assert.equal("guardian_relationship_id" in (parentData[0] ?? {}), false);
      assert.equal("requester_user_id" in (parentData[0] ?? {}), false);

      assert.equal("start_time" in (parentData[0] ?? {}), false);
      assert.ok(history.every((entry) => entry.startTime === null && entry.endTime === null));
      const url = api.baseUrl;
      const parent = "/parent/leave-requests";
      const timed = {
        student_id: studentId, start_date: "2026-10-25", end_date: "2026-10-25",
        start_time: "08:15", end_time: "11:35", reason_category: "TEMPORARY_MATTER",
      };
      const submit = (change: object) => requestJson(url, parent, "guardian", "POST", { ...timed, ...change });
      for (const invalid of [
        { start_time: "8:15" }, { end_time: "24:00" }, { end_time: undefined }, { start_time: null },
        { end_time: "08:15" }, { end_time: "08:00" }, { end_date: "2026-10-26" },
        { start_time: "08:15", tenant_id: tenantId },
      ]) assert.equal((await submit(invalid)).status, 400);
      const attempts = await Promise.all([submit({}), submit({ start_time: "10:00" })]);
      assert.deepEqual(attempts.map(({ status }) => status).sort(), [201, 409]);
      const first = attempts.find((item) => item.status === 201)!.body.data as Record<string, unknown>;
      assert.equal(first.end_time, "11:35");
      const id = String(first.id);
      const legacyItem = async (role: "guardian" | "staff") => {
        const path = role === "guardian" ? parent : "/staff/leave-requests";
        const result = await requestJson(url, path, role);
        assert.equal(result.status, 200);
        const rows = result.body.data as Record<string, unknown>[];
        const row = rows.find((entry) => entry.id === id);
        assert.ok(row);
        assert.equal("start_time" in row || "end_time" in row, false);
        assert.equal(row.student_display_ref, "时段假 " + String(first.start_time) + "–11:35 · 模拟学生-请假-01");
        assert.equal(row.student_id, studentId);
        return row;
      };
      const oldStaff = await legacyItem("staff");
      assert.equal(oldStaff.class_ref, "合成一班");
      assert.equal(oldStaff.status, "SUBMITTED");
      assert.deepEqual(oldStaff.actions, ["confirm", "return"]);
      assert.deepEqual(Object.keys(oldStaff).sort(), [...Object.keys(parentData[0]!), "class_ref"].sort());
      const modernStaff = await requestJson(url, "/staff/leave-requests", "staff", "GET", undefined, true);
      const modern = (modernStaff.body.data as Record<string, unknown>[]).find((entry) => entry.id === id);
      assert.equal(modern?.student_display_ref, first.student_display_ref);
      assert.equal(modern?.start_time, first.start_time);
      const review = (action: string, version: number, actor = "staff", intervals = false) =>
        requestJson(url, "/staff/leave-requests/" + id + "/review", actor, "POST", { version, action }, intervals);
      for (const actor of ["otherclass", "othercampus", "othertenant"])
        assert.equal((await review("confirm", 1, actor)).status, 404);
      const adjacent = await submit({ start_time: "11:35", end_time: "13:00" });
      assert.equal(adjacent.status, 201);
      assert.equal((await submit({ start_time: undefined, end_time: undefined })).status, 409);
      const returnedLegacy = await review("return", 1);
      assert.equal(returnedLegacy.status, 200);
      const oldParent = await legacyItem("guardian");
      assert.equal(oldParent.status, "RETURNED");
      assert.deepEqual(Object.keys(oldParent).sort(), Object.keys(parentData[0]!).sort());
      assert.deepEqual(oldParent.actions, ["withdraw", "acknowledge"]);
      assert.deepEqual(returnedLegacy.body.data, { ...oldParent, class_ref: "合成一班", actions: [] });
      // A legacy client must never accidentally turn a returned interval into a full day.
      assert.equal((await requestJson(url, parent + "/" + id + "/resubmit", "guardian", "POST", {
        version: 2, start_date: "2026-10-27", end_date: "2026-10-27", reason_category: timed.reason_category,
      })).status, 409);
      const resubmit = (end: string) => requestJson(url, parent + "/" + id + "/resubmit", "guardian", "POST", {
        version: 2, start_date: timed.start_date, end_date: timed.end_date, reason_category: timed.reason_category,
        start_time: "08:00", end_time: end,
      });
      assert.equal((await resubmit("11:36")).status, 409);
      assert.equal((await resubmit("11:00")).status, 200);
      const reviewed = await review("confirm", 3, "staff", true);
      assert.equal(reviewed.status, 200);
      assert.equal((reviewed.body.data as Record<string, unknown>).start_time, "08:00");
      const revised = await prisma.leaveRequestRevision.findMany({
        where: { tenantId, campusId, leaveRequestId: id }, orderBy: { version: "asc" },
      });
      assert.deepEqual(revised.map((entry) => entry.endTime), ["11:35", "11:35", "11:00", "11:00"]);
      const times = (await requestJson(url, parent, "guardian", "GET", undefined, true)).body.data as Record<string, unknown>[];
      assert.equal(times.find((entry) => entry.id === id)?.end_time, "11:00");
      await assert.rejects(prisma.leaveRequest.updateMany({
        where: { tenantId, campusId, id }, data: { endTime: null },
      }));
      const secondId = String((adjacent.body.data as Record<string, unknown>).id);
      assert.equal((await requestJson(url, "/staff/leave-requests/" + secondId + "/review", "staff", "POST", {
        version: 1, action: "return",
      })).status, 200);
      const second = parent + "/" + secondId;
      assert.equal((await requestJson(url, second + "/acknowledge", "guardian", "POST", { version: 2 })).status, 200);
      const withdrawn = await requestJson(url, second + "/withdraw", "guardian", "POST", { version: 3 });
      assert.equal(withdrawn.status, 200);
      assert.equal((withdrawn.body.data as Record<string, unknown>).acknowledged, false);
      const oldWithdrawal = withdrawn.body.data as Record<string, unknown>;
      assert.equal(oldWithdrawal.student_display_ref, "时段假 11:35–13:00 · 模拟学生-请假-01");
      assert.deepEqual(Object.keys(oldWithdrawal).sort(), Object.keys(parentData[0]!).sort());
      const third = await submit({ start_time: "14:00", end_time: "15:00" });
      assert.equal(third.status, 201);
      const thirdId = String((third.body.data as Record<string, unknown>).id);
      const oldApproval = await requestJson(url, "/staff/leave-requests/" + thirdId + "/review", "staff", "POST", {
        version: 1, action: "confirm",
      });
      assert.equal(oldApproval.status, 200);
      assert.equal((oldApproval.body.data as Record<string, unknown>).student_display_ref,
        "时段假 14:00–15:00 · 模拟学生-请假-01");
      const confirmedInterval = await prisma.leaveRequest.findFirstOrThrow({
        where: { tenantId, campusId, id: thirdId },
        select: { status: true, startTime: true, endTime: true },
      });
      assert.deepEqual(confirmedInterval, { status: "CONFIRMED", startTime: "14:00", endTime: "15:00" });

      await prisma.guardianRelationship.update({
        where: { tenantId_campusId_id: { tenantId, campusId, id: relationshipId } },
        data: { status: "RELEASED", releasedAt: new Date() },
      });
      const revokedParentList = await requestJson(
        api.baseUrl,
        "/parent/leave-requests",
        "guardian",
      );
      assert.equal(revokedParentList.status, 200);
      assert.deepEqual(revokedParentList.body.data, []);
    } finally {
      if (api !== undefined) await api.close();
      if (connected) {
        await prisma.leaveRequestRevision.deleteMany({ where: { tenantId } });
        await prisma.leaveRequest.deleteMany({ where: { tenantId } });
        await prisma.guardianRelationship.deleteMany({ where: { tenantId } });
        await prisma.bindingApplication.deleteMany({ where: { tenantId } });
        await prisma.student.deleteMany({ where: { tenantId } });
        await prisma.membershipClass.deleteMany({
          where: { tenantId: { in: [tenantId, otherTenantId] } },
        });
        await prisma.membershipCampus.deleteMany({
          where: { tenantId: { in: [tenantId, otherTenantId] } },
        });
        await prisma.membership.deleteMany({
          where: { tenantId: { in: [tenantId, otherTenantId] } },
        });
        await prisma.user.deleteMany({
          where: {
            id: {
              in: [
                guardianId,
                unrelatedGuardianId,
                staffId,
                otherClassStaffId,
                otherCampusStaffId,
                otherTenantStaffId,
              ],
            },
          },
        });
        await prisma.campus.deleteMany({ where: { tenantId: { in: [tenantId, otherTenantId] } } });
        await prisma.tenant.deleteMany({ where: { id: { in: [tenantId, otherTenantId] } } });
        await prisma.$disconnect();
      }
    }
  },
);
