import assert from "node:assert/strict";
import test from "node:test";
import { createApiApp } from "../src/nest/api-app.js";
import type { ApiAppOptions } from "../src/nest/api-tokens.js";

test("attendance day reads validate one calendar date and preserve the trusted class context", async (t) => {
  const calls: unknown[][] = [];
  const app = await createApiApp({
    attendanceOperations: {
      listStaff: async (...args: unknown[]) => {
        calls.push(args);
        return [];
      },
    } as unknown as NonNullable<ApiAppOptions["attendanceOperations"]>,
    getTrustedAuthResult: () => ({
      trusted: true,
      session: {
        trusted: true,
        status: "ACTIVE",
        actor_id: "00000000-0000-4000-8000-000000000001",
        expires_at: "2099-01-01T00:00:00Z",
      },
      identity: { actor_id: "00000000-0000-4000-8000-000000000001", display_name: "虚构老师" },
      memberships: [
        {
          tenant_id: "00000000-0000-4000-8000-000000000002",
          campus_ids: ["00000000-0000-4000-8000-000000000003"],
          status: "ACTIVE",
          capabilities: ["attendance:write"],
        },
      ],
    }),
  });
  t.after(() => app.close());
  await app.listen(0, "127.0.0.1");
  const address = app.getHttpServer().address() as { port: number },
    base = "http://127.0.0.1:" + address.port;
  assert.equal(
    (await fetch(base + "/staff/attendance-records?service_date=2026-12-01")).status,
    200,
  );
  assert.equal(calls.length, 1);
  assert.equal(calls[0]![1], "2026-12-01");
  for (const query of [
    "service_date=2026-02-30",
    "service_date=2026-12-01&service_date=2026-12-02",
    "unexpected=1",
  ]) {
    assert.equal((await fetch(base + "/staff/attendance-records?" + query)).status, 400, query);
  }
  assert.equal(calls.length, 1, "invalid query must never read business data");
});
