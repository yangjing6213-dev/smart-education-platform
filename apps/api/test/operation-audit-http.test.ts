import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import test from "node:test";
import type { TrustedAuthResult } from "@student-care/auth";
import type { IdentityCapability, OperationAuditPage } from "@student-care/contracts";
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
    identity: { actor_id: actor, display_name: "虚构证照账号" },
    memberships: [{ tenant_id: tenant, campus_ids: campuses, status: "ACTIVE", capabilities }],
  };
}
test("audit HTTP uses a single trusted selected campus, strict filters and legacy role guard", async (t) => {
  const identities: Record<string, TrustedAuthResult> = {
    admin: trusted(["memberships:manage", "memberships:read"]),
    staff: trusted(["memberships:read"]),
    parent: trusted(["binding:read", "memberships:read"]),
    multi: trusted(["memberships:manage"], [campus, tenant]),
  };
  let calls = 0;
  const data: OperationAuditPage = {
    filters: { from: "2026-12-01", to: "2026-12-01" },
    records: [],
    nextCursor: null,
  };
  const app = await createApiApp({
    operationAuditOperations: {
      list: async (c, raw) => {
        calls++;
        assert.equal(c.campusId, campus);
        assert.equal(c.actorId, actor);
        assert.deepEqual({ ...(raw as Record<string, unknown>) }, data.filters);
        return data;
      },
    },
    auditReadGuard: async (c) => c.capabilities.includes("memberships:manage"),
    getTrustedAuthResult: (r) =>
      typeof r.headers.authorization === "string" ? identities[r.headers.authorization] : undefined,
  });
  await app.listen(0, "127.0.0.1");
  t.after(() => app.close());
  const base = "http://127.0.0.1:" + (app.getHttpServer().address() as AddressInfo).port;
  for (const [token, query, status] of [
    ["admin", "?from=2026-12-01&to=2026-12-01", 200],
    ["staff", "?from=2026-12-01&to=2026-12-01", 403],
    ["parent", "?from=2026-12-01&to=2026-12-01", 403],
    ["multi", "?from=2026-12-01&to=2026-12-01", 403],
    ["", "?from=2026-12-01&to=2026-12-01", 401],
    ["admin", "?from=2026-12-01&to=2026-12-01&campusId=other", 400],
    ["admin", "?from=2026-12-01&from=2026-12-01&to=2026-12-01", 400],
    ["admin", "?from=2026-12-01&to=2027-01-01", 400],
    ["admin", "", 400],
  ] as const) {
    const r = await fetch(base + "/admin/operation-audit" + query, {
      headers: { authorization: token },
    });
    assert.equal(r.status, status, token + query);
    if (status !== 200) assert(!JSON.stringify(await r.json()).includes("actorId"));
  }
  for (const token of ["staff", "parent"])
    for (const path of ["/admin/audit-logs", "/admin/audit-logs/meal-publications"])
      assert.equal((await fetch(base + path, { headers: { authorization: token } })).status, 403);
  assert.equal(calls, 1);
});
