/* global process, Request, Response, URL, Headers, AbortSignal, setTimeout, clearTimeout */
import { fixtureFetch } from "../../../tests/e2e/helpers/website-role-fixture.mjs";
import { GET } from "../src/app/api/admin/[...path]/handler.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { queues, queueSummary } from "../src/app/admin/workbench/queue-summary.ts";
import { ADMIN_NAV_GROUPS, ADMIN_ROUTES } from "../src/app/admin-routes.ts";

test("every approval and monthly review route has a workbench decision", () => {
  const routes = ADMIN_NAV_GROUPS.filter(group => group.id === "approvals" || group.id === "monthly")
    .flatMap(group => [...group.hrefs]).filter(href => !["/admin/statistics", "/admin/learning-safety"].includes(href));
  const decisions = queues.map(queue => queue.href);
  const reviews = ADMIN_ROUTES.filter(({href, label}) =>
    href.endsWith("-review") || /审核|复核/.test(label)).map(({href}) => href);
  assert.deepEqual([...decisions].sort(), [...new Set([...routes, ...reviews])].sort());
  assert.equal(new Set(queues.map(q => q.endpoint)).size, decisions.length);
});

test("privacy review, retention and a large queue never return personal records", () => {
  const rows = Array.from({length: 25000}, (_, i) => ({id: String(i), status: "SUBMITTED", label:"模拟学生"}));
  assert.deepEqual(queueSummary("staff/leave-requests", rows), {waiting:25000, publish:0, oldest:null});
  assert.deepEqual(queueSummary("governance/privacy-requests", ["SUBMITTED", "IN_REVIEW", "RESPONDED", "WITHDRAWN"]
    .map((status,i) => ({id:String(i), status}))), {waiting:2, publish:0, oldest:null});
  assert.deepEqual(queueSummary("governance/consents", [
    {id:"a", status:"ACTIVE", retentionStatus:"REVIEW_DUE"},
    {id:"b", status:"REVOKED", retentionStatus:"REVIEW_DUE"},
    {id:"c", status:"ACTIVE", retentionStatus:"WITHIN_PERIOD"},
  ]), {waiting:1, publish:0, oldest:null});
});

test("monthly summaries count only actions available to this reviewer and hide all row detail", () => {
  for (const endpoint of ["monthly-feedback", "child-monthly-reports"]) {
    const records = [
      { id: "own", status: "SUBMITTED", actions: [], createdAt: "2026-01-01" },
      { id: "pending", status: "SUBMITTED", actions: ["return", "confirm"], createdAt: "2026-02-01" },
      { id: "approved", status: "CONFIRMED", actions: ["return", "publish"], createdAt: "2026-03-01" },
      { id: "draft", status: "DRAFT", actions: ["edit", "submit"] },
      { id: "done", status: "PUBLISHED", actions: [] },
    ];
    assert.deepEqual(queueSummary(endpoint, {records}), {waiting: 1, publish: 1, oldest: Date.UTC(2026, 1, 1)});
    assert.equal(queueSummary(endpoint, {records: [{id: "incomplete", status: "SUBMITTED"}]}), undefined);
    assert.equal(queueSummary(endpoint, {records: [{id: "unknown", status: "UNEXPECTED", actions: []}]}), undefined);
  }
});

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

test("admin aggregate keeps isolated failure, permission and empty states and retries only one approved queue", async t => {
  const original = process.env.ADMIN_WEB_NEST_API_BASE_URL;
  const previousMode = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  process.env.ADMIN_WEB_NEST_API_BASE_URL = "https://api.example";
  t.after(() => {
    if (previousMode === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousMode;
    if (original === undefined) delete process.env.ADMIN_WEB_NEST_API_BASE_URL;
    else process.env.ADMIN_WEB_NEST_API_BASE_URL = original;
  });
  const seen = [];
  t.mock.method(globalThis, "fetch", fixtureFetch("admin", async (input, options) => {
    const path = new URL(String(input)).pathname;
    seen.push(path);
    if (path === "/staff/guardian-binding/applications") {
      assert.equal(new Headers(options?.headers).get("x-workbench-summary"), "counts");
      return Response.json({data:{waiting:133,publish:0,oldest:Date.UTC(2026,0,1)}});
    }
    if (path === "/staff/notices/review") return Response.json({data:[]});
    if (path === "/admin/governance/privacy-requests") return Response.json({data:[{
      id:"10000000-0000-4000-8000-000000000001", bindingId:"10000000-0000-4000-8000-000000000002",
      version:1, type:"ACCESS", status:"IN_REVIEW", createdAt:"2026-01-01T00:00:00.000Z",
      updatedAt:"2026-01-01T00:00:00.000Z", response:null, dataChanged:false,
    }]});
    if (path === "/admin/governance/consents") return Response.json({error:{}}, {status:403});
    return Response.json({error:{message:"模拟记录"}}, {status:503});
  }));
  const read = (extra = {}) => GET(new Request("https://site.example/api/admin/workbench-summary", {
    headers:{host:"site.example", cookie:"student_care_admin_session="+"a".repeat(43), ...extra},
  }), {params:Promise.resolve({path:["workbench-summary"]})});
  const response = await read();
  assert.equal(response.status,200);
  assert.equal(response.headers.get("cache-control"),"no-store");
  const {data} = await response.json();
  assert.deepEqual(Object.keys(data).sort(), queues.map(q => q.endpoint).sort());
  assert.deepEqual(data["staff/guardian-binding/applications"], {waiting:133,publish:0,oldest:Date.UTC(2026,0,1)});
  assert.equal(queueSummary("staff/guardian-binding/applications", Array(100).fill({id:"sample"})), undefined);
  assert.equal(queueSummary("staff/guardian-binding/applications", {waiting:3,publish:0,oldest:null,details:"unneeded"}), undefined);
  assert.deepEqual(data["staff/notices/review"], {waiting:0,publish:0,oldest:null});
  for (const hidden of ["governance/privacy-requests", "governance/consents", "staff/health-incidents"]) {
    assert.equal(Object.hasOwn(data, hidden), false);
    assert.ok(!seen.some(path => path.endsWith("/" + hidden)));
    assert.equal((await read({"x-workbench-queue":hidden})).status, 400);
  }
  assert.equal(data["monthly-feedback"], "UNAVAILABLE");
  assert.doesNotMatch(JSON.stringify(data), /10000000|模拟记录|bindingId|"records":/);
  seen.length = 0;
  const retry = await read({"x-workbench-queue":"staff/notices/review"});
  assert.deepEqual(await retry.json(), {data:{"staff/notices/review":{waiting:0,publish:0,oldest:null}}});
  assert.deepEqual(seen,["/staff/notices/review"]);
  assert.equal((await read({"x-workbench-queue":"identity/account"})).status,400);
  assert.equal((await read({"x-tenant-id":"spoof"})).status,400);
});

test("a slow queue leaves completed decisions available and marks remaining queues for retry", async t => {
  const { workbenchSummary } = await import("../src/app/api/admin/[...path]/workbench-proxy.ts");
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  t.mock.method(AbortSignal, "timeout", () => timeout(60));
  const response = await workbenchSummary(
    new Request("https://site.example/api/admin/workbench-summary"),
    [{status:"ACTIVE", capabilities:["notice:review", "health:review"]}],
    async request => {
      if (request.url.endsWith("/pickup-exceptions")) return Response.json({data:{canReview:true,records:[{id:"x",status:"OPEN"}]}});
      await new Promise(resolve => {
        const timer = setTimeout(resolve, 220);
        request.signal.addEventListener("abort", () => { clearTimeout(timer); resolve(); }, {once:true});
      });
      if (request.signal.aborted) throw new Error("cancelled");
      return Response.json({data:[]});
    },
  );
  const {data} = await response.json();
  assert.deepEqual(data["pickup-exceptions"], {waiting:1,publish:0,oldest:null});
  for (const q of queues.slice(1)) assert.equal(data[q.endpoint], "UNAVAILABLE");
  const capped = {canReview:true,records:Array(5000).fill({id:"sample",status:"APPROVED"})};
  assert.equal(queueSummary("supply-requests", capped), undefined);
});
