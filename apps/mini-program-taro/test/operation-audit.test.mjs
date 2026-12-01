import { URL } from "node:url";
import assert from "node:assert/strict";
import test from "node:test";
import { loadOperationAudit } from "../src/audit/client.ts";
import { InviteSession } from "../src/auth/invite-session.ts";
const filter = { from: "2026-12-01", to: "2026-12-01" },
  data = { filters: filter, records: [], nextCursor: null };
test("Mini audit strictly validates requests, pages and private fields", async () => {
  assert.deepEqual(
    await loadOperationAudit(async (p) => {
      assert.equal(p, "/admin/operation-audit?from=2026-12-01&to=2026-12-01");
      return data;
    }, filter),
    data,
  );
  for (const d of [
    { ...data, phone: "private" },
    { ...data, filters: { ...filter, to: "2026-12-02" } },
  ])
    await assert.rejects(loadOperationAudit(async () => d, filter));
  let sent = false;
  await assert.rejects(
    loadOperationAudit(
      async () => {
        sent = true;
      },
      { ...filter, campusId: "other" },
    ),
  );
  assert.equal(sent, false);
});
test("real InviteSession allows only the exact read-only audit filter URL", async () => {
  const seen = [],
    saved = { accessToken: "a".repeat(43), expiresAt: "2099-12-01T00:00:00.000Z" },
    identity = {
      actor_id: "00000000-0000-4000-8000-000000000301",
      display_name: "虚构管理员",
      memberships: [{ status: "ACTIVE", capabilities: ["memberships:manage"] }],
    };
  const session = new InviteSession({
    baseUrl: "https://api.example.invalid",
    allowLocalHttp: false,
    sessionStore: { load: () => saved, save() {}, clear() {} },
    request: async (url) => {
      const p = new URL(url);
      if (p.pathname === "/me") return { statusCode: 200, data: { data: identity } };
      seen.push(p.pathname + p.search);
      return { statusCode: 200, data: { data } };
    },
  });
  await session.restore();
  assert.deepEqual(await loadOperationAudit((p) => session.getAuthenticated(p), filter), data);
  const valid =
    "/admin/operation-audit?from=2026-12-01&to=2026-12-01&source=CREDENTIAL&cursor=" +
    "a".repeat(50);
  await session.getAuthenticated(valid);
  for (const path of [
    valid + "&campusId=other",
    valid + "&source=SUPPLY",
    valid + "#private",
    valid.replace("CREDENTIAL", "UNKNOWN"),
    valid.replace("2026-12-01", "2026-02-30"),
    "/admin/operation-audit?cursor=bad",
    "/parent/fees?from=2026-12-01&to=2026-12-01",
  ]) {
    await assert.rejects(session.getAuthenticated(path));
  }
  await assert.rejects(session.postAuthenticated(valid, {}));
  assert.equal(seen.length, 2);
});
