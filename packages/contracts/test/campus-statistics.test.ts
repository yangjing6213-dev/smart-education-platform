import assert from "node:assert/strict";
import test from "node:test";
import { parseStatisticsFilter, parseCampusStatistics } from "../src/campus-statistics.js";
test("campus statistics filters accept at most 31 actual calendar days and no scope claims", () => {
  assert.deepEqual(
    parseStatisticsFilter({ from: "2026-12-01", to: "2026-12-31", classRef: "虚构一班" }),
    { from: "2026-12-01", to: "2026-12-31", classRef: "虚构一班" },
  );
  for (const input of [
    { from: "2026-12-01", to: "2027-01-01" },
    { from: "2026-02-30", to: "2026-03-01" },
    { from: "2026-12-02", to: "2026-12-01" },
    { from: "2026-12-01", to: "2026-12-01", campusId: "other" },
    { from: "2026-12-01", to: "2026-12-01", classRef: "" },
  ])
    assert.equal(parseStatisticsFilter(input), null);
});
test("campus statistics reject fabricated totals, private fields and duplicate sources", () => {
  const source = { id: "a1652000-0000-4000-8000-000000000001", version: 1 };
  const group = {
    date: "2026-12-01",
    classRef: "虚构一班",
    kind: "ATTENDANCE",
    status: "ARRIVED",
    count: 1,
    sources: [source],
  };
  const value = {
    campusName: "四小校区",
    filters: { from: "2026-12-01", to: "2026-12-01" },
    classes: ["虚构一班"],
    totals: { TASK: 0, ATTENDANCE: 1, PICKUP_EXCEPTION: 0, HEALTH_INCIDENT: 0, total: 1 },
    groups: [group],
  };
  assert.deepEqual(parseCampusStatistics(value), value);
  for (const bad of [
    { ...value, totals: { ...value.totals, total: 2 } },
    { ...value, groups: [group, group] },
    { ...value, groups: [{ ...group, count: 2 }] },
    { ...value, groups: [{ ...group, status: "APPROVED" }] },
    { ...value, groups: [{ ...group, studentName: "private" }] },
    { ...value, groups: [{ ...group, date: "2026-11-30" }] },
  ])
    assert.equal(parseCampusStatistics(bad), null);
});
