/* global Request, Response, process */
import assert from "node:assert/strict";
import test from "node:test";
import { fixtureFetch } from "../../../tests/e2e/helpers/website-role-fixture.mjs";
import { GET, PATCH } from "../src/app/api/admin/[...path]/handler.ts";
const id="00000000-0000-4000-8000-000000000001",campus="00000000-0000-4000-8000-000000000002",tenant="00000000-0000-4000-8000-000000000003";
const path=["identity","managed-accounts",id],ctx={params:Promise.resolve({path})};
const detail={actor_id:id,username:"synthetic.teacher",display_name:"虚构老师",account_status:"ACTIVE",role:"STAFF",campus_id:campus,class_refs:["虚构一班"],revision:"b".repeat(64),campus_change_allowed:true,campus_choices:[{id:campus,name:"虚构校区",class_refs:["虚构一班","虚构二班"]}]};
const receipt={updated:true,actor_id:id,campus_id:campus,sessions_revoked:true};
const body={display_name:"虚构新老师",campus_id:campus,class_refs:["虚构二班"],revision:detail.revision};
function req(method="GET",data,origin="http://127.0.0.1:3000"){return new Request("http://127.0.0.1:3000/api/admin/"+path.join("/")+"?tenant_id="+tenant,{method,headers:{origin,host:"127.0.0.1:3000",cookie:"student_care_admin_session="+"a".repeat(43),...(data?{"content-type":"application/json"}:{})},...(data?{body:JSON.stringify(data)}:{})})}
test("account editing proxy admits precise authenticated reads/writes and removes private fields",async t=>{
 const before={...process.env};process.env.NODE_ENV="development";process.env.ADMIN_WEB_LOCAL_NEST_API="http://127.0.0.1:4321";const calls=[];
 t.mock.method(globalThis,"fetch",fixtureFetch("admin",async(url,init)=>{calls.push({url:String(url),body:init.body});return Response.json({data:{...(init.method==="GET"?detail:receipt),password_hash:"must-not-expose"}})}));
 try{const read=await GET(req(),ctx);assert.equal(read.status,200);assert.deepEqual(await read.json(),{data:detail});const write=await PATCH(req("PATCH",body),ctx);assert.equal(write.status,200);assert.deepEqual(await write.json(),{data:receipt});assert.equal(calls.length,2);assert.deepEqual(JSON.parse(calls[1].body),body);
  const forged=await PATCH(req("PATCH",{...body,role:"INSTITUTION_ADMIN"}),ctx);assert.equal(forged.status,400);assert.equal((await PATCH(req("PATCH",body,"https://untrusted.invalid"),ctx)).status,403);assert.equal(calls.length,2);
 }finally{for(const k of["NODE_ENV","ADMIN_WEB_LOCAL_NEST_API"]){if(before[k]===undefined)delete process.env[k];else process.env[k]=before[k]}}
});
