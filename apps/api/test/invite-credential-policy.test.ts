import assert from "node:assert/strict";
import test from "node:test";
import { InviteAuthService, createInvitePasswordHash } from "../src/nest/invite-auth.service.js";
import { InMemoryInviteAccountStore } from "../src/nest/invite-account.store.js";
import { InMemoryInviteSessionStore } from "../src/nest/invite-session-store.js";

const actor = "00000000-0000-4000-8000-000000000123";
const tenant = "00000000-0000-4000-8000-000000000456";
const scope = { actor_id: actor, tenant_id: tenant, campus_ids: [], capabilities: ["memberships:manage"] } as const;
const oldPassword = "SyntheticLettersOnly";

test("new credentials allow long Unicode names and short or long letter/digit passwords; legacy credentials still work", async () => {
  const service = new InviteAuthService([{
    username: "abc",
    password_hash: await createInvitePasswordHash(oldPassword),
    identity: { actor_id: actor, display_name: "合成管理员" },
    memberships: [{ tenant_id: tenant, campus_ids: [], capabilities: ["memberships:manage"], status: "ACTIVE" }],
  }]);
  assert.equal((await service.login("  ABC ", oldPassword)).ok, true);
  const name = "😃".repeat(70) + " 日!Ab";
  const create = (username: string, password: string) => service.createManagedAccount({
    scope, username, password, role: "GUARDIAN", display_name: "合成家长",
  });
  for (const invalid of ["12345", "😀".repeat(5), "  İİİ  "]) {
    assert.equal((await create(invalid, "a1")).result.ok, false);
  }
  for (const invalid of ["abcdefghijk", "123456789", "中文🙂", ""]) {
    assert.equal((await create(name, invalid)).result.ok, false);
  }
  const { account, result } = await create("  " + name + "  ", "a1");
  assert.deepEqual(result, { ok: true });
  assert.equal(account?.username, name);
  assert(account);
  assert.equal((await service.login(name.toUpperCase(), "a1")).ok, true);
  assert.deepEqual((await create(name.toUpperCase(), "b2")).result, { ok: false, reason: "USERNAME_TAKEN" });
  const nextName = "改名😀 !X";
  assert.equal((await service.changeUsername(account.actor_id, "a1", "  " + nextName)).ok, true);
  assert.equal((await service.login(name, "a1")).ok, false);
  const longPassword = "😀!".repeat(400) + "b2";
  assert.equal((await service.changePassword(account.actor_id, "a1", longPassword)).ok, true);
  assert.equal((await service.login(nextName.toLowerCase(), longPassword)).ok, true);
  assert.equal((await service.changePassword(account.actor_id, longPassword, "LettersOnly")).ok, false);
});

test("an unconfigured service rejects persistent entries by default", async () => {
  const sessions = new InMemoryInviteSessionStore();
  const store = new InMemoryInviteAccountStore(sessions);
  const legacy = new InviteAuthService([{
    username: "old", password_hash: await createInvitePasswordHash(oldPassword),
    identity: { actor_id: actor, display_name: "合成管理员" },
    memberships: [{ tenant_id: tenant, campus_ids: [], capabilities: ["memberships:manage"], status: "ACTIVE" }],
  }], undefined, sessions, store);
  assert.equal((await legacy.login("old", oldPassword)).ok, true);
  const persisted = new InviteAuthService([], undefined, sessions, store, { actor_id: actor, tenant_id: tenant });
  const token = await persisted.login("old", oldPassword);
  assert(token.ok);
  const request = { headers: { authorization: "Bearer " + token.access_token }, query: {}, params: {} };
  const auth = await persisted.getTrustedAuthResult(request);
  assert(auth?.memberships[0]?.capabilities.includes("health:review"));
  assert(auth?.memberships[0]?.capabilities.includes("feedback:read"));
  const other = { ...scope, actor_id: "00000000-0000-4000-8000-000000000124" };
  for (const caller of [other, { ...scope, tenant_id: other.actor_id }]) {
    const created = await persisted.createManagedAccount({
      scope: caller, username: "second-admin", password: "a9", role: "INSTITUTION_ADMIN", display_name: "合成管理员",
    });
    assert.deepEqual(created.result, { ok: false, reason: "FORBIDDEN_SCOPE" });
    assert.deepEqual(await persisted.updateManagedAccountStatus({ scope: caller, target_actor_id: actor, status: "SUSPENDED" }),
      { ok: false, reason: "FORBIDDEN_SCOPE" });
    assert.deepEqual(await persisted.listManagedAccounts(caller), []);
  }
  assert.deepEqual(await persisted.updateManagedAccountStatus({ scope, target_actor_id: actor, status: "SUSPENDED" }),
    { ok: false, reason: "CANNOT_DISABLE_SELF" });
  assert.equal((await persisted.login("old", oldPassword)).ok, true);
  const empty = new InviteAuthService([], undefined, sessions, store);
  assert.equal(await empty.getTrustedAuthResult(request), undefined);
  assert.equal(await persisted.getTrustedAuthResult(request), undefined);
  assert.deepEqual(await empty.login("old", oldPassword), { ok: false, reason: "AUTH_NOT_CONFIGURED" });
});
