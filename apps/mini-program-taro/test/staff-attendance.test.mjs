import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { InviteSession } from "../src/auth/invite-session.ts";
import {
  captureAttendanceLocation,
  describeAttendanceError,
  locationPermissionDenied,
  postAttendancePunch,
} from "../src/attendance/staff-attendance.ts";

const sample = { latitude: 30, longitude: 100, horizontalAccuracy: 25, accuracy: 80 };
const getFile = (file) => readFile(new URL(file, import.meta.url), "utf8");

test("the month grid groups multiple slots and aligns a leap month to Monday", async () => {
  const { attendanceCalendar, selectedAttendanceDay } =
    await import("../../../packages/contracts/src/teacher-attendance-calendar.ts");
  const day = (date, ...statuses) => ({ date, slots: statuses.map((status) => ({ status })) });
  const calendar = attendanceCalendar({
    month: "2028-02",
    days: [
      day("2028-02-01", "NORMAL", "EXEMPT"),
      day("2028-02-02", "NORMAL", "PENDING"),
      day("2028-02-03", "PENDING", "LATE", "NORMAL"),
      day("2028-02-04", "EXEMPT"),
      day("2028-02-05", "REVIEW", "NORMAL"),
      day("2028-02-06", "EARLY"),
      day("2028-02-07", "MISSING"),
    ],
  });
  assert.equal(calendar.firstWeekday, 1);
  assert.equal(calendar.days.length, 29);
  assert.deepEqual(calendar.days.slice(0, 8).map(({ status }) => status), [
    "normal", "pending", "abnormal", "exempt", "review", "abnormal", "abnormal", "unscheduled",
  ]);
  assert.equal(selectedAttendanceDay(calendar.days, "2028-02-29", "", true)?.date, "2028-02-07");
  assert.equal(selectedAttendanceDay(calendar.days, "2028-02-29", "2028-02-04", false)?.date, "2028-02-04");
});

test("only the foreground location API is declared and the attendance entry uses the staff service", async () => {
  const config = await getFile("../src/app.config.ts");
  assert.match(config, /requiredPrivateInfos:\s*\["getLocation"\]/);
  assert.match(config, /"scope\.userLocation":/);
  assert.doesNotMatch(config, /startLocationUpdate|getFuzzyLocation|scope\.userLocationBackground/);
  assert.match(config, /pages\/staff\/attendance\/index/);
  assert.match(
    await getFile("../src/components/staff-menu.ts"),
    /"\/web\/staff\/attendance",\s*"\/pages\/staff\/attendance\/index",\s*"考勤管理"/,
  );
});

test("a punch asks once for precise WGS84, posts only necessary fields and preserves the caller's identity", async () => {
  const positions = [],
    writes = [];
  const clock = () => Date.parse("2026-12-04T00:28:00Z");
  await postAttendancePunch(
    "2026-12-04",
    "AM_IN",
    async (options) => {
      positions.push(options);
      return { ...sample, altitude: 300, speed: 3 };
    },
    async (...args) => {
      writes.push(args);
    },
    () => true,
    clock,
  );
  assert.equal(positions.length, 1);
  assert.equal(positions[0].type, "wgs84");
  assert.equal(positions[0].isHighAccuracy, true);
  assert.deepEqual(writes, [
    [
      "/staff/teacher-attendance/punch",
      {
        date: "2026-12-04",
        slot: "AM_IN",
        latitude: 30,
        longitude: 100,
        accuracy: 25,
        located_at: "2026-12-04T00:28:00.000Z",
        source: "MINI",
      },
    ],
  ]);
});

test("unusable or stale readings and leaving the page never produce a punch", async () => {
  const denyWrite = async () => {
    assert.fail("unexpected attendance write");
  };
  for (const raw of [
    { ...sample, horizontalAccuracy: 50.1 },
    { ...sample, accuracy: 0, horizontalAccuracy: -1 },
    { ...sample, longitude: 181 },
    { ...sample, latitude: Number.NaN },
  ]) {
    await assert.rejects(
      postAttendancePunch(
        "2026-12-04",
        "AM_IN",
        async () => raw,
        denyWrite,
        () => true,
      ),
    );
  }
  assert.equal(
    (
      await captureAttendanceLocation(async () => ({
        ...sample,
        horizontalAccuracy: undefined,
        accuracy: 50,
      }))
    ).accuracy,
    50,
  );
  const times = [Date.now() - 180_000, Date.now()];
  await assert.rejects(
    captureAttendanceLocation(
      async () => sample,
      () => times.shift(),
    ),
    /重新定位/,
  );
  await assert.rejects(
    postAttendancePunch(
      "2026-12-04",
      "AM_IN",
      async () => sample,
      denyWrite,
      () => false,
    ),
  );
  assert.match(describeAttendanceError({ errMsg: "getLocation:fail auth deny" }), /定位权限/);
});

test("session enables only the attendance month GET and safely reports the server's distance and radius", async () => {
  const stored = { accessToken: "s".repeat(43), expiresAt: "2099-01-01T00:00:00Z" };
  const calls = [];
  const session = new InviteSession({
    baseUrl: "https://synthetic.invalid",
    allowLocalHttp: false,
    sessionStore: { load: () => stored, save: () => {}, clear: () => {} },
    request: async (url, options) => {
      const endpoint = new URL(url).pathname;
      calls.push([endpoint, options.method]);
      if (endpoint === "/me")
        return {
          statusCode: 200,
          data: {
            data: {
              actor_id: "00000000-0000-4000-8000-000000000333",
              display_name: "合成老师",
              memberships: [{ status: "ACTIVE", role: "TEACHER", capabilities: ["task:read"] }],
            },
          },
        };
      if (endpoint.endsWith("/punch"))
        return {
          statusCode: 422,
          data: {
            error: {
              code: "OUTSIDE_RADIUS",
              distance_m: 238.1,
              radius_m: 100,
              message: "untrusted",
              latitude: 30,
            },
          },
        };
      return { statusCode: 200, data: { data: { fake: true } } };
    },
  });
  assert.deepEqual((await session.restore()).roles, ["STAFF"]);
  assert.deepEqual(await session.getAuthenticated("/staff/teacher-attendance?month=2026-12"), {
    fake: true,
  });
  for (const suffix of ["2026-13", "2026-00", "2026-12&teacher=other"]) {
    await assert.rejects(
      session.getAuthenticated("/staff/teacher-attendance?month=" + suffix),
      /路径无效/,
    );
  }
  await assert.rejects(
    session.postAuthenticated("/staff/teacher-attendance?month=2026-12", {}),
    /路径无效/,
  );
  await assert.rejects(session.postAuthenticated("/staff/teacher-attendance/punch", {}), (e) => {
    assert.equal(e.radius_m, 100);
    assert.match(describeAttendanceError(e), /238.*100/);
    assert.doesNotMatch(JSON.stringify(e), /latitude|untrusted/);
    return true;
  });
  assert.equal(calls.length, 3);
});

test("a platform-disabled location API gives account guidance instead of a device settings action", () => {
  for (const errMsg of [
    "getLocation:fail api scope is not declared in the privacy agreement",
    "getLocation:fail appid privacy api banned",
  ]) {
    const error = { errMsg };
    assert.match(describeAttendanceError(error), /检查微信位置接口/);
    assert.equal(locationPermissionDenied(error), false);
  }
});

// Execute the real TSX with only the React lifecycle, WeChat APIs and synthetic transport substituted.
test("page lifecycle reads without location, writes one punch and submits a correction from history", async () => {
  const { createRequire } = await import("node:module");
  const { runInNewContext } = await import("node:vm");
  const { setImmediate } = await import("node:timers/promises");
  const ts = createRequire(import.meta.url)("typescript");
  const attendance = await import("../src/attendance/staff-attendance.ts");
  const calendar = await import("../../../packages/contracts/src/teacher-attendance-calendar.ts");
  const roles = await import("../src/auth/role-gate.ts");
  const summary = {
    scheduled_days: 1,
    due_days: 1,
    punched_days: 0,
    onsite_days: 0,
    complete_days: 0,
    abnormal_days: 1,
    late_count: 0,
    early_count: 0,
    missing_count: 1,
    manual_count: 0,
  };
  const row = {
    slot: "AM_IN",
    campus_id: "test-campus",
    campus_name: "合成校区",
    target: "08:30",
    open: "07:30",
    close: "10:00",
    status: "PENDING",
    actual_time: null,
    source: null,
    can_correct: true,
  };
  const missed = {
    ...row,
    slot: "AM_OUT",
    target: "12:00",
    open: "11:15",
    close: "12:45",
    status: "MISSING",
    can_correct: true,
  };
  const data = {
    today: "2026-12-04",
    month: "2026-12",
    campus_id: row.campus_id,
    campus_name: row.campus_name,
    radius_m: 50,
    enrolled_from: "2026-12-01",
    current_slot: "AM_IN",
    summary,
    corrections: [],
    days: [
      { date: "2026-12-04", teacher_id: "test", teacher_name: "合成老师", slots: [row] },
      { date: "2026-12-03", teacher_id: "test", teacher_name: "合成老师", slots: [missed] },
    ],
  };
  let tree,
    cursor = 0,
    locationCalls = 0;
  const values = [],
    events = {},
    writes = [];
  const snapshot = { status: "READY", roles: ["STAFF"] };
  const session = {
    snapshot,
    restore: async () => snapshot,
    getAuthenticated: async () => structuredClone(data),
    postAuthenticated: async (path, input) => {
      writes.push([path, input]);
      if (path.endsWith("/punch")) {
        data.current_slot = null;
        Object.assign(row, { status: "NORMAL", actual_time: "08:26", source: "MINI" });
      } else {
        data.corrections.push({
          ...input,
          id: "test-correction",
          status: "PENDING",
          review_reason: null,
        });
      }
    },
  };
  const taro = {
    getLocation: async () => {
      locationCalls++;
      if (locationCalls === 1) throw {errMsg:"getLocation:fail auth deny"};
      return sample;
    },
  };
  const jsx = (type, props) => ({ type, props });
  const hooks = {
    useRef(initial) {
      const i = cursor++;
      return (values[i] ??= { current: initial });
    },
    useState(initial) {
      const i = cursor++;
      if (!(i in values)) values[i] = initial;
      return [
        values[i],
        (v) => {
          values[i] = typeof v === "function" ? v(values[i]) : v;
        },
      ];
    },
  };
  const module = { exports: {} };
  const code = ts.transpileModule(await getFile("../src/pages/staff/attendance/index.tsx"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
  runInNewContext(code, {
    module,
    exports: module.exports,
    require(name) {
      if (name === "react") return hooks;
      if (name === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: "Fragment" };
      if (name === "@tarojs/components")
        return Object.fromEntries(
          ["View", "Text", "Button", "Image", "Textarea", "Picker"].map((s) => [s, s]),
        );
      if (name === "@tarojs/taro")
        return {
          __esModule: true,
          default: taro,
          useDidShow: (f) => (events.show = f),
          useDidHide: (f) => (events.hide = f),
          useUnload: (f) => (events.unload = f),
        };
      if (name.endsWith("teacher-leaves")) return { TeacherLeaves: "TeacherLeaves" };
      if (name.endsWith("staff-jobs")) return { StaffJobs:"StaffJobs" };
      if (name.endsWith("staff-attendance")) return attendance;
      if (name.endsWith("teacher-attendance-calendar")) return calendar;
      if (name.endsWith("runtime-session")) return { useOrganizationPageSession: () => Object.assign(session, {brand:{name:"模拟机构",logo:""}}) };
      if (name.endsWith("role-gate")) return roles;
      if (name.endsWith(".css") || name.endsWith(".png")) return {};
      throw Error("Unexpected page dependency: " + name);
    },
  });
  function render() {
    cursor = 0;
    tree = module.exports.default();
  }
  function nodes(node) {
    return Array.isArray(node)
      ? node.flatMap(nodes)
      : node && typeof node === "object"
        ? [node, ...nodes(node.props.children)]
        : [];
  }
  function label(node) {
    return Array.isArray(node)
      ? node.map(label).join("")
      : node && typeof node === "object"
        ? label(node.props.children)
        : String(node ?? "");
  }
  function button(text) {
    return nodes(tree).find((n) => n.type === "Button" && label(n).includes(text));
  }
  async function settle() {
    await setImmediate();
    render();
  }
  async function click(text) {
    const b = button(text);
    assert.ok(b && !b.props.disabled, text);
    b.props.onClick();
    await settle();
  }
  render();
  events.show();
  await settle();
  assert.match(label(tree), /校区 50 米内/);
  assert.equal(locationCalls, 0);
  assert.equal(button("申请补卡"), undefined);
  assert.ok(button("我的请假"));
  await click("我的请假");
  const leavePanel = () => nodes(tree).find(n => n.type === "TeacherLeaves" && n.props.mode === "teacher");
  assert.equal(leavePanel()?.props.reload, 0);
  await click("刷新");
  assert.equal(leavePanel()?.props.reload, 1);
  await click("今日打卡");
  await click("上午上班打卡");
  assert.equal(locationCalls, 1);
  assert.equal(writes.length, 0);
  await click("申请补卡");
  assert.ok(button("提交申请").props.disabled);
  await click("取消");
  const punch = button("上午上班打卡");
  assert.ok(punch);
  punch.props.onClick();
  punch.props.onClick();
  await settle();
  assert.equal(locationCalls, 2);
  assert.equal(writes.length, 1);
  assert.match(label(tree), /08:26/);
  await click("我的记录");
  const calendarDay = (name) => nodes(tree).find((n) => n.props?.ariaLabel === name);
  assert.match(calendarDay("2026-12-04 正常").props.className, /att-calendar-normal/u);
  assert.match(calendarDay("2026-12-03 异常").props.className, /att-calendar-abnormal/u);
  assert.ok(calendarDay("2026-12-05 未排班"));
  await click("查看异常日期");
  assert.equal(calendarDay("2026-12-04 正常").props.disabled, true);
  assert.equal(calendarDay("2026-12-03 异常").props.disabled, false);
  await click("申请补卡或纠错");
  nodes(tree)
    .find((n) => n.type === "Textarea")
    .props.onInput({ detail: { value: "合成交接记录" } });
  render();
  await click("提交申请");
  assert.equal(writes[1][0], "/staff/teacher-attendance/corrections");
  assert.equal(
    JSON.stringify(writes[1][1]),
    JSON.stringify({
      date: "2026-12-03",
      slot: "AM_OUT",
      actual_time: "12:00",
      reason: "合成交接记录",
    }),
  );
  assert.match(label(tree), /待审核/);
  assert.ok(calendarDay("2026-12-03 异常"));
  assert.equal(locationCalls, 2);
  events.hide();
  render();
  assert.doesNotMatch(label(tree), /合成交接记录|08:26/);
});

test("workbench summarizes scheduled shifts and punch times; unscheduled days are distinct from rest", async () => {
  const { staffAttendanceSummary, teacherScheduleLabel } = await import("../../../packages/contracts/src/teacher-attendance-calendar.ts");
  const shared = { campus_id: "case", campus_name: "合成校区", target: "08:30", slot: "AM_IN" };
  const view = {
    today: "2026-12-11", month: "2026-12", campus_name: "合成校区",
    summary: { scheduled_days: 2, punched_days: 1 }, days: [
      { date: "2026-12-11", slots: [{ ...shared, status: "LATE", actual_time: "08:44" }, { ...shared, status: "EXEMPT" }] },
      { date: "2026-12-12", slots: [{ ...shared, status: "PENDING" }] },
    ],
  };
  const summary = staffAttendanceSummary(view);
  assert.deepEqual(summary.rows.map(row => [row.name, row.result]), [["上午上班", "08:44 · 迟到"]]);
  assert.equal(summary.nextDate, "2026-12-12");
  assert.deepEqual([summary.scheduledDays, summary.punchedDays], [2, 1]);
  assert.equal(teacherScheduleLabel(false, true, false, false), "未排班");
  assert.equal(teacherScheduleLabel(false, false, true, true), "未排班");
  assert.equal(teacherScheduleLabel(false, false, true, false), "休息");
  assert.equal(teacherScheduleLabel(true, true, true, true), "上班");
});
