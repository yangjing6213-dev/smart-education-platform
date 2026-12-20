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
  assert.match(home, /专业陪护/u);
  assert.ok(home.includes('go("/pages/visitor/day-flow/index" + campusQuery)'));
});

test("照片窗口四角统一圆角，标题和卡通图案在窗口之外，不盖图或留白", async () => {
  const style = await read("../src/pages/visitor/home/index.css");
  const box = name => style.split(name + " {")[1]?.split("}")[0] || "";
  assert.match(box(".day-screen"), /background:\s*#9dc342/u);
  assert.doesNotMatch(box(".day-album-body") + box(".day-album-header"), /background/);
  assert.match(box(".day-album-header"), /color:\s*#fff/);
  assert.match(box(".day-album-logo"), /filter:\s*grayscale\(1\) invert\(1\) brightness\(6\)/);
  assert.match(box(".day-album-logo"), /mix-blend-mode:\s*screen/);
  const home = await read("../src/pages/visitor/home/index.tsx");
  assert.match(home, /day-album-mark[\s\S]*?className="day-album-logo" src=\{brandLogo\}[\s\S]*?className="day-album-accent" src=\{brandLogo\}/);
  assert.match(box(".day-album-mark"), /left:\s*-8rpx/);
  assert.match(box(".day-album-mark"), /top:\s*-4rpx/);
  const accent = box("\n.day-album-accent");
  assert.match(accent, /clip-path:\s*polygon\(/);
  assert.doesNotMatch(accent, /filter|blend-mode/);
  assert.match(box(".day-window"), /position:\s*relative/u);
  assert.match(box(".day-window"), /height:\s*0;/u);
  assert.match(box(".day-window"), /border-radius:\s*13rpx;/u);
  assert.match(box(".day-window"), /overflow:\s*hidden;/u);
  const window = box(".day-album, .day-failure");
  assert.match(window, /border-radius:\s*inherit;/u);
  assert.doesNotMatch(box(".day-album-photo"), /border-radius/u);
  assert.match(window, /position:\s*absolute/u);
  for (const rule of ["left: 0;", "width: 100%;", "top: 0;", "height: 100%;"]) assert.ok(window.includes(rule));
  for (const region of [window,box(".day-window"),box(".day-album-photo")]) {
    assert.doesNotMatch(region, /clip-path|#fff\b|white|scale\(/u);
  }
  assert.match(box(".day-album-photo"), /height:\s*100%/u);
  assert.match(box(".day-album-frame"), /clip-path:\s*polygon\(/u);
  assert.doesNotMatch(style, /day-album-slogan/);
  assert.doesNotMatch(box(".day-album-footer"), /background|gradient/);
  assert.match(box(".day-screen"), /padding-bottom: 2.25%/);
  assert.match(box(".day-album-footer"), /overflow:\s*hidden/u);
  assert.doesNotMatch(style, /day-album-shade|day-album-overlay/u);
  assert.doesNotMatch(style, /\.day-video|\.day-screen video/u);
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
