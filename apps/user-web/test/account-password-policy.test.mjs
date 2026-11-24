import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import test from "node:test";

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const accountPanel = await readFile(resolve(packageRoot, "src/app/web/account/account-panel.tsx"), "utf8");

test("user web password form accepts the shared 8 to 128 character rule", () => {
  assert.match(accountPanel, /id="account-new-password"[^\n]*minLength=\{8\}[^\n]*maxLength=\{128\}/u);
  assert.doesNotMatch(accountPanel, /minLength=\{12\}/u);
});
