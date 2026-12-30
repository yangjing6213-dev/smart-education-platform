import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { URL } from "node:url";
import { beijingDayLabel } from "../src/beijing-time.ts";

const read = path => readFileSync(new URL("../src/" + path, import.meta.url), "utf8");

test("老师和家长的业务日对应同一个星期，跨年和闰日也不偏一天", () => {
  assert.equal(beijingDayLabel("2026-12-31"), "2026-12-31 · 星期四");
  assert.equal(beijingDayLabel("2027-01-01"), "2027-01-01 · 星期五");
  assert.equal(beijingDayLabel("2028-02-29"), "2028-02-29 · 星期二");
});

test("接送授权保留六个选择器、日期和时间操作，去除文字后的箭头", () => {
  const pickup = read("pages/parent/pickup/index.tsx");
  assert.equal(pickup.match(/<Picker\b/g)?.length, 6);
  assert.equal(pickup.match(/mode="date"/g)?.length, 2);
  assert.equal(pickup.match(/mode="time"/g)?.length, 2);
  assert.doesNotMatch(pickup, /[⌄▼﹀∨]/);
});

test("成长记录相册与相机等宽，家长常用入口和消息按钮在触控区域居中", () => {
  const care = read("pages/staff/care-record/index.tsx");
  assert.match(care, /className="staff-care-photo-actions"[\s\S]*?choose\("album"\)[\s\S]*?choose\("camera"\)/);
  assert.match(read("pages/staff/care-record/index.css"), /\.staff-care-photo-actions\s*\{[^}]*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(read("pages/parent/home/index.tsx"), /className="mini-centered-action"[^>]*[\s\S]*?>恢复默认/);
  assert.match(read("components/operation-inbox.tsx"), /className="mini-centered-action"[\s\S]*?>\s*展开更多消息/);
  assert.match(read("app.css"), /button\.mini-centered-action[^{]*\{[^}]*display:\s*flex;[^}]*align-items:\s*center;[^}]*justify-content:\s*center;/);
  assert.match(read("pages/account/index.css"), /\.mini-campus-selector picker\s*\{[^}]*border:\s*1PX solid/);
});
