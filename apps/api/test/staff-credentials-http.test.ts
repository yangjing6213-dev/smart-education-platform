import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import test from "node:test";
import type { TrustedAuthResult } from "@student-care/auth";
import type { IdentityCapability, StaffCredentialProjection } from "@student-care/contracts";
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
test("credential HTTP derives one trusted campus, parses manual writes and conceals rejected state", async (t) => {
  const identities: Record<string, TrustedAuthResult> = {
    admin: trusted(["memberships:manage"]),
    staff: trusted(["task:read"]),
    parent: trusted(["binding:read"]),
    multi: trusted(["memberships:manage"], [campus, tenant]),
  };
  let calls = 0;
  let uploaded: { mime: string; bytes: Buffer } | undefined;
  const result: StaffCredentialProjection = { asOf: "2026-12-01", staff: [], records: [] };
  const app = await createApiApp({
    staffCredentialsOperations: {
      list: async (c) => {
        calls++;
        assert.equal(c.campusId, campus);
        return result;
      },
      create: async (c, input, photo) => {
        calls++;
        uploaded = photo;
        assert.equal(c.tenantId, tenant);
        assert.deepEqual(input, {
          staffId: actor,
          category: "TEACHING_QUALIFICATION",
          issueDate: "2026-01-01",
          expiryDate: "2027-01-01",
          responsibleRole: "CAMPUS_OWNER",
        });
        return result;
      },
      edit: async (c, id, input) => {
        calls++;
        assert.equal(c.actorId, actor);
        assert.equal(id, actor);
        assert.equal((input as { version: number }).version, 1);
        return result;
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
    ["", "staff", 403],
    ["", "parent", 403],
    ["", "multi", 403],
    ["", "", 401],
    ["?campusId=" + campus, "admin", 400],
  ] as const)
    assert.equal(
      (
        await fetch(base + "/admin/staff-credentials" + query, {
          headers: { authorization: token },
        })
      ).status,
      status,
    );
  const draft = {
      staffId: actor,
      category: "TEACHING_QUALIFICATION",
      issueDate: "2026-01-01",
      expiryDate: "2027-01-01",
      responsibleRole: "CAMPUS_OWNER",
    },
    edit = {
      version: 1,
      issueDate: draft.issueDate,
      expiryDate: draft.expiryDate,
      responsibleRole: draft.responsibleRole,
    };
  async function post(tail: string, body: unknown) {
    return fetch(base + "/admin/staff-credentials" + tail, {
      method: "POST",
      headers: { authorization: "admin", "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  }
  assert.equal((await post("", draft)).status, 201);
  assert.equal((await post("/" + actor + "/edit", edit)).status, 200);
  assert.equal((await post("", { ...draft, tenantId: tenant })).status, 400);
  assert.equal((await post("/" + actor + "/edit", { ...edit, staffId: actor })).status, 400);
  assert.equal(calls, 3);

  const photo = Buffer.from("synthetic photo body");
  const withPhoto = (token: string, metadata: unknown) =>
    fetch(base + "/admin/staff-credentials", {
      method: "POST",
      headers: {
        authorization: token,
        "content-type": "image/png",
        "x-credential-draft": JSON.stringify(metadata),
      },
      body: photo,
    });
  assert.equal((await withPhoto("staff", draft)).status, 403);
  assert.equal((await withPhoto("admin", { ...draft, tenantId: tenant })).status, 400);
  assert.equal((await withPhoto("admin", draft)).status, 201);
  assert.deepEqual(uploaded, { mime: "image/png", bytes: photo });
  assert.equal(calls, 4);
});
