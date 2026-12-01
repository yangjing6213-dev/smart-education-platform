import assert from "node:assert/strict";
import test from "node:test";
import { URL } from "node:url";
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

test("statistics filters pass through the real session path guard without opening arbitrary query URLs", async () => {
  const { InviteSession } = await import("../src/auth/invite-session.ts");
  const identity = {
    actor_id: "00000000-0000-4000-8000-000000000301",
    display_name: "虚构统计管理员",
    memberships: [{ status: "ACTIVE", capabilities: ["memberships:manage"] }],
  };
  const seen = [];
  const saved = { accessToken: "a".repeat(43), expiresAt: "2099-12-01T00:00:00.000Z" };
  const session = new InviteSession({
    baseUrl: "https://api.example.invalid",
    allowLocalHttp: false,
    sessionStore: { load: () => saved, save() {}, clear() {} },
    request: async (url) => {
      const parsed = new URL(url);
      if (parsed.pathname === "/me") return { statusCode: 200, data: { data: identity } };
      seen.push(parsed.pathname + parsed.search);
      return { statusCode: 200, data: { data } };
    },
  });
  await session.restore();
  assert.deepEqual(
    await loadCampusStatistics((path) => session.getAuthenticated(path), data.filters),
    data,
  );
  const path =
    "/admin/campus-statistics?from=2026-12-01&to=2026-12-01&classRef=" +
    encodeURIComponent("虚构二班");
  await session.getAuthenticated(path);
  for (const invalid of [
    "/admin/campus-statistics?from=2026-02-30&to=2026-03-01",
    "/admin/campus-statistics?from=2026-12-01&to=2027-01-01",
    "/admin/campus-statistics?from=2026-12-01&to=2026-12-01&campus_id=forged",
    "/admin/campus-statistics?from=2026-12-01&to=2026-12-01&classRef=bad%ZZ",
    "/admin/campus-statistics?from=2026-12-01&to=2026-12-01&classRef=one&classRef=two",
    "/admin/campus-statistics?from=2026-12-01&to=2026-12-01#fragment",
    "/parent/fees?from=2026-12-01&to=2026-12-01",
    "//external.invalid/path",
  ])
    await assert.rejects(session.getAuthenticated(invalid));
  await assert.rejects(session.postAuthenticated(path, {}));
  assert.equal(seen.length, 2);
});
