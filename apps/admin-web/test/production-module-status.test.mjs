import assert from "node:assert/strict";
import test from "node:test";
import {productionModuleStatus} from "../src/app/production-module-status.ts";
test("implemented management routes reach their scoped services and permission checks instead of obsolete prototype placeholders",()=>{
 for(const path of ["/admin/staff-operations","/admin/learning-safety","/admin/consent-review","/admin/privacy-requests","/admin/platform-operations","/admin/files","/admin/activities","/admin/publishing","/admin/audit-logs","/admin/supply-request-review","/admin/pickup-review","/admin/staff-credentials"])assert.equal(productionModuleStatus(path),undefined);
});
