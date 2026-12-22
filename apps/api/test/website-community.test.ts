import assert from "node:assert/strict";
import test from "node:test";
import type { TrustedAuthResult } from "@student-care/auth";
import type { AddressInfo } from "node:net";
import { createApiApp } from "../src/nest/api-app.js";
import type {
  CommunityContext,
  WebsiteCommunityOperations,
} from "../src/nest/website-community.module.js";
const id = (n: number) => "00000000-0000-4000-8000-" + n.toString().padStart(12, "0");
const identity = (role: "parent" | "staff" | "admin"): TrustedAuthResult => ({
  trusted: true as const,
  identity: { actor_id: id(1), display_name: "虚构验证账号" },
  session: {
    trusted: true,
    actor_id: id(1),
    status: "ACTIVE",
    expires_at: new Date(Date.now() + 3600000).toISOString(),
  },
  memberships: [
    {
      tenant_id: id(3),
      campus_ids: [id(4)],
      status: "ACTIVE",
      capabilities:
        role === "admin"
          ? ["memberships:manage", "content:publish"]
          : role === "parent"
            ? ["binding:read", "binding:apply"]
            : ["care:write", "leave:review"],
    },
  ],
});
test("community gates run before persistence, never trust forged roles or scopes", async () => {
  let calls = 0;
  const operations = {
    async list(ctx: CommunityContext) {
      calls++;
      return {
        teachers: [],
        reviews: [],
        campuses: [{ id: ctx.scopes[0]!.campusId, name: "虚构校区" }],
      };
    },
    async publicList() {
      calls++;
      return { teachers: [], reviews: [] };
    },
  } as unknown as WebsiteCommunityOperations;
  const app = await createApiApp({
    websiteCommunityOperations: operations,
    getTrustedAuthResult: (r) => {
      const token = r.headers.authorization;
      return token === "Bearer parent"
        ? identity("parent")
        : token === "Bearer staff"
          ? identity("staff")
          : token === "Bearer admin"
            ? identity("admin")
            : undefined;
    },
  });
  try {
    await app.listen(0, "127.0.0.1");
    const base = "http://127.0.0.1:" + (app.getHttpServer().address() as AddressInfo).port;
    for (const [path, role, status] of [
      ["/parent/community", "", 404],
      ["/admin/community", "", 401],
      ["/admin/community", "parent", 403],
      ["/parent/community", "staff", 404],
      ["/parent/community", "admin", 404],
      ["/parent/community", "parent", 404],
      ["/admin/community", "staff", 403],
      ["/admin/community?tenant_id=x", "admin", 400],
    ] as const) {
      const response = await fetch(base + path, { headers: { authorization: "Bearer " + role } });
      assert.equal(response.status, status);
      await response.arrayBuffer();
    }
    for (const [path, body] of [
      ["/parent/community/reviews/" + id(6), { campus_id: id(4), body: "虚构旧客户端", rating: 5, consent: true, version: 0 }],
      ["/parent/community/reviews/" + id(6), { campus_id: id(4), body: "虚构旧客户端", rating: 5, consent: true, version: 1 }],
      ["/parent/community/reviews/" + id(6) + "/withdraw", { version: 1 }],
    ] as const) {
      const retired = await fetch(base + path, {
        method: "POST",
        headers: { authorization: "Bearer parent", "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      assert.equal(retired.status, 404);
      await retired.arrayBuffer();
    }
    assert.equal(calls, 0);
    const response = await fetch(base + "/admin/community", {
      headers: { authorization: "Bearer admin" },
    });
    assert.equal(response.status, 200);
    await response.arrayBuffer();
    assert.equal(calls, 1);
  } finally {
    await app.close();
  }
});
