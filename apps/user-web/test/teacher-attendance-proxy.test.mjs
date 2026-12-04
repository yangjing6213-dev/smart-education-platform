/* global Request, Response, URL, process */
import assert from "node:assert/strict";
import test from "node:test";
import { resolveWebsiteIdentity } from "../../../packages/contracts/src/website-role.ts";
import { GET, POST } from "../src/app/api-local/[...path]/handler.ts";

const actor = "10000000-0000-4000-8000-000000000001";
const identity = {
  actor_id: actor,
  display_name: "模拟老师",
  memberships: [{ status: "ACTIVE", capabilities: ["task:read", "care:write"] }],
};
const host = "school.example.test";
const prefix = "/api-local/staff/teacher-attendance";

function call(method, action = "", query = "", body, headers = {}) {
  const request = new Request("https://" + host + prefix + action + query, {
    method,
    headers: {
      host,
      origin: "https://" + host,
      cookie: "student_care_session=" + "x".repeat(44),
      "content-type": "application/json",
      ...headers,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return (method === "GET" ? GET : POST)(request, {
    params: Promise.resolve({ path: ("staff/teacher-attendance" + action).split("/") }),
  });
}

test("a teacher can reach personal attendance without a class assignment", () => {
  assert.ok(
    resolveWebsiteIdentity(identity)?.services.some((s) => s.href === "/web/staff/attendance"),
  );
});
test("personal month and punch are forwarded to the designated teacher endpoint", async (t) => {
  const old = process.env.USER_WEB_NEST_API_BASE_URL;
  process.env.USER_WEB_NEST_API_BASE_URL = "https://attendance.example.test";
  t.after(() => {
    if (old === undefined) delete process.env.USER_WEB_NEST_API_BASE_URL;
    else process.env.USER_WEB_NEST_API_BASE_URL = old;
  });
  const requests = [];
  const outsideLatitude = 30.0012;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const path = new URL(url);
    if (path.pathname === "/me") return Response.json({ data: identity });
    requests.push([path.pathname + path.search, init.method, init.body]);
    if (init.method === "POST" && JSON.parse(init.body).latitude === outsideLatitude)
      return Response.json({
        error: {
          code: "OUTSIDE_RADIUS",
          message: "当前位置已超出校区 100 米打卡范围。",
          distance_m: 133,
          radius_m: 100,
          latitude: 30,
        },
      }, { status: 422 });
    const summary = Object.fromEntries(
      [
        "scheduled_days",
        "due_days",
        "punched_days",
        "onsite_days",
        "complete_days",
        "abnormal_days",
        "late_count",
        "early_count",
        "missing_count",
        "manual_count",
      ].map((k) => [k, 0]),
    );
    return Response.json({
      data:
        init.method === "POST"
          ? { saved: true }
          : {
              today: "2026-12-04",
              month: "2026-12",
              campus_id: actor,
              campus_name: "模拟校区",
              radius_m: 100,
              current_slot: null,
              enrolled_from: null,
              days: [],
              corrections: [],
              summary,
              latitude: 30,
            },
    });
  });
  const month = await call("GET", "", "?month=2026-12");
  assert.equal(month.status, 200);
  assert.match(month.headers.get("cache-control"), /no-store/);
  const { data } = await month.json();
  assert.equal(data.radius_m, 100);
  assert.equal("latitude" in data, false);
  const input = {
    date: "2026-12-04",
    slot: "AM_IN",
    latitude: 30,
    longitude: 120,
    accuracy: 15,
    located_at: "2026-12-04T00:30:00.000Z",
    source: "WEB",
  };
  assert.equal((await call("POST", "/punch", "", input)).status, 200);
  assert.deepEqual(
    requests.map((r) => r[0]),
    ["/staff/teacher-attendance?month=2026-12", "/staff/teacher-attendance/punch"],
  );
  assert.deepEqual(JSON.parse(requests[1][2]), input);
  const outside = await call("POST", "/punch", "", { ...input, latitude: outsideLatitude });
  assert.equal(outside.status, 422);
  assert.deepEqual((await outside.json()).error, {
    code: "OUTSIDE_RADIUS",
    message: "当前位置已超出校区 100 米打卡范围。",
    distance_m: 133,
    radius_m: 100,
  });
  assert.equal(
    (await call("POST", "/punch", "", input, { origin: "https://other.example.test" })).status,
    403,
  );
  assert.equal((await call("GET", "", "?month=2026-13")).status, 400);
  assert.equal((await call("GET", "", "?month=2026-12&scope=all")).status, 400);
  assert.equal(requests.length, 3);
});
