import { URL } from "node:url";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = async (path) => {
  try {
    return await readFile(new URL(path, import.meta.url), "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") return "";
    throw error;
  }
};

test("visitor home links to a registered Taro day-flow page", async () => {
  const [appConfig, home] = await Promise.all([
    read("../src/app.config.ts"),
    read("../src/pages/visitor/home/index.tsx"),
  ]);

  assert.match(appConfig, /pages\/visitor\/day-flow\/index/u);
  assert.match(home, /服务理念/u);
  assert.ok(home.includes('go("/pages/visitor/day-flow/index" + campusQuery)'));
});

test("home journal heading fits beside the action without inheriting the hero height", async () => {
  const style = await read("../src/pages/visitor/home/index.css");
  assert.match(style, /\.day-flow \.day-heading\s*\{[^}]*flex-wrap:\s*wrap;/u);
  assert.match(style, /\.day-flow \.day-heading button\s*\{[^}]*width:\s*auto;/u);
  assert.match(style, /\.day-label\s*\{[^}]*flex:\s*none;/u);
  assert.doesNotMatch(style, /^\.day-heading\s*\{[^}]*min-height:/mu);
});

test("day-flow steps show no invented schedule and keep a top home return", async () => {
  const [page, style] = await Promise.all([
    read("../src/pages/visitor/day-flow/index.tsx"),
    read("../src/pages/visitor/day-flow/index.css"),
  ]);

  assert.doesNotMatch(page, /\b\d{1,2}[:：]\d{2}\b|synthetic|mock/iu);
  for (const step of ["放学接送", "课后点心", "学习陪伴", "安心离园"]) assert.ok(page.includes(step));
  assert.match(page, /brand-assets\/school-day/);
  assert.match(page, /campusServiceText/);
  assert.match(page, /过敏/);
  assert.match(page, /临时变更/);
  assert.match(page, /以每个校区实际信息为准/u);
  assert.match(page, /setActiveStep\(index\)/u);
  assert.match(page, />\s*返回首页\s*</u);
  assert.match(page, /Taro\.redirectTo/u);
  assert.match(
    style,
    /\.day-flow-page\s*\{[^}]*display:\s*flex;[^}]*flex-direction:\s*column;/u,
  );
  assert.match(page, /className="mini-home-header"/u);
  assert.doesNotMatch(page, /fetch\(|request\(|inviteSession/iu);
});
