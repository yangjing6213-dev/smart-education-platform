import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import test from "node:test";

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const accountPanel = await readFile(resolve(packageRoot, "src/app/web/account/account-panel.tsx"), "utf8");

test("user account form enforces the same policy as the API", () => {
  for (const [field, allowed, denied] of [
    ["username", ["教师校区测试六", "一".repeat(150), "A + B 6"], ["五个汉字呀", "    12345   ", "😀😀😀😀😀"]],
    ["password", ["a1", "123!a", "Z".repeat(170) + "0"], ["abcdef", "123456", "中文"]],
  ]) {
    const tag = accountPanel.match(new RegExp('<input[^>]*id="account-new-' + field + '"[\\s\\S]*?(?=\\s/>)', "s"));
    assert.ok(tag, field + " field missing");
    assert.doesNotMatch(tag[0], /(?:maxLength|minLength)=/u);
    const pattern = /pattern="([^"]+)"/u.exec(tag[0]);
    assert.ok(pattern, field + " pattern missing");
    const valid = new RegExp("^(?:" + pattern[1] + ")$", "v");
    for (const value of allowed) assert.ok(valid.test(value), field + " should accept this input");
    for (const value of denied) assert.ok(!valid.test(value), field + " should reject this input");
  }
});
