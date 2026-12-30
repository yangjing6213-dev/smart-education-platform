import assert from "node:assert/strict";
import test from "node:test";
import { beijingDay, beijingMinute } from "../dist/beijing-time.js";

test("admin filters and displayed times agree at Beijing midnight, including offset inputs", () => {
  for (const [instant, expected] of [
    ["2026-12-31T15:59:59.999Z", "2026-12-31 23:59"],
    ["2026-12-31T16:00:00.000Z", "2027-01-01 00:00"],
    ["2027-01-01T00:10:00+08:00", "2027-01-01 00:10"],
    ["2027-01-01T00:10:00+09:00", "2026-12-31 23:10"],
    ["2028-02-29T08:01:00-08:00", "2028-03-01 00:01"],
  ]) {
    assert.equal(beijingMinute(instant), expected);
    assert.equal(beijingDay(instant), expected.slice(0, 10));
    assert.equal(beijingDay(Date.parse(instant)), expected.slice(0, 10));
  }
  assert.equal(beijingDay("invalid"), "");
  assert.equal(beijingMinute("2026-12-31T23:00:00"), "");
});
