/* global Request, Response */
import assert from "node:assert/strict";
import test from "node:test";
import {forwardWebsitePlatformOperations} from "../../../packages/brand-assets/website-platform-operations-proxy.ts";
import {fixtureFetch} from "../../../tests/e2e/helpers/website-role-fixture.mjs";
const request=()=>new Request("https://site.example/api/admin/platform-operations",{headers:{host:"site.example",cookie:"student_care_session="+"s".repeat(43)}}),catalog={metricVersion:"PERSISTED_PLATFORM_V1",asOf:"2026-12-01T00:00:00.000Z",tenants:[],supportCases:[],totals:{tenants:0,activeTenants:0,campuses:0,staffSeats:0,openCases:0},costAvailable:false};
test("platform BFF preserves separate authorization denial and rejects private or fabricated aggregate fields",async()=>{
 const original=globalThis.fetch;try{globalThis.fetch=fixtureFetch("admin",async()=>Response.json({data:catalog}));assert.equal((await forwardWebsitePlatformOperations(request(),["platform-operations"],"https://api.example")).status,200);globalThis.fetch=fixtureFetch("admin",async()=>Response.json({data:{enabled:false}}));assert.deepEqual(await(await forwardWebsitePlatformOperations(request(),["platform-operations","access"],"https://api.example")).json(),{data:{enabled:false}});
 globalThis.fetch=fixtureFetch("admin",async()=>Response.json({error:{code:"PLATFORM_ROLE_REQUIRED"}},{status:403}));assert.equal((await forwardWebsitePlatformOperations(request(),["platform-operations"],"https://api.example")).status,403);
 globalThis.fetch=fixtureFetch("admin",async()=>Response.json({data:{...catalog,child:"private"}}));assert.equal((await forwardWebsitePlatformOperations(request(),["platform-operations"],"https://api.example")).status,502);
 for(const role of ["staff","parent"]){globalThis.fetch=fixtureFetch(role,async()=>{throw Error("must not read platform");});assert.equal((await forwardWebsitePlatformOperations(request(),["platform-operations"],"https://api.example")).status,403);}
 }finally{globalThis.fetch=original;}
});
