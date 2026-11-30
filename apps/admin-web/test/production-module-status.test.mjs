import assert from "node:assert/strict";
import test from "node:test";
import { productionModuleStatus } from "../src/app/production-module-status.ts";
test("unshipped local prototypes have explicit production status, shipped account and community routes stay available", () => {
  for (const path of [
    "/admin/supply-request-review",
    "/admin/staff-credentials",
    "/admin/files",
    "/admin/pickup-review",
  ])
    assert.equal(productionModuleStatus(path)?.status, "NOT_ENABLED");
  for (const path of [
    "/admin/staff",
    "/admin/accounts",
    "/admin/public-teachers",
    "/admin/parent-reviews",
    "/admin/meals",
    "/admin/../supply-request-review",
  ])
    assert.equal(productionModuleStatus(path), undefined);
});
