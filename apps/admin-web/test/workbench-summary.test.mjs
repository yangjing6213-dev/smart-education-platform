/* global process, Request, Response */
import { fixtureFetch } from "../../../tests/e2e/helpers/website-role-fixture.mjs";
import { GET } from "../src/app/api/admin/[...path]/handler.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { queueSummary } from "../src/app/admin/workbench/queue-summary.ts";

test("workbench returns counts without any record contents or completed tasks", () => {
  const rows = (...statuses) => statuses.map((status, index) => ({
    id: "simulated-" + index, status, privateNote: "模拟数据", createdAt: "2026-01-01T00:00:00Z",
  }));
  const result = queueSummary("pickup-exceptions", { canReview: true, records: rows("OPEN", "FOLLOWING", "RESOLVED") });
  assert.deepEqual(result, { waiting: 2, publish: 0, oldest: Date.UTC(2026, 0, 1) });
  assert.deepEqual(queueSummary("staff/health-incidents", rows("EXCEPTION_PENDING", "SUBMITTED", "CONFIRMED", "PUBLISHED")),
    { waiting: 2, publish: 1, oldest: Date.UTC(2026, 0, 1) });
  assert.equal(queueSummary("daily-reports", { records: [{id:"daily", status:"SUBMITTED", actions:["return"]}] }).waiting, 1);
  assert.equal(queueSummary("staff/notices/review", rows("APPROVED","PUBLISHED","RETURNED")).publish, 1);
  assert.equal(queueSummary("community", {reviews:rows("SUBMITTED","APPROVED")}).waiting, 1);
  assert.equal(queueSummary("supply-requests", {canReview:true,records:rows("SUBMITTED","READY")}).waiting, 1);
  assert.equal(queueSummary("staff/care-records", [{id:"result",actions:["publish"], published:false}]).publish, 1);
  assert.equal(queueSummary("staff/care-records", [{id:"result",actions:["revoke-publication"], published:true}]).publish, 0);
});
test("unsupported, incomplete and unauthorized data cannot become false empty states", () => {
  for (const [endpoint, payload] of [
    ["unknown", []], ["staff/guardian-binding/applications", [{}]], ["staff/leave-requests", null],
    ["staff/health-incidents", [{ id: "simulated", status: "NEW_STATUS" }]],
    ["staff/care-records", [{ id:"result" }]], ["daily-reports",{ records: null }],
    ["community", { reviews: [{}] }], ["student-transfers", {}], ["pickup-exceptions", []],
  ]) assert.equal(queueSummary(endpoint,payload), undefined);
  for (const endpoint of ["pickup-exceptions", "supply-requests"]) {
    assert.equal(queueSummary(endpoint, { canReview: false, records: [] }), "FORBIDDEN");
  }
  assert.equal(queueSummary("staff/leave-requests", []).waiting, 0);
});

test("a successful admin read projects no personal data and keeps verification and failure states", async t => {
  const env = { NODE_ENV: "development", ADMIN_WEB_LOCAL_NEST_API: "http://127.0.0.1:4321" };
  const keys = [...Object.keys(env), "ADMIN_WEB_NEST_API_BASE_URL"];
  const original = new Map(keys.map(key => [key, process.env[key]]));
  Object.assign(process.env, env);
  delete process.env.ADMIN_WEB_NEST_API_BASE_URL;
  t.after(() => {
    for (const [key, value] of original) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const path = ["staff", "health-incidents"];
  const context = { params: Promise.resolve({ path }) };
  const read = (active = true) => GET(new Request("http://127.0.0.1:3000/api/admin/staff/health-incidents", {
    headers: {
      host: "127.0.0.1:3000", origin: "http://127.0.0.1:3000",
      "x-workbench-summary": "counts",
      ...(active ? { cookie: "student_care_admin_session=" + "a".repeat(43) } : {}),
    },
  }), context);
  let status = 200;
  t.mock.method(globalThis, "fetch", fixtureFetch("admin", async () => Response.json(status === 200 ? {
    data: [{
      id: "11111111-1111-4111-8111-111111111111", version: 1, status: "SUBMITTED",
      studentLabel: "模拟学生", createdByLabel: "模拟老师",
      observationCode: "NEEDS_FOLLOW_UP", observationLabel: "需要跟进",
      dispositionCode: null, dispositionLabel: null, summaryCode: null, published: false,
    }],
  } : { error: { code: "FORBIDDEN" } }, { status })));
  assert.equal((await read(false)).status, 401);
  const result = await read();
  assert.equal(result.status, 200);
  assert.equal(result.headers.get("cache-control"), "no-store");
  assert.deepEqual(await result.json(), { data: { waiting: 1, publish: 0, oldest: null } });
  status = 403;
  assert.equal((await read()).status, 403);
});
