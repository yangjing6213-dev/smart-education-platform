import assert from "node:assert/strict";
import test from "node:test";
import { LeaveClient, createLeaveTransport } from "./leave-client.js";

const RELATION_ID = "00000000-0000-4000-8000-000000000101";
const STUDENT_ID = "00000000-0000-4000-8000-000000000201";
const LEAVE_ID = "00000000-0000-4000-8000-000000000301";
const SECOND_LEAVE_ID = "00000000-0000-4000-8000-000000000302";
const input = {
  startDate: "2026-10-20",
  endDate: "2026-10-21",
  reason: "FAMILY_ARRANGEMENT" as const,
};

type ApiRow = {
  student_display_ref?: string;
  id: string;
  student_id: string;
  start_date: string;
  end_date: string;
  start_time?: string;
  end_time?: string;
  reason_category: string;
  reason_note?: string;
  status: "SUBMITTED" | "RETURNED" | "CONFIRMED" | "WITHDRAWN";
  version: number;
  acknowledged: boolean;
};

function createApi() {
  const calls: {
    url: string;
    method: string;
    body?: unknown;
    authorization: string | null;
    credentials?: RequestCredentials;
  }[] = [];
  const rows: ApiRow[] = [];
  let malformedParentList = false;

  const fetcher =
    (role: "parent" | "staff"): typeof fetch =>
    async (inputValue, init = {}) => {
      const url = new URL(String(inputValue), "http://127.0.0.1:3000");
      const method = init.method ?? "GET";
      let body: unknown;
      if (typeof init.body === "string") body = JSON.parse(init.body);
      calls.push({
        url: url.href,
        method,
        body,
        authorization: new Headers(init.headers).get("authorization"),
        ...(init.credentials === undefined ? {} : { credentials: init.credentials }),
      });
      const response = (data: unknown, status = 200) => Response.json({ data }, { status });
      const denied = () => Response.json({ error: { code: "FORBIDDEN_SCOPE" } }, { status: 403 });

      if (url.pathname === "/api-local/identity/login" && method === "POST") {
        const expected = role === "parent" ? "synthetic-parent" : "synthetic-staff";
        if (
          !body ||
          typeof body !== "object" ||
          (body as Record<string, unknown>).username !== expected ||
          (body as Record<string, unknown>).password !== "local-only-password"
        ) {
          return Response.json({ error: { code: "INVALID_CREDENTIALS" } }, { status: 401 });
        }
        return response({ token_type: "Bearer", expires_at: "2035-01-01T00:00:00.000Z" });
      }
      if (url.pathname === "/api-local/identity/logout" && method === "POST")
        return response({ logged_out: true });
      if (url.pathname === "/api-local/me" && method === "GET") {
        return response({
          actor_id:
            role === "parent"
              ? "00000000-0000-4000-8000-000000000401"
              : "00000000-0000-4000-8000-000000000402",
          display_name: role === "parent" ? "合成家长" : "合成老师",
          memberships: [
            {
              status: "ACTIVE",
              capabilities:
                role === "parent"
                  ? ["binding:read", "leave:apply", "leave:read"]
                  : ["leave:review"],
            },
          ],
        });
      }
      if (url.pathname === "/api-local/guardian-relationships" && method === "GET") {
        return role === "parent"
          ? response([
              {
                id: RELATION_ID,
                student_id: STUDENT_ID,
                relationship: "GUARDIAN",
                status: "ACTIVE",
                student_display_ref:"模拟学生A",class_ref:"模拟一班",
                source_application_id: "00000000-0000-4000-8000-000000000501",
                version: 2,
                approved_at: "2026-10-18T00:00:00.000Z",
              },
            ])
          : denied();
      }
      const listPath =
        role === "parent" ? "/api-local/parent/leave-requests" : "/api-local/staff/leave-requests";
      if (url.pathname === listPath && method === "GET") {
        if (malformedParentList && role === "parent") return response([{ id: "malformed" }]);
        return response(
          rows.map((row) => ({
            ...row,
            student_display_ref: row.student_display_ref ?? "模拟学生A",
            updated_at: "2026-10-18T00:00:00.000Z",
            actions: row.status === "SUBMITTED" ? ["confirm", "return"] : [],
            ...(role === "staff" ? { class_ref: "模拟班级一" } : {}),
          })),
        );
      }
      if (
        url.pathname === "/api-local/parent/leave-requests" &&
        method === "POST" &&
        role === "parent"
      ) {
        const value = body as Record<string, unknown>;
        assert.equal(value.student_id, STUDENT_ID);
        const row: ApiRow = {
          id: rows.length === 0 ? LEAVE_ID : SECOND_LEAVE_ID,
          student_id: STUDENT_ID,
          start_date: String(value.start_date),
          end_date: String(value.end_date),
          ...(typeof value.start_time === "string" && typeof value.end_time === "string"
            ? {start_time:value.start_time,end_time:value.end_time} : {}),
          reason_category: String(value.reason_category),
          ...(typeof value.reason_note === "string" ? { reason_note: value.reason_note } : {}),
          status: "SUBMITTED",
          version: 1,
          acknowledged: false,
        };
        rows.push(row);
        return response(row, 201);
      }
      const match =
        /^\/api-local\/parent\/leave-requests\/([^/]+)\/(resubmit|withdraw|acknowledge)$/u.exec(
          url.pathname,
        );
      if (match && method === "POST" && role === "parent") {
        const row = rows.find((item) => item.id === match[1]);
        if (!row) return Response.json({ error: { code: "NOT_FOUND" } }, { status: 404 });
        const value = body as Record<string, unknown>;
        if (value.version !== row.version)
          return Response.json({ error: { code: "VERSION_MISMATCH" } }, { status: 409 });
        if (match[2] === "resubmit") {
          row.start_date = String(value.start_date);
          row.end_date = String(value.end_date);
          if (typeof value.start_time === "string" && typeof value.end_time === "string") {
            row.start_time = value.start_time;
            row.end_time = value.end_time;
          } else {
            delete row.start_time;
            delete row.end_time;
          }
          row.reason_category = String(value.reason_category);
          if (typeof value.reason_note === "string") row.reason_note = value.reason_note;
          row.status = "SUBMITTED";
          row.acknowledged = false;
        } else if (match[2] === "withdraw") row.status = "WITHDRAWN";
        else row.acknowledged = true;
        row.version += 1;
        return response(row);
      }
      const review = /^\/api-local\/staff\/leave-requests\/([^/]+)\/review$/u.exec(url.pathname);
      if (review && method === "POST" && role === "staff") {
        const row = rows.find((item) => item.id === review[1]);
        if (!row) return Response.json({ error: { code: "NOT_FOUND" } }, { status: 404 });
        const value = body as Record<string, unknown>;
        if (value.version !== row.version)
          return Response.json({ error: { code: "VERSION_MISMATCH" } }, { status: 409 });
        row.status = value.action === "confirm" ? "CONFIRMED" : "RETURNED";
        row.version += 1;
        return response(row);
      }
      return denied();
    };

  return {
    calls,
    rows,
    fetcher,
    setMalformedParentList(value: boolean) {
      malformedParentList = value;
    },
  };
}

test("timed leave is same-day only, survives return and resubmission and remains visible at review", async () => {
  const api = createApi(), baseUrl = "http://127.0.0.1:3000";
  const parent = new LeaveClient({role:"parent",baseUrl,fetcher:api.fetcher("parent")});
  const staff = new LeaveClient({role:"staff",baseUrl,fetcher:api.fetcher("staff")});
  await parent.restore();
  const timed = { ...input, bindingId:parent.snapshot.bindings[0]!.id, endDate:input.startDate,
    startTime:"08:35", endTime:"11:10", reasonNote:"  模拟家庭安排  " };
  for (const invalid of [{endDate:input.endDate}, {startTime:""}, {endTime:"24:00"}, {endTime:"08:35"}, {startTime:"12:00"}]) {
    await parent.apply({...timed, ...invalid});
  }
  assert.equal(api.calls.filter(c => c.method === "POST").length,0);
  await parent.apply({...timed,reasonNote:"事".repeat(201)});
  assert.equal(api.calls.filter(c=>c.method==="POST").length,0);
  await parent.apply(timed);
  assert.equal(api.rows[0]?.reason_note,"模拟家庭安排");
  assert.equal(api.rows[0]?.start_time,"08:35");
  await staff.restore();
  assert.equal(staff.snapshot.requests[0]?.endTime, "11:10");
  await staff.review(LEAVE_ID, 1, "return");
  await parent.refresh();
  assert.equal(parent.snapshot.requests[0]?.startTime,"08:35");
  assert.equal(parent.snapshot.requests[0]?.reasonNote,"模拟家庭安排");
  await parent.resubmit(LEAVE_ID,2,{ ...timed, startTime:"09:15", reasonNote:"模拟修改事由" });
  await staff.refresh();
  assert.equal(staff.snapshot.requests[0]?.startTime,"09:15");
  assert.equal(staff.snapshot.requests[0]?.reasonNote,"模拟修改事由");
  await staff.review(LEAVE_ID,3,"confirm");
  await parent.refresh();
  assert.equal(parent.snapshot.requests[0]?.status,"CONFIRMED");
  assert.equal(parent.snapshot.requests[0]?.endTime,"11:10");
  delete api.rows[0]!.end_time;
  await parent.refresh();
  assert.equal(parent.snapshot.status,"ERROR");
  delete api.rows[0]!.start_time;
  api.rows[0]!.student_display_ref = "时段假 09:15–11:10 · 模拟学生";
  await parent.refresh();
  assert.equal(parent.snapshot.requests[0]?.startTime, "09:15");
  assert.equal(parent.snapshot.requests[0]?.endTime, "11:10");
  api.rows[0]!.student_display_ref = "时段假 11:10–09:15 · 模拟学生";
  await parent.refresh();
  assert.equal(parent.snapshot.status,"ERROR");
  assert.equal(parent.snapshot.requests.length,0);
});

test("leave transport restricts to the same-origin invite proxy, exact roles, methods, and paths", async () => {
  const sent: string[] = [];
  const fetcher: typeof fetch = async (url, init) => {
    sent.push(String(url));
    assert.equal(init?.credentials, "same-origin");
    assert.equal(init?.cache, "no-store");
    assert.equal(init?.redirect, "error");
    assert.equal(new Headers(init?.headers).has("authorization"), false);
    return Response.json({ data: {} });
  };
  const parent = createLeaveTransport("parent", "http://127.0.0.1:3000", fetcher);
  assert.equal((await parent("/api-local/identity/login", { method: "POST" })).status, 200);
  assert.equal((await parent("/api-local/guardian-relationships")).status, 200);
  for (const path of [
    "https://example.com/api-local/parent/leave-requests",
    "/api-local/staff/leave-requests",
    "/api-local/parent/leave-requests?campus_id=other",
    "/api-local/staff/leave-requests/00000000-0000-4000-8000-000000000123/review",
    "/api-local/parent/leave-requests/00000000-0000-4000-8000-000000000123/publish",
  ])
    assert.equal((await parent(path, { method: "POST" })).status, 403);
  assert.equal(sent.length, 2);
  assert.doesNotThrow(() => createLeaveTransport("parent", "https://care.example.invalid"));
  assert.throws(() => createLeaveTransport("parent", "http://care.example.invalid"));
});

test("leave pages restore the server cookie session before loading authorized records", async () => {
  const api = createApi();
  const client = new LeaveClient({
    role: "parent",
    baseUrl: "http://127.0.0.1:3000",
    fetcher: api.fetcher("parent"),
  });
  const restore = (client as unknown as { restore(): Promise<void> }).restore;
  assert.equal(typeof restore, "function", "leave pages need a cookie-session restore operation");
  await restore.call(client);
  assert.equal(client.snapshot.status, "READY");
  assert.equal(client.snapshot.role, "parent");
  assert.equal(client.snapshot.bindings.length, 1);
  assert.equal(new URL(api.calls[0]!.url).pathname, "/api-local/me");
  assert.ok(!api.calls.some((call) => call.url.endsWith("/identity/login")));
});

test("an expired restored session stays anonymous and never reads child records", async () => {
  const paths: string[] = [];
  const client = new LeaveClient({
    role: "parent",
    baseUrl: "http://127.0.0.1:3000",
    fetcher: async (url) => {
      paths.push(new URL(String(url)).pathname);
      return Response.json({ error: { code: "UNAUTHENTICATED" } }, { status: 401 });
    },
  });
  const restore = (client as unknown as { restore(): Promise<void> }).restore;
  assert.equal(typeof restore, "function");
  await restore.call(client);
  assert.equal(client.snapshot.status, "IDLE");
  assert.equal(client.snapshot.role, null);
  assert.deepEqual(client.snapshot.requests, []);
  assert.deepEqual(paths, ["/api-local/me"]);
});

test("restoring leave access cannot combine incomplete membership grants", async () => {
  const paths: string[] = [];
  const client = new LeaveClient({
    role: "parent",
    baseUrl: "http://127.0.0.1:3000",
    fetcher: async (url) => {
      paths.push(new URL(String(url)).pathname);
      return Response.json({
        data: {
          actor_id: "00000000-0000-4000-8000-000000000401",
          display_name: "合成家长",
          memberships: [
            { status: "ACTIVE", capabilities: ["binding:read"] },
            { status: "ACTIVE", capabilities: ["leave:read", "leave:apply"] },
          ],
        },
      });
    },
  });
  await client.restore();
  assert.equal(client.snapshot.status, "DENIED");
  assert.deepEqual(client.snapshot.requests, []);
  assert.deepEqual(paths, ["/api-local/me"]);
});

test("leave logout does not claim success before the cookie proxy responds and permits retry", async () => {
  const api = createApi();
  const transport = api.fetcher("parent");
  let logoutAttempts = 0;
  const client = new LeaveClient({
    role: "parent",
    baseUrl: "http://127.0.0.1:3000",
    fetcher: async (url, init) => {
      if (String(url).endsWith("/logout")) {
        logoutAttempts += 1;
        if (logoutAttempts === 1) throw new Error("test-owned network failure");
      }
      return transport(url, init);
    },
  });
  await client.restore();
  await assert.rejects(client.logout());
  assert.equal(client.snapshot.role, "parent");
  assert.equal(client.snapshot.status, "ERROR");
  assert.deepEqual(client.snapshot.requests, []);
  await client.logout();
  assert.equal(logoutAttempts, 2);
  assert.equal(client.snapshot.role, null);
});

test("invite parent and staff clients share persistent leave submit, review, receipt, resubmit, and withdrawal", async () => {
  const api = createApi();
  const parent = new LeaveClient({
    role: "parent",
    baseUrl: "http://127.0.0.1:3000",
    fetcher: api.fetcher("parent"),
  });
  const staff = new LeaveClient({
    role: "staff",
    baseUrl: "http://127.0.0.1:3000",
    fetcher: api.fetcher("staff"),
  });

  await parent.login("synthetic-parent", "local-only-password");
  assert.equal(parent.snapshot.status, "READY");
  assert.equal(parent.snapshot.bindings.length, 1);
  assert.equal(parent.snapshot.requests.length, 0);
  await parent.apply({ ...input, bindingId: parent.snapshot.bindings[0]!.id });
  let row = parent.snapshot.requests[0]!;
  assert.equal(row.status, "SUBMITTED");
  assert.equal(
    api.calls.find((call) => call.url.endsWith("/parent/leave-requests") && call.method === "POST")
      ?.body &&
      (
        api.calls.find(
          (call) => call.url.endsWith("/parent/leave-requests") && call.method === "POST",
        )?.body as Record<string, unknown>
      ).student_id,
    STUDENT_ID,
  );

  await staff.login("synthetic-staff", "local-only-password");
  await staff.refresh();
  assert.equal(staff.snapshot.requests.length, 1);
  await staff.review(row.id, row.version, "return");
  await parent.refresh();
  row = parent.snapshot.requests[0]!;
  assert.equal(row.status, "RETURNED");
  await parent.acknowledge(row.id, row.version);
  assert.equal(parent.snapshot.requests[0]!.acknowledged, true);
  row = parent.snapshot.requests[0]!;
  await parent.resubmit(row.id, row.version, {
    ...input,
    startDate: "2026-10-22",
    endDate: "2026-10-23",
  });
  assert.equal(parent.snapshot.requests[0]!.status, "SUBMITTED");
  assert.equal(parent.snapshot.requests[0]!.acknowledged, false);
  row = parent.snapshot.requests[0]!;
  await staff.refresh();
  await staff.review(row.id, row.version, "confirm");
  await parent.refresh();
  row = parent.snapshot.requests[0]!;
  assert.equal(row.status, "CONFIRMED");
  await parent.acknowledge(row.id, row.version);
  assert.equal(parent.snapshot.requests[0]!.acknowledged, true);
  await parent.apply({
    ...input,
    startDate: "2026-10-25",
    endDate: "2026-10-25",
    bindingId: parent.snapshot.bindings[0]!.id,
  });
  assert.equal(parent.snapshot.status, "READY", parent.snapshot.message);
  row = parent.snapshot.requests.find((item) => item.status === "SUBMITTED")!;
  assert.ok(row, "撤回测试前应创建第二条待审核申请。");
  await parent.withdraw(row.id, row.version);
  assert.equal(parent.snapshot.requests.find((item) => item.id === row.id)!.status, "WITHDRAWN");

  assert.ok(api.calls.every((call) => call.credentials === "same-origin"));
  assert.ok(api.calls.every((call) => call.authorization === null));
  assert.ok(!JSON.stringify(parent.snapshot).includes(STUDENT_ID));
  assert.ok(!JSON.stringify(parent.snapshot).includes(RELATION_ID));
});

test("an invite lacking leave capability is denied before reading leave or guardian data", async () => {
  const calls: string[] = [];
  const fetcher: typeof fetch = async (input) => {
    const path = new URL(String(input)).pathname;
    calls.push(path);
    if (path.endsWith("/identity/login"))
      return Response.json({
        data: { token_type: "Bearer", expires_at: "2035-01-01T00:00:00.000Z" },
      });
    if (path.endsWith("/me"))
      return Response.json({
        data: {
          actor_id: "00000000-0000-4000-8000-000000000401",
          display_name: "无请假权限账号",
          memberships: [{ status: "ACTIVE", capabilities: ["care:read"] }],
        },
      });
    throw new Error("未授权账号不应读取业务资料");
  };
  const client = new LeaveClient({ role: "parent", baseUrl: "http://127.0.0.1:3000", fetcher });
  await assert.rejects(() => client.login("synthetic-no-leave", "local-only-password"));
  assert.equal(client.snapshot.status, "DENIED");
  assert.deepEqual(calls, ["/api-local/identity/login", "/api-local/me"]);
});

test("malformed leave response clears previously visible parent records", async () => {
  const api = createApi();
  const client = new LeaveClient({
    role: "parent",
    baseUrl: "http://127.0.0.1:3000",
    fetcher: api.fetcher("parent"),
  });
  await client.login("synthetic-parent", "local-only-password");
  await client.apply({ ...input, bindingId: client.snapshot.bindings[0]!.id });
  assert.equal(client.snapshot.requests.length, 1);
  api.setMalformedParentList(true);
  await client.refresh();
  assert.equal(client.snapshot.status, "ERROR");
  assert.equal(client.snapshot.bindings.length, 0);
  assert.equal(client.snapshot.requests.length, 0);
});

test("leave choices follow active relationships, never positional indices or reused IDs", async () => {
  const api = createApi();
  const parent = api.fetcher("parent");
  const relationship = (suffix: number, name: string, group: string) => ({
    id: RELATION_ID.slice(0, -1) + suffix,
    student_id: STUDENT_ID.slice(0, -1) + suffix,
    status: "ACTIVE", student_display_ref: name, class_ref: group,
  });
  const a = relationship(1, "模拟甲", "模拟一班");
  const b = relationship(2, "模拟乙", "模拟一班");
  const c = relationship(3, "模拟乙", "模拟二班");
  let active = [a, b, c];
  const posts: unknown[] = [];
  const client = new LeaveClient({
    role: "parent", baseUrl: "http://127.0.0.1:3000",
    fetcher: async (url, init) => {
      if (String(url).endsWith("/guardian-relationships")) {
        assert.equal(new Headers(init?.headers).get("x-guardian-display"),"1");
        return Response.json({ data: active });
      }
      if (init?.method === "POST") {
        posts.push(JSON.parse(String(init.body)).student_id);
        return Response.json({}, { status: 409 });
      }
      return parent(url, init);
    },
  });
  await client.restore();
  const bindingId = client.snapshot.bindings[1]!.id;
  active = [c, b];
  await client.refresh();
  assert.equal(client.snapshot.bindings[1]!.studentLabel, "模拟乙");
  active = [b, c];
  await client.refresh();
  assert.equal(client.snapshot.bindings[0]!.id, bindingId);
  assert.equal(client.snapshot.bindings[0]!.classLabel, "模拟一班");
  await client.apply({ ...input, bindingId });
  assert.deepEqual(posts, [b.student_id]);
  assert.equal(client.snapshot.status, "READY");
  assert.equal(client.snapshot.role, "parent");
  assert.match(client.snapshot.message, /重叠/);
  assert.ok(!JSON.stringify(client.snapshot).includes(b.id));
  assert.ok(!JSON.stringify(client.snapshot).includes(b.student_id));
  active = [c];
  await client.refresh();
  await client.apply({ ...input, bindingId });
  active = [{ ...b, id: a.id }, { ...c, class_ref: b.class_ref }];
  await client.refresh();
  await client.apply({ ...input, bindingId });
  await client.apply({ ...input, bindingId: client.snapshot.bindings[0]!.id });
  active = [{ ...b, student_display_ref:"" }];
  await client.refresh();
  assert.equal(client.snapshot.bindings[0]?.selectable,false);
  await client.apply({...input,bindingId:client.snapshot.bindings[0]!.id});
  assert.deepEqual(posts, [b.student_id], "撤销绑定、缺称呼和同名同班都不能误提交");
});

for (const [version, code] of [[1, "CONFLICT_STATE"], [3, "VERSION_MISMATCH"]] as const) {
  test(`staff approval reports ${code} without replaying a pending request`, async () => {
    const api = createApi();
    const staff = api.fetcher("staff");
    api.rows.push({
      id: LEAVE_ID, student_id: STUDENT_ID, start_date: input.startDate, end_date: input.endDate,
      reason_category: input.reason, status: "SUBMITTED", version: 1, acknowledged: false,
    });
    let posts = 0;
    const client = new LeaveClient({
      role: "staff", baseUrl: "http://127.0.0.1:3000",
      fetcher: async (url, init) => {
        if (init?.method !== "POST") return staff(url, init);
        posts++;
        api.rows[0]!.version = version;
        return Response.json({ error: { code } }, { status: 409 });
      },
    });
    await client.restore();
    await client.review(LEAVE_ID, 1, "confirm");
    assert.equal(posts, 1);
    const { status, requests, message } = client.snapshot;
    assert.equal(status, "READY");
    assert.equal(requests[0]?.status, "SUBMITTED");
    assert.equal(requests[0]?.version, version);
    if (code === "CONFLICT_STATE") {
      assert.match(message, /仍待审核/);
      assert.match(message, /考勤/);
      assert.doesNotMatch(message, /已变更|已处理|已撤回/);
    } else {
      assert.match(message, /已变更/);
      assert.doesNotMatch(message, /考勤/);
    }
  });
}

test("a competing staff review reloads the pending list once without replaying the change", async () => {
  const api = createApi();
  const staff = api.fetcher("staff");
  api.rows.push({ id: LEAVE_ID, student_id: STUDENT_ID, start_date: input.startDate,
    end_date: input.endDate, reason_category: input.reason, status: "SUBMITTED", version: 1, acknowledged: false });
  let posts = 0;
  const client = new LeaveClient({
    role: "staff", baseUrl: "http://127.0.0.1:3000",
    fetcher: async (url, init) => {
      if (init?.method !== "POST") return staff(url, init);
      posts++;
      api.rows.length = 0;
      return Response.json({}, { status: 409 });
    },
  });
  await client.restore();
  await client.review(LEAVE_ID, 1, "confirm");
  assert.equal(posts, 1);
  assert.equal(client.snapshot.status, "READY");
  assert.match(client.snapshot.message, /已处理/);
  assert.deepEqual(client.snapshot.requests, []);
});

test("temporary leave failures permit retry and expired or denied sessions clear all records", async () => {
  for (const status of [401, 403]) {
    const api = createApi();
    const parent = api.fetcher("parent");
    let failure = 0;
    const client = new LeaveClient({
      role: "parent", baseUrl: "http://127.0.0.1:3000",
      fetcher: async (url, init) =>
        failure ? Response.json({}, { status: failure }) : parent(url, init),
    });
    await client.restore();
    const bindingId = client.snapshot.bindings[0]!.id;
    failure = 503;
    await client.apply({ ...input, bindingId });
    assert.equal(client.snapshot.status, "ERROR");
    assert.equal(client.snapshot.role, "parent");
    failure = 0;
    await client.refresh();
    assert.equal(client.snapshot.status, "READY");
    assert.equal(client.snapshot.bindings[0]!.id, bindingId);
    failure = status;
    await client.refresh();
    assert.equal(client.snapshot.status, status === 403 ? "DENIED" : "IDLE");
    assert.equal(client.snapshot.role, null);
    assert.deepEqual(client.snapshot.requests, []);
    assert.deepEqual(client.snapshot.bindings, []);
  }
});
