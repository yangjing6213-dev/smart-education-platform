import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import test from "node:test";

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const [accountPanel, managedPanel] = await Promise.all([
  readFile(resolve(packageRoot, "src/app/admin/account/account-panel.tsx"), "utf8"),
  readFile(resolve(packageRoot, "src/app/admin/accounts/managed-accounts-panel.tsx"), "utf8"),
]);

for (const [form, panel] of [["admin-account", accountPanel], ["managed-account", managedPanel]]) {
  test(form + " enforces the same account policy as the API", () => {
    const id = form === "managed-account" ? form : form + "-new";
    for (const [field, allowed, denied] of [
      ["username", ["教师校区测试六", "一".repeat(150), "A + B 6"], ["五个汉字呀", "    12345   ", "😀😀😀😀😀"]],
      ["password", ["a1", "123!a", "Z".repeat(170) + "0"], ["abcdef", "123456", "中文"]],
    ]) {
      const tag = panel.match(new RegExp('<input[^>]*id="' + id + '-' + field + '"[\\s\\S]*?(?=\\s/>)', "s"));
      assert.ok(tag, field + " field missing");
      assert.doesNotMatch(tag[0], /(?:maxLength|minLength)=/u);
      const pattern = /pattern="([^"]+)"/u.exec(tag[0]);
      assert.ok(pattern, field + " pattern missing");
      const valid = new RegExp("^(?:" + pattern[1] + ")$", "v");
      for (const value of allowed) assert.ok(valid.test(value), field + " should accept this input");
      for (const value of denied) assert.ok(!valid.test(value), field + " should reject this input");
    }
  });
}
