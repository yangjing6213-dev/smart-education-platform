/* global Request, Response */
import assert from "node:assert/strict";
import test from "node:test";
import {forwardWebsitePlatformOperations} from "../../../packages/brand-assets/website-platform-operations-proxy.ts";
import {fixtureFetch} from "../../../tests/e2e/helpers/website-role-fixture.mjs";
const request=()=>new Request("https://site.example/api/admin/platform-operations",{headers:{host:"site.example",cookie:"student_care_session="+"s".repeat(43)}}),catalog={metricVersion:"PERSISTED_PLATFORM_V1",asOf:"2026-12-01T00:00:00.000Z",tenants:[],supportCases:[],totals:{tenants:0,activeTenants:0,campuses:0,staffSeats:0,openCases:0},costAvailable:false};
test("platform BFF preserves separate authorization denial and rejects private or fabricated aggregate fields",async()=>{
 const original=globalThis.fetch;try{globalThis.fetch=fixtureFetch("admin",async()=>Response.json({data:catalog}));assert.equal((await forwardWebsitePlatformOperations(request(),["platform-operations"],"https://api.example")).status,200);globalThis.fetch=fixtureFetch("admin",async()=>Response.json({data:{enabled:false}}));assert.deepEqual(await(await forwardWebsitePlatformOperations(request(),["platform-operations","access"],"https://api.example")).json(),{data:{enabled:false}});
  let forbiddenUpstream;
  globalThis.fetch=fixtureFetch("admin",async()=>{
   forbiddenUpstream=Response.json({error:{code:"PLATFORM_ROLE_REQUIRED"}},{status:403});
   return forbiddenUpstream;
  });
  const denied=await forwardWebsitePlatformOperations(request(),["platform-operations"],"https://api.example");
  assert.equal(denied.status,403);
  assert.deepEqual(await denied.json(),{error:{code:"PLATFORM_OPERATIONS_REQUEST_FAILED",message:"此功能仅供获授权的平台管理员使用。"}});
  assert.equal(forbiddenUpstream.bodyUsed,true,"Forbidden upstream bodies are discarded instead of left pending.");
  let unexpectedStatusUpstream;
  globalThis.fetch=fixtureFetch("admin",async()=>{
   unexpectedStatusUpstream=Response.json({data:catalog},{status:201});
   return unexpectedStatusUpstream;
  });
  const mismatched=await forwardWebsitePlatformOperations(request(),["platform-operations"],"https://api.example");
  assert.equal(mismatched.status,502);
  assert.equal((await mismatched.json()).error.code,"PLATFORM_OPERATIONS_REQUEST_FAILED");
  assert.equal(unexpectedStatusUpstream.bodyUsed,true,"Unexpected upstream bodies are discarded instead of left pending.");
  for(const upstreamStatus of [401,503]){
   let identityUpstream;
   globalThis.fetch=async()=>{
    identityUpstream=Response.json({error:{code:"IDENTITY_UNAVAILABLE"}},{status:upstreamStatus});
    return identityUpstream;
   };
   const identityDenied=await forwardWebsitePlatformOperations(request(),["platform-operations"],"https://api.example");
   assert.equal(identityDenied.status,upstreamStatus===401?401:503);
   if(upstreamStatus===401){
    const clearedCookies=identityDenied.headers.getSetCookie();
    for(const cookieName of ["student_care_session","student_care_local_session","student_care_admin_session","student_care_campus","student_care_campus_v2"]){
     assert.ok(clearedCookies.some(value=>value.startsWith(cookieName+"=")&&value.includes("Max-Age=0")),`401 clears ${cookieName}.`);
    }
   }
   assert.equal((await identityDenied.json()).error.code,"PLATFORM_OPERATIONS_REQUEST_FAILED");
   assert.equal(identityUpstream.bodyUsed,true,"Rejected identity response bodies are discarded instead of left pending.");
  }
 globalThis.fetch=fixtureFetch("admin",async()=>Response.json({data:{...catalog,child:"private"}}));assert.equal((await forwardWebsitePlatformOperations(request(),["platform-operations"],"https://api.example")).status,502);
 for(const role of ["staff","parent"]){globalThis.fetch=fixtureFetch(role,async()=>{throw Error("must not read platform");});assert.equal((await forwardWebsitePlatformOperations(request(),["platform-operations"],"https://api.example")).status,403);}
 }finally{globalThis.fetch=original;}
});
