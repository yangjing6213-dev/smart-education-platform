import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { createApiApp } from "../src/nest/api-app.js";
import type { TrustedAuthResult } from "@student-care/auth";
import type { IdentityCapability } from "@student-care/contracts";
import type { AddressInfo } from "node:net";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import {
  TeacherAttendanceService,
  type TeacherAttendanceContext,
} from "../src/modules/teacher-attendance/service.js";
import type { AdminAttendanceView, StaffAttendanceView } from "@student-care/contracts";
import { project, type Snapshot } from "../src/modules/teacher-attendance/projection.js";
import {
  checkLocation,
  summarize,
  statusAt,
  businessDate,
  intervalContains,
} from "../src/modules/teacher-attendance/rules.js";
import type {
  AttendanceDay,
  AttendanceSlotRecord,
  AttendanceSlotDefinition,
} from "@student-care/contracts";
const definition: AttendanceSlotDefinition = {
  slot: "AM_IN",
  enabled: true,
  target: "08:30",
  open: "07:30",
  close: "10:00",
  grace: 5,
};
test("all configured radii and the legacy 200 metre default use unrounded distance", () => {
  const now = new Date("2026-12-08T00:30:00Z");
  for (const radius of [50, 100, 200, undefined] as const) {
    const limit = radius ?? 200;
    const center = { latitude: 0, longitude: 0, ...(radius === undefined ? {} : { radius_m: radius }) };
    for (const distance of [limit - 1, limit, limit + 0.1]) {
      const latitude = ((distance / 6371008.8) * 180) / Math.PI;
      const input = { latitude, longitude: 0, accuracy: 50, located_at: now.toISOString() };
      if (distance > limit) assert.throws(() => checkLocation(input, center, now), /OUTSIDE_RADIUS/);
      else assert.ok(Math.abs(checkLocation(input, center, now) - distance) < 1e-9);
    }
  }
});
test("location accuracy and freshness are checked independently of distance", () => {
  const now = new Date("2026-12-08T00:30:00Z");
  assert.throws(
    () =>
      checkLocation(
        { latitude: 0, longitude: 0, accuracy: 51, located_at: now.toISOString() },
        { latitude: 0, longitude: 0 },
        now,
      ),
    /LOCATION_ACCURACY/,
  );
  assert.throws(
    () =>
      checkLocation(
        { latitude: 0, longitude: 0, accuracy: 5, located_at: "2026-12-07T18:00:00Z" },
        { latitude: 0, longitude: 0 },
        now,
      ),
    /LOCATION_STALE/,
  );
});
test("server uses China business date and inclusive minute boundaries", () => {
  assert.equal(businessDate(new Date("2026-12-31T17:00:00Z")), "2027-01-01");
  assert.equal(intervalContains(definition, "10:00"), true);
  assert.equal(statusAt(definition, "08:35"), "NORMAL");
  assert.equal(statusAt(definition, "08:36"), "LATE");
  assert.equal(statusAt({ ...definition, slot: "PM_OUT", target: "18:00" }, "17:54"), "EARLY");
});
test("monthly counts deduplicate days across campuses and distinguish manual facts", () => {
  function slot(
    code: AttendanceSlotRecord["status"],
    source: AttendanceSlotRecord["source"],
  ): AttendanceSlotRecord {
    return {
      ...definition,
      campus_id: "a",
      campus_name: "模拟校区",
      status: code,
      actual_time: source ? "08:35" : null,
      source,
      can_correct: false,
    };
  }
  const row: AttendanceDay = {
    date: "2026-12-08",
    teacher_id: "x",
    teacher_name: "模拟老师",
    slots: [slot("LATE", "WEB"), slot("MISSING", null)],
  };
  const days = [
    row,
    { ...row, slots: [slot("EARLY", "MANUAL")] },
    { ...row, date: "2026-12-09", slots: [slot("PENDING", null)] },
  ];
  assert.deepEqual(summarize(days, "2026-12-08"), {
    scheduled_days: 2,
    due_days: 1,
    punched_days: 1,
    onsite_days: 1,
    complete_days: 0,
    abnormal_days: 1,
    late_count: 1,
    early_count: 1,
    missing_count: 1,
    manual_count: 1,
  });
});

const connection = process.env.TEST_TEACHER_ATTENDANCE_DATABASE_URL;
test("different campus windows preserve an in-progress transfer even when neither campus owned its window opening", () => {
  const date = "2031-06-05",
    month = date.slice(0, 7),
    switched = new Date(date + "T09:00:00+08:00"),
    now = new Date(date + "T09:35:00+08:00");
  const base = { teacher_id: "teacher", name: "模拟老师", start_date: date, user_status: "ACTIVE" };
  const data: Snapshot = {
    assignments: [
      {
        ...base,
        campus_id: "A",
        campus_name: "模拟甲",
        from_at: new Date("2031-01-01T00:00:00Z"),
        until_at: switched,
      },
      { ...base, campus_id: "B", campus_name: "模拟乙", from_at: switched, until_at: null },
    ],
    rules: [
      {
        id: "A",
        campus_id: "A",
        payload: {
          effective_date: date,
          point_name: "模拟甲",
          latitude: 0,
          longitude: 0,
          accuracy: 1,
          weekdays: [1, 2, 3, 4, 5, 6, 7],
          slots: [{ ...definition, open: "09:30", target: "10:00", close: "11:00" }],
        },
      },
      {
        id: "B",
        campus_id: "B",
        payload: {
          effective_date: date,
          point_name: "模拟乙",
          latitude: 0,
          longitude: 0,
          accuracy: 1,
          weekdays: [1, 2, 3, 4, 5, 6, 7],
          slots: [{ ...definition, open: "08:00", target: "09:00", close: "10:00" }],
        },
      },
    ],
    exceptions: [],
    events: [],
    facts: [],
    corrections: [],
  };
  const rows = project(data, month, now).days.find((d) => d.date === date)?.slots ?? [];
  assert.deepEqual(
    rows.map((s) => [s.campus_id, s.slot, s.status, s.can_correct]),
    [["B", "AM_IN", "REVIEW", true]],
  );
  assert.equal(
    project({ ...data, assignments: data.assignments.slice(1) }, month, now).days.find(
      (d) => d.date === date,
    ),
    undefined,
  );
  data.facts.push({
    campus_id: "A",
    campus_name: "模拟甲",
    date,
    teacher_id: "teacher",
    teacher_name: "模拟老师",
    rule_id: "A",
    definition,
    original_at: new Date(date + "T08:30:00+08:00"),
    source: "MINI",
  });
  assert.deepEqual(
    project(data, month, now)
      .days.find((d) => d.date === date)
      ?.slots.map((s) => [s.campus_id, s.status]),
    [["A", "NORMAL"]],
  );
});
test("a day awaiting ownership review does not count as late, early or missing", () => {
  const day: AttendanceDay = {
    teacher_id: "teacher",
    teacher_name: "模拟老师",
    date: "2031-06-05",
    slots: [
      {
        ...definition,
        campus_id: "B",
        campus_name: "模拟乙",
        status: "REVIEW",
        source: null,
        actual_time: null,
        can_correct: true,
      },
    ],
  };
  const summary = summarize([day], day.date);
  assert.equal(summary.abnormal_days, 0);
  assert.equal(summary.missing_count, 0);
  assert.equal(summary.scheduled_days, 1);
});
test(
  "synthetic PostgreSQL: transfer, concurrent clock-in, correction, monthly rollup, scope and exceptions",
  { skip: !connection, timeout: 90000 },
  async (t) => {
    const url = new URL(connection!);
    assert.ok(
      ["localhost", "127.0.0.1"].includes(url.hostname) &&
        url.port === "56549" &&
        url.pathname === "/teacher_attendance_test",
    );
    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: connection! }) });
    const tenant = randomUUID(),
      a = randomUUID(),
      b = randomUUID(),
      teacher = randomUUID(),
      manager = randomUUID(),
      other = randomUUID(),
      guardian = randomUUID();
    const member = randomUUID(),
      memberB = randomUUID(),
      adminMember = randomUUID(),
      otherMember = randomUUID(),
      parentMember = randomUUID();
    const early = new Date("2026-01-01T00:00:00Z");
    const date = "2031-06-05",
      month = "2031-06";
    let clock = new Date("2031-06-01T00:00:00Z");
    const service = new TeacherAttendanceService(db, () => clock);
    function identity(
      actor: string,
      campus: string,
      capabilities: IdentityCapability[],
    ): TrustedAuthResult {
      return {
        trusted: true,
        session: {
          trusted: true,
          status: "ACTIVE",
          actor_id: actor,
          expires_at: "2099-01-01T00:00:00Z",
        },
        identity: { actor_id: actor, display_name: "模拟考勤身份" },
        memberships: [{ tenant_id: tenant, campus_ids: [campus], status: "ACTIVE", capabilities }],
      };
    }
    const identities: Record<string, TrustedAuthResult> = {
      teacher: identity(teacher, a, ["task:read"]),
      administrator: identity(manager, a, ["memberships:manage"]),
      parent: identity(guardian, a, ["binding:read"]),
    };
    const app = await createApiApp({
      teacherAttendance: service,
      getTrustedAuthResult: async (r) => identities[String(r.headers.authorization ?? "")],
    });
    await app.listen(0, "127.0.0.1");
    t.after(() => app.close());
    const origin = "http://127.0.0.1:" + (app.getHttpServer().address() as AddressInfo).port;
    const http = (path: string, token: string, body?: unknown) =>
      fetch(origin + path, {
        method: body === undefined ? "GET" : "POST",
        headers: { authorization: token, "content-type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    const managerA: TeacherAttendanceContext = { tenant, campus: a, actor: manager, manager: true };
    const managerB = { ...managerA, campus: b },
      staffA = { tenant, campus: a, actor: teacher, manager: false },
      staffB = { ...staffA, campus: b };
    const restricted = { ...managerB, actor: other };
    function punch(source: "WEB" | "MINI", slot: "AM_IN" | "PM_IN" = "AM_IN") {
      return {
        date,
        slot,
        source,
        latitude: 0,
        longitude: 0,
        accuracy: 10,
        located_at: clock.toISOString(),
      };
    }
    const rule = {
      effective_date: date,
      point_name: "模拟考勤点",
      latitude: 0,
      longitude: 0,
      accuracy: 10,
      weekdays: [1, 2, 3, 4, 5, 6, 7],
      slots: [
        definition,
        { ...definition, slot: "AM_OUT", open: "11:15", target: "12:00", close: "12:45" },
        { ...definition, slot: "PM_IN", open: "13:00", target: "14:00", close: "15:30" },
        { ...definition, slot: "PM_OUT", open: "17:00", target: "18:00", close: "20:00" },
      ],
    };
    try {
      await db.tenant.create({
        data: {
          id: tenant,
          name: "模拟教师考勤机构",
          slug: "attendance-test-" + tenant,
          status: "ACTIVE",
        },
      });
      await db.campus.createMany({
        data: [a, b].map((id, i) => ({
          tenantId: tenant,
          id,
          name: "模拟校区" + i,
          status: "ACTIVE",
        })),
      });
      await db.user.createMany({
        data: [teacher, manager, other, guardian].map((id) => ({ id, status: "ACTIVE" })),
      });
      const ids = [member, adminMember, otherMember, parentMember],
        users = [teacher, manager, other, guardian],
        roles = ["STAFF", "INSTITUTION_ADMIN", "INSTITUTION_ADMIN", "GUARDIAN"];
      await db.membership.createMany({
        data: ids.map((id, i) => ({
          id,
          tenantId: tenant,
          userId: users[i]!,
          role: roles[i]!,
          status: "ACTIVE",
          createdAt: early,
        })),
      });
      await db.membershipCampus.createMany({
        data: [
          [member, a],
          [adminMember, a],
          [adminMember, b],
          [otherMember, b],
          [parentMember, a],
        ].map((pair) => ({
          tenantId: tenant,
          membershipId: pair[0]!,
          campusId: pair[1]!,
          createdAt: early,
        })),
      });
      await assert.rejects(
        service.write(managerA, "rules", { ...rule, radius_m: 150 }),
        /INVALID_INPUT/,
      );
      await service.write(managerA, "rules", { ...rule, radius_m: 50 });
      await service.write(managerA, "rules", {
        ...rule,
        radius_m: 200,
        effective_date: "2031-06-07",
      });
      await service.write(managerB, "rules", {
        ...rule,
        radius_m: 100,
        slots: rule.slots.map((s) => (s.slot === "AM_OUT" ? { ...s, open: "11:50" } : s)),
      });
      const editDay = "2031-06-10";
      const competing = await Promise.allSettled([100, 100].map(radius_m =>
        service.write(managerA, "rules", { ...rule, effective_date: editDay, radius_m })));
      assert.equal(competing.filter(r => r.status === "fulfilled").length, 1);
      const rejected = competing.find(r => r.status === "rejected");
      assert.match(String(rejected?.reason), /CONFLICT/u);
      await assert.rejects(service.write(managerA, "rules", { ...rule, effective_date: editDay, radius_m: 50 }), /CONFLICT/u);
      const listRules = async () => ((await service.read(managerA, month)) as AdminAttendanceView).rules;
      const initial = (await listRules()).find(row => row.effective_date === editDay)!;
      const update = { action: "EDIT", rule_id: initial.id, rule: { ...rule, effective_date: editDay, radius_m: 50 } };
      await assert.rejects(service.write(managerB, "rules", update), /CONFLICT/);
      await service.write(managerA, "rules", update);
      const edited = (await listRules()).find(row => row.effective_date === editDay)!;
      assert.equal(edited.radius_m, 50);
      assert.notEqual(edited.id, initial.id);
      await assert.rejects(service.write(managerA, "rules", update), /CONFLICT/);
      await service.write(managerA, "rules", { action: "DISABLE", rule_id: edited.id });
      const disabled = (await listRules()).find(row => row.effective_date === editDay)!;
      assert.equal(disabled.enabled, false);
      await service.write(managerA, "rules", { action: "DELETE", rule_id: disabled.id });
      assert.equal((await listRules()).some(row => row.effective_date === editDay), false);
      // An active teacher is scheduled before an explicit enrollment is entered.
      const scheduled = (await service.read(staffA, month)) as StaffAttendanceView;
      assert.ok(scheduled.days.find(row => row.date === date)?.slots.some(slot => slot.status !== "EXEMPT"));
      const scheduleDate = "2031-06-12";
      const schedule = (mode: "WORK" | "REST" | "DEFAULT", revision: string | null) => ({
        action: "SAVE_SCHEDULE", campus_id: a, teacher_id: teacher, month,
        changes: [{ date: scheduleDate, mode, revision }],
      });
      await assert.rejects(service.write(managerB, "exception", schedule("REST", null)), /CONFLICT/);
      await assert.rejects(service.write(staffA, "exception", schedule("REST", null)), /FORBIDDEN_SCOPE/);
      await service.write(managerA, "exception", schedule("REST", null));
      const rested = (await service.read(managerA, month)) as AdminAttendanceView;
      assert.ok(rested.days.find(row => row.date === scheduleDate)?.slots.every(slot => slot.status === "EXEMPT"));
      const revision = rested.exceptions.find(row => row.date === scheduleDate && row.teacher_id === teacher)?.revision;
      assert.ok(revision);
      await assert.rejects(service.write(managerA, "exception", schedule("WORK", null)), /CONFLICT/);
      await service.write(managerA, "exception", schedule("DEFAULT", revision));
      const defaultSchedule = (await service.read(staffA, month)) as StaffAttendanceView;
      assert.ok(defaultSchedule.days.find(row => row.date === scheduleDate)?.slots.some(slot => slot.status !== "EXEMPT"));
      await service.write(managerA, "enroll", { teacher_id: teacher, start_date: date });
      await assert.rejects(service.write(managerA, "exception", {
        date: "2031-06-06",
        teacher_id: null,
        slots: [],
        reason: "模拟校区休息日",
      }), /INVALID_INPUT/);
      // Already saved exceptions must still apply to historical attendance.
      await db.$executeRaw`INSERT INTO teacher_attendance_exceptions(tenant_id,campus_id,teacher_id,day,slots,reason,actor_id)
        VALUES(${tenant}::uuid,${a}::uuid,NULL,'2031-06-06','[]'::jsonb,'模拟历史休息日',${managerA.actor}::uuid)`;
      await assert.rejects(service.read({ ...staffA, actor: guardian }, month), /FORBIDDEN_SCOPE/);
      await assert.rejects(service.read({ ...restricted, campus: a }, month), /FORBIDDEN_SCOPE/);
      const pre = (await service.read(staffA, month)) as StaffAttendanceView;
      assert.ok(pre.days.every((d) => d.date >= date));
      assert.equal(pre.summary.missing_count, 0);
      assert.equal(
        pre.days.find((d) => d.date === "2031-06-06")?.slots.every((s) => s.status === "EXEMPT"),
        true,
      );
      clock = new Date(date + "T08:38:00+08:00");
      const staffPath = "/staff/teacher-attendance?month=" + month;
      const live = await http(staffPath, "teacher");
      assert.equal(live.status, 200);
      assert.equal(live.headers.get("cache-control"), "private, no-store");
      const liveData = (await live.json()) as { data: StaffAttendanceView };
      assert.equal(liveData.data.current_slot, "AM_IN");
      assert.equal(liveData.data.radius_m, 50);
      assert.equal((await http(staffPath, "")).status, 401);
      assert.equal((await http(staffPath, "parent")).status, 403);
      assert.equal((await http("/admin/teacher-attendance?month=" + month, "teacher")).status, 403);
      const bad = await http("/staff/teacher-attendance/punch", "teacher", {
        ...punch("WEB"),
        accuracy: 90,
      });
      assert.equal(bad.status, 400);
      assert.equal(
        ((await bad.json()) as { error: { code: string } }).error.code,
        "LOCATION_ACCURACY",
      );
      const outside = await http("/staff/teacher-attendance/punch", "teacher", {
        ...punch("MINI"),
        latitude: ((75 / 6371008.8) * 180) / Math.PI,
      });
      assert.equal(outside.status, 422);
      const outsideResult = (await outside.json()) as { error: unknown };
      assert.deepEqual(outsideResult.error, {
        code: "OUTSIDE_RADIUS",
        message: "当前位置已超出校区 50 米打卡范围。",
        distance_m: 75,
        radius_m: 50,
      });
      await assert.rejects(
        service.write(staffA, "punch", { ...punch("WEB"), latitude: 1 }),
        /OUTSIDE_RADIUS/,
      );
      const [web, mini] = await Promise.all([
        http("/staff/teacher-attendance/punch", "teacher", punch("WEB")),
        http("/staff/teacher-attendance/punch", "teacher", punch("MINI")),
      ]);
      assert.equal(web.status, 201);
      assert.equal(mini.status, 201);
      assert.deepEqual(await web.json(), { data: { saved: true } });
      const leaves = "/staff/teacher-attendance/leaves";
      const queue = "/admin/teacher-attendance/leaves";
      const leave = { start_at: date + "T08:00", end_at: date + "T09:00", reason: "模拟事假" };
      const decision = { decision: "APPROVED", reason: "模拟同意" };
      assert.equal((await http(leaves, "parent")).status, 403);
      assert.equal((await http(queue, "teacher")).status, 403);
      assert.equal((await http(leaves + "?scope=all", "teacher")).status, 400);
      assert.equal((await http(leaves, "teacher", { ...leave, teacher_id: manager })).status, 400);
      assert.equal((await http(leaves, "teacher", { ...leave, start_at: leave.end_at })).status, 400);
      const requests = await Promise.all([http(leaves, "teacher", leave), http(leaves, "teacher", leave)]);
      assert.deepEqual(requests.map(x => x.status).sort(), [201, 409]);
      const pending = await service.listLeaves(managerA);
      assert.equal(pending.leaves[0]?.can_review, true);
      assert.deepEqual((await service.listLeaves(managerB)).leaves, []);
      const leaveId = pending.leaves[0]!.id;
      await assert.rejects(service.write(managerB, "leaveReview", decision, leaveId), /CONFLICT/);
      const reviewPath = queue + "/" + leaveId + "/review";
      assert.equal((await http(reviewPath, "teacher", decision)).status, 403);
      assert.equal((await http(reviewPath, "administrator", decision)).status, 201);
      assert.equal((await http(reviewPath, "administrator", decision)).status, 409);
      const approved = (await service.listLeaves(staffA)).leaves[0]!;
      assert.equal(approved.review_reason, decision.reason);
      assert.equal(approved.status, "APPROVED");
      assert.equal(approved.can_review, false);
      assert.equal((await http(leaves, "teacher", leave)).status, 409);
      const next = { ...leave, start_at: "2031-06-09T08:31", end_at: "2031-06-09T12:00" };
      await service.write(staffA, "leave", next);
      const futureId = (await service.listLeaves(managerA)).leaves[0]!.id;
      await service.write(managerA, "leaveReview", { ...decision, decision: "RETURNED" }, futureId);
      assert.equal((await service.listLeaves(staffA)).leaves.find(x => x.id === futureId)?.status, "RETURNED");
      await service.write(staffA, "leave", next);
      await service.write(managerA, "leaveReview", decision, (await service.listLeaves(managerA)).leaves[0]!.id);
      const readA = (await service.read(staffA, month)) as StaffAttendanceView;
      const dayOff = readA.days.find(day => day.date === "2031-06-09")!;
      assert.deepEqual(dayOff.slots.map(x => x.status), ["PENDING", "EXEMPT", "PENDING", "PENDING"]);
      assert.equal(dayOff.slots[1]?.can_correct, false);
      await service.write(staffA, "leave", { ...next, start_at: next.end_at, end_at: "2031-06-09T12:45" });
      await assert.rejects(service.write(staffA, "leave", { ...next, start_at: "2031-06-09T11:59" }), /LEAVE_CONFLICT/);
      assert.equal(readA.days.find(day => day.date === date)?.slots[0]?.status, "LATE");
      assert.equal(readA.summary.punched_days, 1);
      assert.equal(readA.summary.late_count, 1);
      assert.equal(readA.summary.missing_count, 0);
      const rows = await db.$queryRaw<
        { n: number }[]
      >`SELECT count(*)::int AS n FROM teacher_attendance_facts WHERE tenant_id=${tenant}::uuid`;
      assert.equal(rows[0]?.n, 1);
      clock = new Date(date + "T11:45:00+08:00");
      await db.membership.update({
        where: { tenantId_id: { tenantId: tenant, id: member } },
        data: { status: "REVOKED", updatedAt: clock },
      });
      await db.membership.create({
        data: {
          id: memberB,
          tenantId: tenant,
          userId: teacher,
          role: "STAFF",
          status: "ACTIVE",
          createdAt: clock,
        },
      });
      await db.membershipCampus.create({
        data: { tenantId: tenant, membershipId: memberB, campusId: b, createdAt: clock },
      });
      await assert.rejects(service.read(staffA, month), /FORBIDDEN_SCOPE/);
      assert.equal(
        (await service.read(staffB, month)).days
          .find((d) => d.date === date)
          ?.slots.find((s) => s.slot === "AM_OUT")?.status,
        "REVIEW",
      );
      clock = new Date(date + "T14:00:00+08:00");
      await service.write(staffB, "punch", punch("WEB", "PM_IN"));
      await service.write(staffB, "correct", {
        date,
        slot: "AM_OUT",
        actual_time: "12:00",
        reason: "模拟调校交接补卡",
      });
      const old = (await service.read(managerA, month)) as AdminAttendanceView,
        id = old.corrections[0]!.id;
      await assert.rejects(
        service.write(staffB, "correct", {
          date,
          slot: "AM_OUT",
          actual_time: "12:01",
          reason: "模拟重复",
        }),
        /ALREADY_PENDING/,
      );
      await assert.rejects(
        service.write(restricted, "review", { decision: "APPROVED", reason: "模拟跨校复核" }, id),
        /CONFLICT/,
      );
      await service.write(
        managerA,
        "review",
        { decision: "RETURNED", reason: "模拟核对后请补充" },
        id,
      );
      await service.write(staffB, "correct", {
        date,
        slot: "AM_OUT",
        actual_time: "12:01",
        reason: "模拟补充交接说明",
      });
      const id2 = (await service.read(managerA, month)).corrections.find(
        (c) => c.status === "PENDING",
      )!.id;
      await service.write(
        managerA,
        "review",
        { decision: "APPROVED", reason: "模拟复核通过" },
        id2,
      );
      const aggregate = (await service.read(managerB, month, true)) as AdminAttendanceView;
      assert.equal(aggregate.summary.punched_days, 1);
      assert.equal(aggregate.summary.manual_count, 1);
      assert.equal(aggregate.campus_reports.length, 2);
      assert.equal(
        aggregate.campus_reports.reduce((sum, x) => sum + x.summary.punched_days, 0),
        2,
      );
      const onlyB = (await service.read(restricted, month, true)) as AdminAttendanceView;
      assert.deepEqual(onlyB.rules.map((x) => x.radius_m), [100]);
      assert.equal(
        onlyB.days.find((d) => d.date === date)?.slots.some((s) => s.slot === "AM_OUT"),
        false,
      );
      const narrowed = (await service.read(
        { ...managerA, allowedCampuses: [a] },
        month,
        true,
      )) as AdminAttendanceView;
      assert.deepEqual(
        narrowed.campus_reports.map((s) => s.campus_id),
        [a],
      );
      assert.equal(onlyB.campus_reports.length, 1);
      assert.equal(onlyB.summary.manual_count, 0);
      const own = (await service.read(staffB, month)) as StaffAttendanceView;
      assert.equal(own.radius_m, 100);
      assert.equal(own.summary.manual_count, 1);
      assert.equal(own.corrections.length, 2);
      assert.equal(JSON.stringify(own).includes("latitude"), false);
      const original = own.days.find((d) => d.date === date)?.slots.find((s) => s.slot === "AM_IN");
      assert.equal(original?.onsite_time, "08:38");
      await service.write(managerB, "rules", {
        ...rule,
        effective_date: "2031-06-06",
        enabled: false,
      });
      const paused = (await service.read(staffB, month)) as StaffAttendanceView;
      assert.equal(
        paused.days.some((d) => d.date > date),
        false,
      );
      assert.equal(paused.summary.punched_days, 1);
      await service.write(managerB, "rules", {
        ...rule,
        effective_date: "2031-06-08",
        enabled: true,
      });
      const resumed = await service.read(staffB, month);
      assert.ok(resumed.days.some((d) => d.date === "2031-06-08"));
      assert.ok(!resumed.days.some((d) => d.date === "2031-06-07"));
      await db.membership.update({
        where: { tenantId_id: { tenantId: tenant, id: memberB } },
        data: { status: "REVOKED", updatedAt: clock },
      });
      const switched = randomUUID();
      await db.membership.create({
        data: {
          id: switched,
          tenantId: tenant,
          userId: teacher,
          role: "GUARDIAN",
          status: "ACTIVE",
          createdAt: clock,
        },
      });
      await db.membershipCampus.create({
        data: { tenantId: tenant, membershipId: switched, campusId: b, createdAt: clock },
      });
      identities.teacher = identity(teacher, b, ["task:read"]);
      assert.equal((await http(staffPath, "teacher")).status, 403);
      const audit = await http("/admin/teacher-attendance?month=" + month, "administrator");
      assert.equal(audit.status, 200);
      assert.equal(
        ((await audit.json()) as { data: AdminAttendanceView }).data.summary.manual_count,
        1,
      );
    } finally {
      await db.$transaction(async (tx) => {
        await tx.$executeRaw`DELETE FROM teacher_leave_requests WHERE tenant_id=${tenant}::uuid`;
        await tx.$executeRaw`DELETE FROM teacher_attendance_corrections WHERE tenant_id=${tenant}::uuid`;
        await tx.$executeRaw`DELETE FROM teacher_attendance_facts WHERE tenant_id=${tenant}::uuid`;
        await tx.$executeRaw`DELETE FROM teacher_attendance_exceptions WHERE tenant_id=${tenant}::uuid`;
        await tx.$executeRaw`DELETE FROM teacher_attendance_enrollments WHERE tenant_id=${tenant}::uuid`;
        await tx.$executeRaw`DELETE FROM teacher_attendance_rules WHERE tenant_id=${tenant}::uuid`;
        await tx.membershipCampus.deleteMany({ where: { tenantId: tenant } });
        await tx.membership.deleteMany({ where: { tenantId: tenant } });
        await tx.campus.deleteMany({ where: { tenantId: tenant } });
        await tx.tenant.deleteMany({ where: { id: tenant } });
        await tx.user.deleteMany({ where: { id: { in: [teacher, manager, other, guardian] } } });
      });
      await db.$disconnect();
    }
  },
);
