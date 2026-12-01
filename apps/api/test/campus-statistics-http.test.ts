import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import test from "node:test";
import type { TrustedAuthResult } from "@student-care/auth";
import type { IdentityCapability } from "@student-care/contracts";
import { createApiApp } from "../src/nest/api-app.js";
const tenant = "a1652000-0000-4000-8000-000000000001",
  campus = "a1652000-0000-4000-8000-000000000002",
  actor = "a1652000-0000-4000-8000-000000000003";
function trusted(capabilities: IdentityCapability[], campuses = [campus]): TrustedAuthResult {
  return {
    trusted: true,
    session: {
      trusted: true,
      status: "ACTIVE",
      actor_id: actor,
      expires_at: "2099-01-01T00:00:00.000Z",
    },
    identity: { actor_id: actor, display_name: "虚构统计账号" },
    memberships: [{ tenant_id: tenant, campus_ids: campuses, status: "ACTIVE", capabilities }],
  };
}
test("statistics HTTP derives one selected campus, validates filters and denies other roles", async (t) => {
  const identities: Record<string, TrustedAuthResult> = {
    admin: trusted(["memberships:manage"]),
    staff: trusted(["task:read"]),
    parent: trusted(["binding:read"]),
    multi: trusted(["memberships:manage"], [campus, tenant]),
  };
  let calls = 0;
  const app = await createApiApp({
    campusStatisticsOperations: {
      read: async (c, f) => {
        calls++;
        assert.equal(c.campusId, campus);
        return {
          campusName: "四小校区",
          filters: f as { from: string; to: string },
          classes: [],
          groups: [],
          totals: { TASK: 0, ATTENDANCE: 0, PICKUP_EXCEPTION: 0, HEALTH_INCIDENT: 0, total: 0 },
        };
      },
    },
    getTrustedAuthResult: (r) =>
      typeof r.headers.authorization === "string" ? identities[r.headers.authorization] : undefined,
  });
  await app.listen(0, "127.0.0.1");
  t.after(() => app.close());
  const base = "http://127.0.0.1:" + (app.getHttpServer().address() as AddressInfo).port;
  for (const [query, token, status] of [
    ["", "admin", 200],
    ["?from=2026-12-01&to=2026-12-31", "admin", 200],
    ["", "staff", 403],
    ["", "parent", 403],
    ["", "multi", 403],
    ["", "", 401],
    ["?campusId=" + campus, "admin", 400],
    ["?from=2026-02-30&to=2026-03-01", "admin", 400],
    ["?from=2026-12-01&to=2027-01-01", "admin", 400],
  ] as const)
    assert.equal(
      (
        await fetch(base + "/admin/campus-statistics" + query, {
          headers: { authorization: token },
        })
      ).status,
      status,
    );
  assert.equal(calls, 2);
});
