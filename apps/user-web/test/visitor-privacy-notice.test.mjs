import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("visitor contact explains the purpose and keeps the requested homepage notes removed", async () => {
  const [route, form] = await Promise.all([
    read("../src/app/web/visitor/information-pages.tsx"),
    read("../src/app/web/visitor/contact-intent.tsx"),
  ]);
  assert.doesNotMatch(route, /公开资料使用说明|public-content-notice/u);
  assert.doesNotMatch(form, /联系意向 · 模拟|提交模拟意向|不保存、不发送/u);
  assert.match(form, /<form method="post" action="\/api-local\/public\/contact-requests"/u);
  assert.match(form, /type="tel"/u);
  assert.match(form, /授权管理员，用于本次咨询联系/u);
  assert.match(form, /type="checkbox" value="yes" required/u);
});
