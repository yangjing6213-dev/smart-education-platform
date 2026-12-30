import assert from "node:assert/strict";
import test from "node:test";
import { beijingDateTime } from "../src/beijing-time.ts";

test("Beijing clock handles UTC and offset instants at year, month and leap day boundaries", () => {
  for (const [instant, expected] of [
    ["2026-12-31T15:59:59.999Z", "2026-12-31 23:59:59"],
    ["2026-12-31T16:00:00.000Z", "2027-01-01 00:00:00"],
    ["2027-01-01T00:01:02+08:00", "2027-01-01 00:01:02"],
    ["2027-01-01T00:01:02+09:00", "2026-12-31 23:01:02"],
    ["2028-02-28T16:01:00Z", "2028-02-29 00:01:00"],
    ["2028-02-29T08:05:10-08:00", "2028-03-01 00:05:10"],
  ]) {
    assert.equal(beijingDateTime(instant), expected);
    assert.equal(beijingDateTime(Date.parse(instant)), expected);
  }
  for (const invalid of ["", "invalid", "2026-12-31T23:05:00", NaN, Infinity])
    assert.equal(beijingDateTime(invalid), "");
});
