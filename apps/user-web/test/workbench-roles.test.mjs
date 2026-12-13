import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { beijingDate } from "../src/app/web/staff/business-date.ts";

const source = path => readFileSync(new URL("../src/app/web/" + path, import.meta.url), "utf8");

test("Beijing report day follows local midnight even in a UTC runtime", () => {
  for (const [utc, day] of [
    ["2026-12-31T15:59:59Z", "2026-12-31"],
    ["2026-12-31T16:00:00Z", "2027-01-01"],
    ["2027-01-01T00:00:00Z", "2027-01-01"],
    ["2028-02-29T15:59:59Z", "2028-02-29"],
    ["2028-02-29T16:00:00Z", "2028-03-01"],
  ]) assert.equal(beijingDate(Date.parse(utc)), day);
});

test("report date selection remains outside the conditional editor", () => {
  const panel = source("staff/daily/staff-daily-panel.tsx");
  assert.match(panel, /name="date"[\s\S]*回到今天[\s\S]*\{showForm \? /);
  assert.doesNotMatch(panel, /new Date\(\)\.toISOString\(\)/);
});

test("pickup credentials are tied to the reviewed input and expire before submission", () => {
  const panel = source("staff/pickup/staff-pickup-panel.tsx");
  assert.match(panel, /preview\.credential !== credential/);
  assert.match(panel, /preview\.expiresAt <= Date\.now\(\)/);
  assert.match(panel, /request\("confirm", preview\.credential, checks\)/);
  assert.doesNotMatch(panel.slice(panel.indexOf("data-staff-pickup-receipt")), /preview\??\./);
  const parent = source("parent/pickup/parent-pickup-panel.tsx");
  assert.doesNotMatch(parent, /示例接送人|pickup-alpha|pickup-beta/);
  assert.match(parent, /recipient: "guardian-self"/);
});
