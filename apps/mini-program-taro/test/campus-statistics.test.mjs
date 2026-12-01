import assert from "node:assert/strict";
import test from "node:test";
import { loadCampusStatistics } from "../src/statistics/campus-statistics.ts";
const data = {
  campusName: "四小校区",
  filters: { from: "2026-12-01", to: "2026-12-01" },
  classes: [],
  groups: [],
  totals: { TASK: 0, ATTENDANCE: 0, PICKUP_EXCEPTION: 0, HEALTH_INCIDENT: 0, total: 0 },
};
test("Mini statistics use only a read-only scoped endpoint with validated filters", async () => {
  assert.deepEqual(
    await loadCampusStatistics(async (path) => {
      assert.equal(path, "/admin/campus-statistics?from=2026-12-01&to=2026-12-01");
      return data;
    }, data.filters),
    data,
  );
  let sent = false;
  await assert.rejects(
    loadCampusStatistics(
      async () => {
        sent = true;
      },
      { ...data.filters, tenantId: "other" },
    ),
  );
  assert.equal(sent, false);
});
test("Mini statistics reject a stale filter response, fabricated totals and private data", async () => {
  for (const value of [
    { ...data, filters: { from: "2026-12-02", to: "2026-12-02" } },
    { ...data, totals: { ...data.totals, total: 1 } },
    { ...data, childName: "private" },
  ])
    await assert.rejects(loadCampusStatistics(async () => value, data.filters));
});
