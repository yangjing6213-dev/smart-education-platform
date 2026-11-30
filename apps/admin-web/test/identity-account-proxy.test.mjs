import { fixtureFetch } from "../../../tests/e2e/helpers/website-role-fixture.mjs";
/* global Request, Response, Headers, process */
import assert from "node:assert/strict";
import test from "node:test";
import { URL } from "node:url";
import { GET, PATCH, POST } from "../src/app/api/admin/[...path]/handler.ts";

const token = "a".repeat(43);
const actorId = "00000000-0000-4000-8000-000000000001";
const tenantId = "00000000-0000-4000-8000-000000000064";
const requestId = "00000000-0000-4000-8000-000000000101";
const account = { actor_id: actorId, username: "institution.admin", display_name: "合成管理员甲", account_status: "ACTIVE", memberships: [{ tenant_id: tenantId, campus_ids: [], status: "ACTIVE", capabilities: ["identity:read", "memberships:manage"] }] };
const change = { id: requestId, actor_id: "00000000-0000-4000-8000-000000000002", display_name: "合成老师乙", tenant_id: tenantId, status: "PENDING", version: 1, created_at: "2026-11-14T00:00:00.000Z" };
const context = (path) => ({ params: Promise.resolve({ path }) });

function req(path, method = "GET", body, query = "") {
  return new Request("http://127.0.0.1:3000/api/admin/" + path.join("/") + query, {
    method,
    headers: {
      host: "127.0.0.1:3000",
      origin: "http://127.0.0.1:3000",
      cookie: `student_care_admin_session=${token}`,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function withApi(run) {
  const keys = ["NODE_ENV", "ADMIN_WEB_LOCAL_NEST_API", "ADMIN_WEB_NEST_API_BASE_URL"];
  const previous = keys.map((key) => [key, process.env[key]]);
  process.env.NODE_ENV = "development";
  process.env.ADMIN_WEB_LOCAL_NEST_API = "http://127.0.0.1:4321";
  delete process.env.ADMIN_WEB_NEST_API_BASE_URL;
  try { await run(); }
  finally { for (const [key, value] of previous) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } }
}

test("account proxy forwards own-account requests with cookie authentication and filters response fields", async (t) => withApi(async () => {
  const calls = [];
  t.mock.method(globalThis, "fetch", fixtureFetch("admin", async (url, init) => {
    calls.push({ url: String(url), init });
    if (new URL(String(url)).pathname.endsWith("profile-change-requests")) return Response.json({ data: [change] });
    if (new URL(String(url)).pathname.endsWith("/approve")) return Response.json({ data: { reviewed: true, status: "APPROVED", private: "drop" } });
    if (init.method === "GET") return Response.json({ data: { ...account, password_hash: "private", access_token: "private" } });
    return Response.json({ data: { changed: true, reauthentication_required: true, access_token: "private" } });
  }));
  const getPath = ["identity", "account"];
  const profile = await GET(req(getPath), context(getPath));
  assert.equal(profile.status, 200);
  assert.deepEqual(await profile.json(), { data: account });
  const changePath = ["identity", "profile-change-requests"];
  const list = await GET(req(changePath, "GET", undefined, `?tenant_id=${tenantId}`), context(changePath));
  assert.deepEqual(await list.json(), { data: [change] });
  const patchPath = ["identity", "account", "username"];
  const changed = await PATCH(req(patchPath, "PATCH", { current_password: "synthetic-current-password", new_username: "admin.next" }), context(patchPath));
  assert.deepEqual(await changed.json(), { data: { changed: true, reauthentication_required: true } });
  assert.match(changed.headers.get("set-cookie") ?? "", /Max-Age=0/u);
  const approvePath = ["identity", "profile-change-requests", requestId, "approve"];
  const approved = await POST(req(approvePath, "POST", { expected_version: 1 }, `?tenant_id=${tenantId}`), context(approvePath));
  assert.deepEqual(await approved.json(), { data: { reviewed: true, status: "APPROVED" } });
  for (const call of calls) {
    const headers = new Headers(call.init.headers);
    assert.equal(headers.get("authorization"), `Bearer ${token}`);
    assert.equal(headers.has("cookie"), false);
    assert.equal(headers.has("x-tenant-id"), false);
    assert.equal(call.init.cache, "no-store");
    assert.equal(call.init.redirect, "error");
  }
}));

test("account proxy rejects cross-tenant query, malformed writes and unlisted actions before forwarding", async (t) => withApi(async () => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", fixtureFetch("admin", async () => { calls++; return Response.json({ data: account }); }));
  const list = ["identity", "profile-change-requests"];
  assert.equal((await GET(req(list, "GET", undefined, "?tenant_id=forged&campus_id=forged"), context(list))).status, 400);
  const profile = ["identity", "account", "profile"];
  assert.equal((await PATCH(req(profile, "PATCH", { display_name: "含越界claim", role: "ADMIN" }), context(profile))).status, 400);
  const action = ["identity", "account", "delete"];
  assert.equal((await POST(req(action, "POST", {}), context(action))).status, 404);
  assert.equal(calls, 0);
}));

test("managed account proxy validates scoped writes and removes password fields from responses", async (t) => withApi(async () => {
  const calls = [];
  t.mock.method(globalThis, "fetch", fixtureFetch("admin", async (url, init) => {
    calls.push({ url: String(url), init });
    const pathname = new URL(String(url)).pathname;
    if (pathname.endsWith("/status"))
      return Response.json({ data: { updated: true, status: "SUSPENDED", password_hash: "drop" } });
    if (pathname.endsWith("managed-accounts")) {
      const record = { actor_id: "00000000-0000-4000-8000-000000000202", username: "staff.demo", display_name: "合成老师", account_status: "ACTIVE", role: "STAFF", password: "drop", password_hash: "drop" };
      return init.method === "GET"
        ? Response.json({ data: [record] })
        : Response.json({ data: record }, { status: 201 });
    }
    return Response.json({ data: {} });
  }));

  const listPath = ["identity", "managed-accounts"];
  const listed = await GET(req(listPath, "GET", undefined, `?tenant_id=${tenantId}`), context(listPath));
  assert.equal(listed.status, 200);
  assert.deepEqual(await listed.json(), {
    data: [{ actor_id: "00000000-0000-4000-8000-000000000202", username: "staff.demo", display_name: "合成老师", account_status: "ACTIVE", role: "STAFF" }],
  });

  const created = await POST(req(listPath, "POST", {
    username: "staff.demo",
    display_name: "合成老师",
    role: "STAFF",
    password: "trial-123",
  }, `?tenant_id=${tenantId}`), context(listPath));
  assert.equal(created.status, 201);
  assert.deepEqual(await created.json(), {
    data: { actor_id: "00000000-0000-4000-8000-000000000202", username: "staff.demo", display_name: "合成老师", account_status: "ACTIVE", role: "STAFF" },
  });

  const statusPath = ["identity", "managed-accounts", "00000000-0000-4000-8000-000000000202", "status"];
  const suspended = await PATCH(req(statusPath, "PATCH", { status: "SUSPENDED" }, `?tenant_id=${tenantId}`), context(statusPath));
  assert.equal(suspended.status, 200);
  assert.deepEqual(await suspended.json(), { data: { updated: true, status: "SUSPENDED" } });
  assert.equal(calls.length, 3);
  assert.equal(calls[1]?.init.body, JSON.stringify({ username: "staff.demo", display_name: "合成老师", role: "STAFF", password: "trial-123" }));
}));

test("account proxy handles six Unicode characters, long names and short mixed passwords", async (t) => withApi(async () => {
  const list = ["identity", "managed-accounts"];
  const passwordPath = ["identity", "account", "password"];
  const usernamePath = ["identity", "account", "username"];
  const longName = "校园老师".repeat(40);
  let calls = 0;
  t.mock.method(globalThis, "fetch", fixtureFetch("admin", async (_url, init) => {
    calls++;
    if (init.method === "GET") return Response.json({ data: { ...account, username: longName } });
    const body = JSON.parse(init.body);
    if (body.role) return Response.json({ data: { ...account, username: body.username, role: body.role } }, { status: 201 });
    return Response.json({ data: { changed: true, reauthentication_required: true } });
  }));
  const create = (username, password) => POST(req(list, "POST", { username, display_name: "合成测试", role: "STAFF", password }, `?tenant_id=${tenantId}`), context(list));
  const editPassword = (new_password) => POST(req(passwordPath, "POST", { current_password: "legacy", new_password }), context(passwordPath));
  const editName = (new_username) => PATCH(req(usernamePath, "PATCH", { current_password: "legacy", new_username }), context(usernamePath));
  for (const pair of [["😀😀😀😀😀", "a1"], [longName, "123456789"], [longName, "abcdefgh"]]) {
    assert.equal((await create(...pair)).status, 400);
  }
  assert.equal((await editName("  12345  ")).status, 400);
  assert.equal((await editPassword("abcdefgh")).status, 400);
  assert.equal(calls, 0);
  assert.equal((await create("一二三四五六", "a1")).status, 201);
  assert.equal((await create(longName, "abcd1".repeat(80))).status, 201);
  assert.equal((await editPassword("a1")).status, 200);
  assert.equal((await editName(longName)).status, 200);
  const path = ["identity", "account"];
  assert.equal((await (await GET(req(path), context(path))).json()).data.username, longName);
}));

test("managed account proxy rejects untrusted campus and capability fields before forwarding", async (t) => withApi(async () => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", fixtureFetch("admin", async () => { calls++; return Response.json({ data: [] }); }));
  const listPath = ["identity", "managed-accounts"];
  const statusPath = ["identity", "managed-accounts", actorId, "status"];
  assert.equal((await GET(req(listPath, "GET", undefined, `?tenant_id=${tenantId}&campus_id=${actorId}`), context(listPath))).status, 400);
  assert.equal((await POST(req(listPath, "POST", { username: "staff.demo", display_name: "老师", role: "STAFF", password: "trial-123", campus_ids: [actorId] }, `?tenant_id=${tenantId}`), context(listPath))).status, 400);
  assert.equal((await PATCH(req(statusPath, "PATCH", { status: "ACTIVE", capabilities: ["memberships:manage"] }, `?tenant_id=${tenantId}`), context(statusPath))).status, 400);
  assert.equal(calls, 0);
}));

test("shared website identity includes its validated actor and excludes credentials", async (t) => withApi(async () => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ data: { ...account, access_token: "private" } }));
  const response = await GET(req(["me"]), context(["me"]));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.data.actor_id, actorId);
  assert.equal("access_token" in body.data, false);
}));
