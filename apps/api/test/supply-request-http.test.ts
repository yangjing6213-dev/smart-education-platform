import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import test from "node:test";
import type { TrustedAuthResult } from "@student-care/auth";
import type { IdentityCapability } from "@student-care/contracts";
import { createApiApp } from "../src/nest/api-app.js";
import type { SupplyOperations } from "../src/modules/supplies/prisma-supply-request.service.js";
const tenant = "a1652000-0000-4000-8000-000000000001",
  campus = "a1652000-0000-4000-8000-000000000002",
  id = "a1652000-0000-4000-8000-000000000003";
function trusted(capabilities: IdentityCapability[], campuses = [campus]): TrustedAuthResult {
  return {
    trusted: true,
    session: {
      trusted: true,
      status: "ACTIVE",
      actor_id: id,
      expires_at: "2099-01-01T00:00:00.000Z",
    },
    identity: { actor_id: id, display_name: "虚构物资账号" },
    memberships: [{ tenant_id: tenant, campus_ids: campuses, status: "ACTIVE", capabilities }],
  };
}
test("supply HTTP routes reject forged scopes and roles before invoking operations", async (t) => {
  const calls: string[] = [];
  const deny = async () => {
    calls.push("command");
    throw Object.assign(new Error(), { statusCode: 409, code: "CONFLICT_STATE" });
  };
  const operations: SupplyOperations = {
    list: async (c) => {
      calls.push(c.campusId);
      return { records: [], classes: [], canCreate: true, canReview: false };
    },
    create: deny,
    edit: deny,
    command: deny,
  };
  const identities: Record<string, TrustedAuthResult> = {
    staff: trusted(["supply:read", "supply:create", "supply:submit", "supply:claim"]),
    admin: trusted(["supply:read", "supply:review"]),
    parent: trusted(["binding:read"]),
    ambiguous: trusted(["supply:read", "supply:review"], [campus, tenant]),
  };
  const app = await createApiApp({
    supplyOperations: operations,
    getTrustedAuthResult: (r) =>
      typeof r.headers.authorization === "string" ? identities[r.headers.authorization] : undefined,
  });
  await app.listen(0, "127.0.0.1");
  t.after(() => app.close());
  const base = "http://127.0.0.1:" + (app.getHttpServer().address() as AddressInfo).port;
  for (const [path, token, status] of [
    ["/staff/supply-requests", "staff", 200],
    ["/staff/supply-requests?format=supply-v2", "staff", 200],
    ["/staff/supply-requests?format=supply-v2&campus_id=" + campus, "staff", 400],
    ["/staff/supply-requests?format=supply-v2&format=supply-v2", "staff", 400],
    ["/staff/supply-requests?format=unknown", "staff", 400],
    ["/admin/supply-requests", "admin", 200],
    ["/staff/supply-requests", "parent", 403],
    ["/admin/supply-requests", "staff", 403],
    ["/staff/supply-requests", "admin", 403],
    ["/admin/supply-requests", "ambiguous", 403],
    ["/staff/supply-requests", "", 401],
    ["/staff/supply-requests?campus_id=" + campus, "staff", 400],
  ] as const)
    assert.equal((await fetch(base + path, { headers: { authorization: token } })).status, status);
  const start = calls.length;
  for (const body of [
    { version: 1, action: "CONFIRM" },
    { version: 0, action: "CLAIM" },
    { version: 1, action: "CLAIM", tenantId: tenant },
  ])
    assert.equal(
      (
        await fetch(base + "/staff/supply-requests/" + id + "/command", {
          method: "POST",
          headers: { authorization: "staff", "content-type": "application/json" },
          body: JSON.stringify(body),
        })
      ).status,
      400,
    );
  assert.equal(calls.length, start);
  assert.equal(
    (
      await fetch(base + "/staff/supply-requests/" + id + "/command", {
        method: "POST",
        headers: { authorization: "staff", "content-type": "application/json" },
        body: JSON.stringify({ version: 1, action: "CLAIM" }),
      })
    ).status,
    409,
  );
  const custom = { classRef: "虚构一班", catalog: "CUSTOM", customName: "合成拼图", quantity: 2, purpose: "CLASS_ACTIVITY" };
  const beforeCustom = calls.length;
  for (const body of [{ ...custom, customName: "" }, { ...custom, customName: " 非规范名称 " },
    { ...custom, catalog: "STATIONERY_SET" }, { ...custom, tenantId: tenant }])
    assert.equal((await fetch(base + "/staff/supply-requests", { method: "POST",
      headers: { authorization: "staff", "content-type": "application/json" }, body: JSON.stringify(body) })).status, 400);
  assert.equal(calls.length, beforeCustom);
  assert.equal((await fetch(base + "/staff/supply-requests", { method: "POST",
    headers: { authorization: "staff", "content-type": "application/json" }, body: JSON.stringify(custom) })).status, 409);
  assert.equal(calls.length, beforeCustom + 1, "a valid custom draft reaches the same scoped service operation");
  assert.equal(
    (
      await fetch(base + "/admin/supply-requests/" + id + "/review", {
        method: "POST",
        headers: { authorization: "admin", "content-type": "application/json" },
        body: JSON.stringify({ version: 1, action: "CONFIRM" }),
      })
    ).status,
    409,
  );
});
