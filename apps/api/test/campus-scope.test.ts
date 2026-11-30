import assert from "node:assert/strict";
import test from "node:test";
import { restrictCampusAuth } from "../src/nest/campus-scope.js";
import type { TrustedAuthResult } from "@student-care/auth";
const a = "00000000-0000-4000-8000-000000000001",
  b = "00000000-0000-4000-8000-000000000002";
const auth = {
  trusted: true,
  identity: { actor_id: a, display_name: "虚构管理员" },
  session: { id: "test" },
  memberships: [
    {
      tenant_id: a,
      campus_ids: [a, b],
      status: "ACTIVE",
      capabilities: ["identity:read", "memberships:manage"],
    },
    { tenant_id: b, campus_ids: [b], status: "SUSPENDED", capabilities: ["identity:read"] },
  ],
} as unknown as TrustedAuthResult;
test("default and selected campus restrict every trusted membership without mutating the original", () => {
  assert.deepEqual(restrictCampusAuth(auth, undefined)?.memberships[0]?.campus_ids, [a]);
  assert.deepEqual(
    restrictCampusAuth(auth, b)?.memberships.map((m) => m.campus_ids),
    [[b]],
  );
  assert.deepEqual(auth.memberships[0]?.campus_ids, [a, b]);
  for (const selection of ["forged", a + "," + b, [a, b], "00000000-0000-4000-8000-000000000099"])
    assert.deepEqual(restrictCampusAuth(auth, selection)?.memberships, []);
  assert.equal(restrictCampusAuth(undefined, a), undefined);
});
