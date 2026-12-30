import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { URL } from "node:url";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("account route is registered and accessible from both authenticated role homes", async () => {
  const [config, account, parent, staff, menu] = await Promise.all([
    read("../src/app.config.ts"),
    read("../src/pages/account/index.tsx"),
    read("../src/pages/parent/home/index.tsx"),
    read("../src/pages/staff/workbench/index.tsx"),
    read("../src/components/staff-menu.ts"),
  ]);
  assert.match(config, /"pages\/account\/index"/u);
  assert.match(parent, /pages\/account\/index/u);
  assert.match(staff, /staffEntries\(services/u);
  assert.match(menu, /\["\/pages\/account\/index", "我的账号"\]/u);
  assert.doesNotMatch(staff, /退出登录|staff-utility-actions/u);
  assert.match(account, /inviteSession\.getAuthenticated\("\/identity\/account"\)/u);
  assert.match(account, /inviteSession\.patchAuthenticated\("\/identity\/account\/profile"/u);
  assert.match(account, /inviteSession\.postAuthenticated\("\/identity\/account\/profile-change-requests"/u);
  assert.match(account, /inviteSession\.patchAuthenticated\("\/identity\/account\/username"/u);
  assert.match(account, /inviteSession\.postAuthenticated\("\/identity\/account\/password"/u);
  assert.match(account, /inviteSession\.postAuthenticated\("\/identity\/account\/logout-all"/u);
  assert.match(account, /所属机构/u);
  assert.doesNotMatch(account, /申请所属机构|机构范围/u);
  assert.match(account, /退出当前设备/u);
  assert.match(account, /退出所有设备/u);
  assert.doesNotMatch(account, /actor_id\s*:\s*account\.actor_id|tenant_id\s*:\s*.*input/u);
});

test("account changes count trimmed Unicode characters and accept mixed passwords", async () => {
  const policy = await import("../src/auth/invite-session.ts");
  assert.equal(policy.isNewUsernameValid("  😀😀😀😀😀  "), false);
  assert.equal(policy.isNewUsernameValid("  😀😀😀😀😀😀  "), true);
  assert.equal(policy.isNewUsernameValid("学".repeat(180)), true);
  for (const value of ["", "ABCDE!", "12345", "你好1"]) {
    assert.equal(policy.isNewPasswordValid(value), false);
  }
  for (const value of ["A1", "内.a7 !", "1" + "b".repeat(200)]) {
    assert.equal(policy.isNewPasswordValid(value), true);
  }
});

test("account changes apply the new policy and credential inputs allow long values", async () => {
  const account = await read("../src/pages/account/index.tsx");
  const login = await read("../src/pages/auth/login/index.tsx");
  assert.match(account, /isNewUsernameValid\(newUsername\)/);
  assert.match(account, /isNewPasswordValid\(newPassword\)/);
  const credentialInputs = [
    [account, ["newUsername", "newPassword", "usernameCurrentPassword", "passwordCurrentPassword"]],
    [login, ["username", "password"]],
  ];
  for (const [source, values] of credentialInputs) {
    const fields = source.match(/<Input\b.*?\/>/gs) ?? [];
    for (const value of values) {
      const field = fields.find(field => field.includes("value={" + value + "}"));
      assert.ok(field?.includes("maxlength={-1}"), value);
    }
  }
});
