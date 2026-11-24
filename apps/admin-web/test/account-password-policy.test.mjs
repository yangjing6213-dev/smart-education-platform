import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import test from "node:test";

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const [accountPanel, proxy] = await Promise.all([
  readFile(resolve(packageRoot, "src/app/admin/account/account-panel.tsx"), "utf8"),
  readFile(resolve(packageRoot, "src/app/api/admin/[...path]/handler.ts"), "utf8"),
]);

test("admin web password form and account proxy accept the shared 8 to 128 character rule", () => {
  assert.match(accountPanel, /id="admin-account-new-password"[^\n]*minLength=\{8\}[^\n]*maxLength=\{128\}/u);
  assert.doesNotMatch(accountPanel, /minLength=\{12\}/u);
  assert.match(proxy, /value\.new_password\.length >= 8[\s\S]{0,90}value\.new_password\.length <= 128/u);
});
