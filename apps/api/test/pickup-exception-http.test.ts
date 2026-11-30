import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import test from "node:test";
import type { TrustedAuthResult } from "@student-care/auth";
import type { IdentityCapability } from "@student-care/contracts";
import { createApiApp } from "../src/nest/api-app.js";
import type { PickupExceptionOperations } from "../src/modules/pickup/prisma-pickup-exception.service.js";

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
    identity: { actor_id: id, display_name: "虚构流程账号" },
    memberships: [{ tenant_id: tenant, campus_ids: campuses, status: "ACTIVE", capabilities }],
  };
}
test("pickup incident HTTP routes derive one trusted campus and reject forged claims and wrong roles", async (t) => {
  const calls: string[] = [];
  const operations: PickupExceptionOperations = {
    list: async (context) => {
      calls.push(`list:${context.campusId}`);
      return { records: [], candidates: [], canReport: true, canReview: false };
    },
    report: async () => {
      calls.push("report");
      throw Object.assign(new Error(), { statusCode: 409, code: "CONFLICT_STATE" });
    },
    review: async () => {
      calls.push("review");
      throw Object.assign(new Error(), { statusCode: 404, code: "NOT_FOUND_SCOPED" });
    },
  };
  const identities: Record<string, TrustedAuthResult> = {
    staff: trusted(["attendance:write"]),
    manager: trusted(["attendance:review"]),
    parent: trusted(["attendance:read"]),
    ambiguous: trusted(["attendance:review"], [campus, tenant]),
  };
  const app = await createApiApp({
    pickupExceptionOperations: operations,
    getTrustedAuthResult: (request) =>
      typeof request.headers.authorization === "string"
        ? identities[request.headers.authorization]
        : undefined,
  });
  await app.listen(0, "127.0.0.1");
  t.after(() => app.close());
  const base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
  const get = (path: string, authorization: string, headers: Record<string, string> = {}) =>
    fetch(base + path, { headers: { authorization, ...headers } });
  assert.equal((await get("/staff/pickup-exceptions", "staff")).status, 200);
  assert.equal((await get("/admin/pickup-exceptions", "manager")).status, 200);
  for (const [path, token, status] of [
    ["/staff/pickup-exceptions", "", 401],
    ["/staff/pickup-exceptions", "parent", 403],
    ["/admin/pickup-exceptions", "staff", 403],
    ["/staff/pickup-exceptions", "manager", 403],
    ["/admin/pickup-exceptions", "ambiguous", 403],
    ["/staff/pickup-exceptions?campus_id=" + campus, "staff", 400],
    ["/staff/pickup-exceptions?actor_id=" + id, "staff", 401],
  ] as const) {
    assert.equal((await get(path, token)).status, status, path + ":" + token);
  }
  assert.equal(
    (await get("/staff/pickup-exceptions", "staff", { "x-tenant-id": tenant })).status,
    400,
  );
  assert.equal(calls.length, 2);
  const report = await fetch(base + "/staff/pickup-exceptions", {
    method: "POST",
    headers: { authorization: "staff", "content-type": "application/json" },
    body: JSON.stringify({ studentId: id, date: "2026-12-01", category: "OVERDUE" }),
  });
  assert.equal(report.status, 409);
  const review = await fetch(base + `/admin/pickup-exceptions/${id}/review`, {
    method: "POST",
    headers: { authorization: "manager", "content-type": "application/json" },
    body: JSON.stringify({ version: 1, action: "FOLLOW", outcome: "CONTACT_GUARDIAN" }),
  });
  assert.equal(review.status, 404);
  assert.equal(
    (
      await fetch(base + "/staff/pickup-exceptions", {
        method: "POST",
        headers: { authorization: "staff", "content-type": "application/json" },
        body: JSON.stringify({
          studentId: id,
          date: "2026-12-01",
          category: "OVERDUE",
          credential: "private",
        }),
      })
    ).status,
    400,
  );
  assert.equal(calls.length, 4);
});
