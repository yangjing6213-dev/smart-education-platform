import assert from "node:assert/strict";
import test from "node:test";
import type {AddressInfo} from "node:net";
import type {TrustedAuthResult} from "@student-care/auth";
import {createApiApp} from "../src/nest/api-app.js";
const tenant="a1652000-0000-4000-8000-000000000001",campus="a1652000-0000-4000-8000-000000000002",actor="a1652000-0000-4000-8000-000000000003";
test("campus operations HTTP validates dates and trusted single-campus admin before invoking storage, sanitizes failures",async()=>{
  let calls=0,broken=false;
  const app=await createApiApp({getTrustedAuthResult:r=>{
    if(!["admin","staff"].includes(String(r.headers.authorization)))return undefined;
    return {trusted:true,session:{trusted:true,status:"ACTIVE",actor_id:actor,expires_at:"2099-01-01T00:00:00.000Z"},identity:{actor_id:actor,display_name:"虚构汇总管理员"},memberships:[{tenant_id:tenant,campus_ids:[campus],status:"ACTIVE",capabilities:r.headers.authorization==="admin"?["memberships:manage"]:["care:write"]}]} as TrustedAuthResult;
  },campusOperations:{learning:async(c)=>{calls++;assert.equal(c.campusId,campus);if(broken)throw new Error("PRIVATE_SQL_DETAILS");return {} as never;}}});
  try{await app.listen(0,"127.0.0.1");const base="http://127.0.0.1:"+(app.getHttpServer().address() as AddressInfo).port,path="/admin/operations/learning-safety?from=2026-12-01&to=2026-12-01";
    assert.equal((await fetch(base+path)).status,401);assert.equal((await fetch(base+path,{headers:{authorization:"staff"}})).status,403);
    assert.equal((await fetch(base+path+"&campusId=forged",{headers:{authorization:"admin"}})).status,400);
    assert.equal((await fetch(base+path,{headers:{authorization:"admin","x-campus-id":campus}})).status,400);assert.equal(calls,0);
    assert.equal((await fetch(base+path,{headers:{authorization:"admin"}})).status,200);assert.equal(calls,1);
    broken=true;const response=await fetch(base+path,{headers:{authorization:"admin"}});assert.equal(response.status,503);assert(!JSON.stringify(await response.json()).includes("PRIVATE_SQL_DETAILS"));
  }finally{await app.close();}
});
