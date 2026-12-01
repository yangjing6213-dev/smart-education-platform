import assert from "node:assert/strict";
import test from "node:test";
import {parsePlatformCatalog,parsePlatformTenant} from "../src/platform-operations.js";
test("platform data exposes only anonymous operational counts, explicit unconfigured plans and actual history",()=>{
 const row={id:"a1652000-0000-4000-8000-000000000001",alias:"机构1234abcd",status:"ACTIVE",isControlTenant:false,version:0,plan:null,staffSeatLimit:null,storageLimitGb:null,staffSeats:1,campuses:2,history:[]};assert.deepEqual(parsePlatformTenant(row),row);assert.equal(parsePlatformTenant({...row,plan:"BASIC"}),null);assert.equal(parsePlatformTenant({...row,studentName:"private"}),null);
 const catalog={metricVersion:"PERSISTED_PLATFORM_V1",asOf:"2026-12-01T00:00:00.000Z",tenants:[row],supportCases:[],totals:{tenants:1,activeTenants:1,campuses:2,staffSeats:1,openCases:0},costAvailable:false};assert.deepEqual(parsePlatformCatalog(catalog),catalog);assert.equal(parsePlatformCatalog({...catalog,estimatedCost:100}),null);assert.equal(parsePlatformCatalog({...catalog,totals:{...catalog.totals,campuses:3}}),null);
});
