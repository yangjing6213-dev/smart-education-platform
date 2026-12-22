import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import test from "node:test";
import "./invite-credential-policy.test.js";
import { createInvitePasswordHash, InviteAuthService } from "../src/nest/invite-auth.service.js";
import { createApiApp } from "../src/nest/api-app.js";
import type { InviteAccountConfiguration } from "../src/nest/invite-auth.service.js";

const TENANT_ID = "00000000-0000-4000-8000-000000000101";
const CAMPUS_ID = "00000000-0000-4000-8000-000000000102";
const PARENT_ID = "00000000-0000-4000-8000-000000000103";
const STAFF_ID = "00000000-0000-4000-8000-000000000104";
const ADMIN_ID = "00000000-0000-4000-8000-000000000105";
const INITIAL_PASSWORD = "Synthetic-Account-Password-2026!";

function account(
  username: string,
  actorId: string,
  displayName: string,
  passwordHash: string,
  capabilities: readonly string[],
): InviteAccountConfiguration {
  return {
    username,
    password_hash: passwordHash,
    identity: { actor_id: actorId, display_name: displayName },
    memberships: [
      {
        tenant_id: TENANT_ID,
        campus_ids: [CAMPUS_ID],
        status: "ACTIVE",
        capabilities,
      },
    ],
  } as InviteAccountConfiguration;
}

async function withIdentityApp(
  run: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const passwordHash = await createInvitePasswordHash(INITIAL_PASSWORD);
  const service = new InviteAuthService([
    account("parent.demo", PARENT_ID, "模拟家长", passwordHash, [
      "identity:read",
      "memberships:read",
      "binding:apply",
      "learning:summary",
      "leave:apply",
    ]),
    account("staff.demo", STAFF_ID, "模拟员工", passwordHash, [
      "identity:read",
      "memberships:read",
      "care:write",
      "daily:create",
    ]),
    account("admin.demo", ADMIN_ID, "模拟管理员", passwordHash, [
      "identity:read",
      "memberships:read",
      "memberships:manage",
      "learning:institution-setting",
      "care:review",
    ]),
  ]);
  const app = await createApiApp({ inviteAuthService: service });
  try {
    await app.listen(0, "127.0.0.1");
    const address = app.getHttpServer().address() as AddressInfo;
    assert.equal(address.address, "127.0.0.1");
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await app.close();
  }
}

async function call(
  baseUrl: string,
  method: string,
  path: string,
  body?: unknown,
  token?: string,
  organization?: string,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      connection: "close",
      ...(organization ? { "x-organization-selection": organization } : {}),
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

async function login(baseUrl: string, username: string, password: string): Promise<string> {
  const response = await call(baseUrl, "POST", "/identity/login", { username, password });
  assert.equal(response.status, 200);
  return String((response.body.data as { access_token: string }).access_token);
}

test("HTTP login, rename and password change accept Unicode names and uncapped mixed passwords", async () => {
  await withIdentityApp(async (baseUrl) => {
    const name = "😀 A!日文".repeat(30);
    const token = await login(baseUrl, "parent.demo", INITIAL_PASSWORD);
    assert.equal((await call(baseUrl, "PATCH", "/identity/account/username",
      { current_password: INITIAL_PASSWORD, new_username: name }, token)).status, 200);
    let current = await login(baseUrl, name.toLowerCase(), INITIAL_PASSWORD);
    const invalid = await call(baseUrl, "POST", "/identity/account/password",
      { current_password: INITIAL_PASSWORD, new_password: "lettersonly" }, current);
    assert.equal(invalid.status, 400);
    assert.match((invalid.body.error as { message: string }).message, /英文字母.*数字/);
    const longPassword = "abc".repeat(80) + "3";
    assert.equal((await call(baseUrl, "POST", "/identity/account/password",
      { current_password: INITIAL_PASSWORD, new_password: longPassword }, current)).status, 200);
    current = await login(baseUrl, name, longPassword);
    assert.equal((await call(baseUrl, "POST", "/identity/account/password",
      { current_password: longPassword, new_password: "X8" }, current)).status, 200);
    await login(baseUrl, name, "X8");
  });
});

test("identity account center shares profile and securely changes credentials and sessions", async () => {
  await withIdentityApp(async (baseUrl) => {
    const anonymous = await call(baseUrl, "GET", "/me");
    assert.equal(anonymous.status, 401);

    const parentToken = await login(baseUrl, "parent.demo", INITIAL_PASSWORD);
    const initial = await call(baseUrl, "GET", "/identity/account", undefined, parentToken);
    assert.equal(initial.status, 200);
    assert.equal((initial.body.data as { username: string }).username, "parent.demo");

    const forged = await call(
      baseUrl,
      "PATCH",
      "/identity/account/profile",
      { display_name: "冒名修改", actor_id: STAFF_ID, tenant_id: TENANT_ID },
      parentToken,
    );
    assert.equal(forged.status, 400);
    const unchanged = await call(baseUrl, "GET", "/me", undefined, parentToken);
    assert.equal((unchanged.body.data as { display_name: string }).display_name, "模拟家长");

    const profile = await call(
      baseUrl,
      "PATCH",
      "/identity/account/profile",
      { display_name: "家长新名称" },
      parentToken,
    );
    assert.equal(profile.status, 200);
    const afterProfile = await call(baseUrl, "GET", "/me", undefined, parentToken);
    assert.equal((afterProfile.body.data as { display_name: string }).display_name, "家长新名称");

    const duplicate = await call(
      baseUrl,
      "PATCH",
      "/identity/account/username",
      { current_password: INITIAL_PASSWORD, new_username: "STAFF.DEMO" },
      parentToken,
    );
    assert.equal(duplicate.status, 409);

    const badPassword = await call(
      baseUrl,
      "POST",
      "/identity/account/password",
      { current_password: "incorrect-password", new_password: "New-Synthetic-Password-2026!" },
      parentToken,
    );
    assert.equal(badPassword.status, 401);

    const usernameUpdate = await call(
      baseUrl,
      "PATCH",
      "/identity/account/username",
      { current_password: INITIAL_PASSWORD, new_username: "parent.renamed" },
      parentToken,
    );
    assert.equal(usernameUpdate.status, 200);
    assert.equal((await call(baseUrl, "GET", "/me", undefined, parentToken)).status, 401);
    assert.equal((await call(baseUrl, "POST", "/identity/login", {
      username: "parent.demo",
      password: INITIAL_PASSWORD,
    })).status, 401);

    const renamedToken = await login(baseUrl, "PARENT.RENAMED", INITIAL_PASSWORD);
    const passwordUpdate = await call(
      baseUrl,
      "POST",
      "/identity/account/password",
      { current_password: INITIAL_PASSWORD, new_password: "New-Synthetic-Password-2026!" },
      renamedToken,
    );
    assert.equal(passwordUpdate.status, 200);
    assert.equal((await call(baseUrl, "GET", "/me", undefined, renamedToken)).status, 401);
    assert.equal((await call(baseUrl, "POST", "/identity/login", {
      username: "parent.renamed",
      password: INITIAL_PASSWORD,
    })).status, 401);

    const firstSession = await login(baseUrl, "parent.renamed", "New-Synthetic-Password-2026!");
    const secondSession = await login(baseUrl, "parent.renamed", "New-Synthetic-Password-2026!");
    const logoutAll = await call(baseUrl, "POST", "/identity/account/logout-all", {}, firstSession);
    assert.equal(logoutAll.status, 200);
    assert.equal((await call(baseUrl, "GET", "/me", undefined, firstSession)).status, 401);
    assert.equal((await call(baseUrl, "GET", "/me", undefined, secondSession)).status, 401);
  });
});

test("staff display-name changes require an authorized same-tenant admin review", async () => {
  await withIdentityApp(async (baseUrl) => {
    const staffToken = await login(baseUrl, "staff.demo", INITIAL_PASSWORD);
    const request = await call(
      baseUrl,
      "POST",
      "/identity/account/profile-change-requests",
      { tenant_id: TENANT_ID, display_name: "员工申请新名称" },
      staffToken,
    );
    assert.equal(request.status, 201);
    const requestId = String((request.body.data as { id: string }).id);
    const staffBeforeReview = await call(baseUrl, "GET", "/me", undefined, staffToken);
    assert.equal((staffBeforeReview.body.data as { display_name: string }).display_name, "模拟员工");

    const adminToken = await login(baseUrl, "admin.demo", INITIAL_PASSWORD);
    const queue = await call(
      baseUrl,
      "GET",
      `/identity/profile-change-requests?tenant_id=${TENANT_ID}`,
      undefined,
      adminToken,
    );
    assert.equal(queue.status, 200);
    assert.ok(Array.isArray(queue.body.data));

    const reviewed = await call(
      baseUrl,
      "POST",
      `/identity/profile-change-requests/${requestId}/approve?tenant_id=${TENANT_ID}`,
      { expected_version: 1 },
      adminToken,
    );
    assert.equal(reviewed.status, 200);
    const staffAfterReview = await call(baseUrl, "GET", "/me", undefined, staffToken);
    assert.equal((staffAfterReview.body.data as { display_name: string }).display_name, "员工申请新名称");
  });
});

test("institution admins can create, list, suspend, and restore scoped invite accounts", async () => {
  await withIdentityApp(async (baseUrl) => {
    const adminToken = await login(baseUrl, "admin.demo", INITIAL_PASSWORD);
    const parentList = await call(
      baseUrl,
      "GET",
      `/identity/managed-accounts?tenant_id=${TENANT_ID}`,
      undefined,
      await login(baseUrl, "parent.demo", INITIAL_PASSWORD),
    );
    assert.equal(parentList.status, 403);

    const wrongTenantList = await call(
      baseUrl,
      "GET",
      "/identity/managed-accounts?tenant_id=00000000-0000-4000-8000-000000000201",
      undefined,
      adminToken,
    );
    assert.equal(wrongTenantList.status, 403);

    const created = await call(
      baseUrl,
      "POST",
      `/identity/managed-accounts?tenant_id=${TENANT_ID}`,
      {
        username: "parent.created",
        display_name: "合成家长",
        role: "GUARDIAN",
        password: "Trial-2026",
      },
      adminToken,
    );
    assert.equal(created.status, 201);
    const createdActorId = (created.body.data as { actor_id: string }).actor_id;

    const listed = await call(
      baseUrl,
      "GET",
      `/identity/managed-accounts?tenant_id=${TENANT_ID}`,
      undefined,
      adminToken,
    );
    assert.equal(listed.status, 200);
    const accounts = listed.body.data as Array<Record<string, unknown>>;
    const parent = accounts.find((value) => value.actor_id === createdActorId);
    assert.deepEqual(
      parent && Object.keys(parent).sort(),
      ["account_status", "actor_id", "display_name", "role", "username"],
    );
    assert.equal(parent?.role, "GUARDIAN");
    assert.equal("password_hash" in (parent ?? {}), false);

    const selfSuspend = await call(
      baseUrl,
      "PATCH",
      `/identity/managed-accounts/${ADMIN_ID}/status?tenant_id=${TENANT_ID}`,
      { status: "SUSPENDED" },
      adminToken,
    );
    assert.equal(selfSuspend.status, 409);
    assert.equal((selfSuspend.body.error as { code: string }).code, "CANNOT_DISABLE_SELF");

    const createdToken = await login(baseUrl, "parent.created", "Trial-2026");
    const membership = await call(baseUrl, "GET", "/me", undefined, createdToken);
    assert.equal(membership.status, 200);
    assert.deepEqual(
      ((membership.body.data as { memberships: Array<{ capabilities: string[] }> }).memberships[0])
        ?.capabilities.includes("memberships:manage"),
      false,
    );

    const suspended = await call(
      baseUrl,
      "PATCH",
      `/identity/managed-accounts/${createdActorId}/status?tenant_id=${TENANT_ID}`,
      { status: "SUSPENDED" },
      adminToken,
    );
    assert.equal(suspended.status, 200);
    assert.equal((await call(baseUrl, "GET", "/me", undefined, createdToken)).status, 401);
    assert.equal((await call(baseUrl, "POST", "/identity/login", {
      username: "parent.created",
      password: "Trial-2026",
    })).status, 401);

    const restored = await call(
      baseUrl,
      "PATCH",
      `/identity/managed-accounts/${createdActorId}/status?tenant_id=${TENANT_ID}`,
      { status: "ACTIVE" },
      adminToken,
    );
    assert.equal(restored.status, 200);
    assert.equal((await call(baseUrl, "POST", "/identity/login", {
      username: "parent.created",
      password: "Trial-2026",
    })).status, 200);
  });
});

test("revoking an invited account removes access and listing without permitting a restore", async () => {
  await withIdentityApp(async (baseUrl) => {
    const admin = await login(baseUrl, "admin.demo", INITIAL_PASSWORD);
    const listing = "/identity/managed-accounts?tenant_id=" + TENANT_ID;
    const created = await call(baseUrl, "POST", listing, {
      username: "staff.archive.qa", display_name: "虚构待删除老师", role: "STAFF", password: "Trial-2026",
    }, admin);
    assert.equal(created.status, 201);
    const id = (created.body.data as { actor_id: string }).actor_id;
    const path = "/identity/managed-accounts/" + id + "/status?tenant_id=" + TENANT_ID;
    const session = await login(baseUrl, "staff.archive.qa", "Trial-2026");
    assert.equal((await call(baseUrl, "PATCH", path, { status: "REVOKED" }, session)).status, 403);
    assert.equal((await call(baseUrl, "PATCH", path, { status: "REVOKED" }, admin)).status, 200);
    assert.equal((await call(baseUrl, "GET", "/me", undefined, session)).status, 401);
    const rows = (await call(baseUrl, "GET", listing, undefined, admin)).body.data as { actor_id: string }[];
    assert(!rows.some((account) => account.actor_id === id));
    assert.equal((await call(baseUrl, "PATCH", path, { status: "ACTIVE" }, admin)).status, 404);
  });
});

test("teacher start date is validated and only included in the teacher's own account", async () => {
  await withIdentityApp(async (baseUrl) => {
    const admin = await login(baseUrl, "admin.demo", INITIAL_PASSWORD);
    const payload = { username: "staff.dated", display_name: "合成排班老师", role: "STAFF",
      password: "Trial-2026", staff_start_date: "2026-12-11" };
    const url = "/identity/managed-accounts?tenant_id=" + TENANT_ID;
    assert.equal((await call(baseUrl, "POST", url, { ...payload, staff_start_date: "2026-02-30" }, admin)).status, 400);
    assert.equal((await call(baseUrl, "POST", url, { ...payload, role: "GUARDIAN" }, admin)).status, 400);
    assert.equal((await call(baseUrl, "POST", url, payload, admin)).status, 201);
    const staff = await login(baseUrl, payload.username, payload.password);
    const own = await call(baseUrl, "GET", "/identity/account", undefined, staff);
    assert.equal(own.status, 200);
    assert.equal((own.body.data as Record<string, unknown>).staff_start_date, "2026-12-11");
    const manager = await call(baseUrl, "GET", "/identity/account", undefined, admin);
    assert.equal((manager.body.data as Record<string, unknown>).staff_start_date, undefined);
  });
});

test("HTTP model key reauthentication checks the current administrator, scope and failure limit without changing the session", async () => {
  await withIdentityApp(async (base) => {
    const path = "/identity/account/verify-model-access";
    const admin = await login(base, "admin.demo", INITIAL_PASSWORD);
    const parent = await login(base, "parent.demo", INITIAL_PASSWORD);
    const password = { current_password: INITIAL_PASSWORD };
    const check = (token: string, data: unknown, org = TENANT_ID) =>
      call(base, "POST", path, data, token, org);
    assert.equal((await call(base, "POST", path, password)).status, 401);
    assert.equal((await check(parent, password)).status, 403);
    assert.equal((await check(admin, password, CAMPUS_ID)).status, 403);
    assert.equal((await check(admin, { ...password, actor_id: ADMIN_ID })).status, 400);
    const ok = await check(admin, password);
    assert.equal(ok.status, 200);
    assert.deepEqual(ok.body.data, { verified: true, actor_id: ADMIN_ID, tenant_id: TENANT_ID });
    assert.equal(JSON.stringify(ok.body).includes(INITIAL_PASSWORD), false);
    for (let attempt = 0; attempt < 5; attempt++) {
      const denied = await check(admin, { current_password: "wrong-synthetic-input" });
      assert.equal(denied.status, 401);
      assert.equal((denied.body.error as { code: string }).code, "REAUTH_FAILED");
    }
    assert.equal((await check(admin, password)).status, 429);
    assert.equal((await call(base, "GET", "/identity/account", undefined, admin)).status, 200);
  });
});
