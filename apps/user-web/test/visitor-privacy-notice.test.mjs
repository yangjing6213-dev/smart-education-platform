import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { URL } from "node:url";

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
  assert.match(form, /href="\/web\/visitor\/terms#privacy"/u);
  assert.match(route, /id="privacy"/u);
  for (const term of ["隐私与个人信息保护", "保存期限", "查看", "更正", "删除", "撤回同意", "其他"]) {
    assert.ok(route.includes(term), term);
  }
  assert.doesNotMatch(form, /localStorage|sessionStorage/u);
});

test("contact uses public campus choices and gives a callback, not a confirmed booking", async () => {
  const [route, form] = await Promise.all([
    read("../src/app/web/visitor/information-pages.tsx"),
    read("../src/app/web/visitor/contact-intent.tsx"),
  ]);
  assert.match(route, /<ContactIntent campusNames=\{campusNames\}/u);
  assert.match(form, /还不确定/u);
  assert.match(form, /campus_preference/u);
  assert.doesNotMatch(form, /tenant_id|campus_id|预约成功/u);
  assert.match(form, /请老师回电/u);
  for (const id of ["name", "phone", "consent"]) {
    assert.ok(form.includes(`id="contact-intent-${id}-error"`), id);
  }
  for (const topic of ["时段", "费用", "供餐", "请假", "接送"]) assert.ok(route.includes(topic), topic);
});
