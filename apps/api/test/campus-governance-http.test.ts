import assert from "node:assert/strict";
import test from "node:test";
import type {AddressInfo} from "node:net";
import type {TrustedAuthResult} from "@student-care/auth";
import {createApiApp} from "../src/nest/api-app.js";
const tenant="a1652000-0000-4000-8000-000000000001",campus="a1652000-0000-4000-8000-000000000002",actor="a1652000-0000-4000-8000-000000000003";
test("governance and teacher-support HTTP keep explicit parent/admin routes separate and sanitize provider failures",async()=>{
 let calls=0,broken=false;const list=async()=>{calls++;if(broken)throw Error("PRIVATE_DATABASE_ERROR");return[];};
 const app=await createApiApp({getTrustedAuthResult:r=>{const role=r.headers.authorization;if(!["admin","parent","staff"].includes(String(role)))return;return{trusted:true,session:{trusted:true,status:"ACTIVE",actor_id:actor,expires_at:"2099-01-01T00:00:00.000Z"},identity:{actor_id:actor,display_name:"虚构验收账号"},memberships:[{tenant_id:tenant,campus_ids:[campus],status:"ACTIVE",capabilities:role==="admin"?["memberships:manage"]:role==="parent"?["binding:read","binding:apply"]:["care:write"]}]} as TrustedAuthResult;},campusGovernanceOperations:{policies:async()=>true,consents:list,privacy:list,grant:async()=>({} as never),revoke:async()=>({} as never),reviewConsent:async()=>({} as never),createPrivacy:async()=>({} as never),withdrawPrivacy:async()=>({} as never),reviewPrivacy:async()=>({} as never)},campusStaffOperations:{list:async()=>{await list();return{staff:[],records:[]};},create:async()=>({} as never),update:async()=>({} as never)}});
 try{await app.listen(0,"127.0.0.1");const base="http://127.0.0.1:"+(app.getHttpServer().address() as AddressInfo).port;
  for(const path of ["/consents","/privacy-requests","/admin/governance/consents","/admin/staff-operations"])assert.equal((await fetch(base+path)).status,401);
  for(const path of ["/consents","/privacy-requests"]){assert.equal((await fetch(base+path,{headers:{authorization:"parent"}})).status,200);for(const role of ["staff","admin"])assert.equal((await fetch(base+path,{headers:{authorization:role}})).status,403);}
  for(const path of ["/admin/governance/consents","/admin/governance/privacy-requests","/admin/staff-operations"]){assert.equal((await fetch(base+path,{headers:{authorization:"admin"}})).status,200);for(const role of ["staff","parent"])assert.equal((await fetch(base+path,{headers:{authorization:role}})).status,403);}
  const policies=await(await fetch(base+"/consent-policies",{headers:{authorization:"parent"}})).json() as {data:unknown[]};assert.equal(policies.data.length,3);assert.equal((await fetch(base+"/consents?tenantId=forged",{headers:{authorization:"parent"}})).status,400);
  broken=true;const response=await fetch(base+"/admin/governance/consents",{headers:{authorization:"admin"}});assert.equal(response.status,503);assert(!JSON.stringify(await response.json()).includes("PRIVATE_DATABASE_ERROR"));assert(calls>=5);
 }finally{await app.close();}
});
