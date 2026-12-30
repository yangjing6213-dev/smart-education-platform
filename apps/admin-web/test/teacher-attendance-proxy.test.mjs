/* global Request, Response, URL */
import assert from "node:assert/strict";
import test from "node:test";
import { ADMIN_NAV_GROUPS, ADMIN_ROUTES } from "../src/app/admin-routes.ts";
import { fixtureFetch } from "../../../tests/e2e/helpers/website-role-fixture.mjs";
import { summarizeAttendanceDays } from "../../../packages/contracts/src/teacher-attendance.ts";
import { forwardWebsiteTeacherAttendance } from "../../../packages/brand-assets/website-teacher-attendance-proxy.ts";
import {
  assertSaved,
  beijingMonth,
  defaultSlots,
  firstWorkday,
  ruleIssue,
} from "../src/app/admin/teacher-attendance/attendance-client.ts";

test("daily operations has one teacher attendance management entry", () => {
  const href = "/admin/teacher-attendance";
  assert.deepEqual(
    ADMIN_ROUTES.filter((route) => route.href === href),
    [{ href, label: "考勤管理" }],
  );
  assert.ok(ADMIN_NAV_GROUPS.find((group) => group.id === "operations").hrefs.includes(href));
});

test("rule preview uses Beijing dates, excludes rest days and rejects overlapping windows", () => {
  assert.equal(beijingMonth(new Date("2026-11-30T16:01:00Z")), "2026-12");
  assert.equal(firstWorkday("2026-12-05", [1, 2, 3, 4, 5]), "2026-12-07");
  assert.equal(firstWorkday("2026-12-05", []), "");
  assert.equal(firstWorkday("2027-02-29", [1, 2, 3, 4, 5]), "");
  assert.equal(firstWorkday("2028-02-29", [2]), "2028-02-29");
  assert.equal(ruleIssue(defaultSlots, [1]), "");
  for (const grace of [120, 150, 180]) {
    assert.equal(
      ruleIssue(
        defaultSlots.map((s) => ({ ...s, grace })),
        [1],
      ),
      "",
    );
  }
  assert.match(
    ruleIssue(
      defaultSlots.map((s) => ({ ...s, grace: 181 })),
      [1],
    ),
    /180/u,
  );
  assert.match(
    ruleIssue(
      defaultSlots.map((s, i) => (i === 1 ? { ...s, open: "10:00" } : s)),
      [1],
    ),
    /重叠/u,
  );
  assert.match(
    ruleIssue(
      defaultSlots.map((s) => ({ ...s, enabled: false })),
      [1],
    ),
    /时段/u,
  );
  assert.throws(() => assertSaved({ saved: false }), /未能确认/u);
});

test("personal monthly totals count split-campus days once and exclude unresolved transfers from abnormal days", () => {
  const daily = { date: "2031-06-05", teacher_id: "teacher", teacher_name: "模拟老师" };
  const result = summarizeAttendanceDays(
    [
      { ...daily, slots: [{ campus_id: "a", slot: "AM_IN", status: "REVIEW", source: null }] },
      { ...daily, slots: [{ campus_id: "b", slot: "PM_IN", status: "NORMAL", source: "MINI" }] },
      {
        ...daily,
        date: "2031-06-06",
        slots: [
          { campus_id: "b", slot: "AM_IN", status: "LATE", source: "WEB" },
          { campus_id: "b", slot: "PM_OUT", status: "MISSING", source: null },
        ],
      },
    ],
    "2031-06-06",
  );
  assert.equal(result.scheduled_days, 2);
  assert.equal(result.onsite_days, 2);
  assert.equal(result.abnormal_days, 1);
  assert.equal(result.late_count, 1);
  assert.equal(result.missing_count, 1);
});

test("admin attendance only sends approved paths with the managed session and month", async () => {
  const original = globalThis.fetch;
  const base = "https://site.example";
  const path = ["teacher-attendance"];
  const request = (query, extra = {}) =>
    new Request(base + "/api/admin/teacher-attendance" + query, {
      headers: { cookie: "student_care_session=" + "s".repeat(43), host: "site.example", ...extra },
    });
  const calls = [];
  try {
    globalThis.fetch = fixtureFetch("admin", async (url, options) => {
      calls.push(new URL(url).pathname + new URL(url).search);
      assert.equal(options.headers.get("authorization"), "Bearer " + "s".repeat(43));
      return Response.json(
        { error: { code: "FORBIDDEN_SCOPE", message: "无权查看" } },
        { status: 403 },
      );
    });
    const denied = await forwardWebsiteTeacherAttendance(
      request("?month=2026-12&scope=all"),
      path,
      "https://api.example",
      true,
    );
    assert.equal(denied.status, 403);
    assert.equal(calls[0], "/admin/teacher-attendance?month=2026-12&scope=all");
    assert.equal(
      (
        await forwardWebsiteTeacherAttendance(
          request("?month=2026-12", { "x-campus-id": "other" }),
          path,
          "https://api.example",
          true,
        )
      ).status,
      400,
    );
    for (const role of ["parent", "staff"]) {
      globalThis.fetch = fixtureFetch(role, () => {
        throw new Error("unexpected HR request");
      });
      assert.equal(
        (
          await forwardWebsiteTeacherAttendance(
            request("?month=2026-12"),
            path,
            "https://api.example",
            true,
          )
        ).status,
        403,
      );
    }
    assert.equal(
      (
        await forwardWebsiteTeacherAttendance(
          request(""),
          ["teacher-attendance", "punch"],
          "https://api.example",
          true,
        )
      ).status,
      404,
    );
    assert.equal(calls.length, 1);
  } finally {
    globalThis.fetch = original;
  }
});

test("admin attendance exposes campus settings and strips private upstream fields", async () => {
  const original = globalThis.fetch;
  try {
    const zero = {
      scheduled_days: 0,
      due_days: 0,
      punched_days: 0,
      onsite_days: 0,
      complete_days: 0,
      abnormal_days: 0,
      late_count: 0,
      early_count: 0,
      missing_count: 0,
      manual_count: 0,
    };
    const data = {
      today: "2026-12-01",
      month: "2026-12",
      campus_id: "campus",
      campus_name: "模拟校区",
      summary: zero,
      days: [],
      exceptions: [],
      corrections: [],
      campus_reports: [],
      teachers: [{ id: "staff", name: "模拟老师", start_date: null, phone: "private" }],
      rules: [
        {
          id: "rule",
          enabled: false,
          effective_date: "2026-12-05",
          point_name: "模拟校区正门",
          latitude: 10,
          longitude: 10,
          accuracy: 10,
          weekdays: [1, 2, 3, 4, 5],
          slots: defaultSlots,
        },
      ],
      internal_audit: "private",
    };
    globalThis.fetch = fixtureFetch("admin", () => Response.json({ data }));
    const result = await forwardWebsiteTeacherAttendance(
      new Request("https://site.example/api/admin/teacher-attendance?month=2026-12", {
        headers: { cookie: "student_care_session=" + "s".repeat(43), host: "site.example" },
      }),
      ["teacher-attendance"],
      "https://api.example",
      true,
    );
    assert.equal(result.status, 200);
    const payload = await result.json();
    assert.equal(payload.data.rules[0].enabled, false);
    assert.deepEqual(payload.data.teachers, [{ id: "staff", name: "模拟老师", start_date: null }]);
    assert.equal("internal_audit" in payload.data, false);
  } finally {
    globalThis.fetch = original;
  }
});
