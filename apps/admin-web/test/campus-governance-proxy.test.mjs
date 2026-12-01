/* global Request, Response */
import assert from "node:assert/strict";
import test from "node:test";
import {forwardWebsiteGovernance} from "../../../packages/brand-assets/website-campus-governance-proxy.ts";
import {fixtureFetch} from "../../../tests/e2e/helpers/website-role-fixture.mjs";
const id="a1652000-0000-4000-8000-000000000001",row={id,bindingId:id,version:2,type:"DELETE",status:"IN_REVIEW",createdAt:"2026-12-01T00:00:00.000Z",updatedAt:"2026-12-01T01:00:00.000Z",response:null,dataChanged:false};
const request=(method="GET",body)=>new Request("https://site.example/api/admin/governance/privacy-requests"+(method==="POST"?`/${id}/review`:""),{method,headers:{host:"site.example",origin:"https://site.example",cookie:"student_care_session="+"s".repeat(43),...(body?{"content-type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
test("governance BFF protects admin role, origin, exact replies and versioned review",async()=>{
 const original=globalThis.fetch;try{
  globalThis.fetch=fixtureFetch("admin",async()=>Response.json({data:[row]}));assert.equal((await forwardWebsiteGovernance(request(),["governance","privacy-requests"],"https://api.example",true)).status,200);
  globalThis.fetch=fixtureFetch("admin",async()=>Response.json({data:[{...row,guardianPhone:"private"}]}));assert.equal((await forwardWebsiteGovernance(request(),["governance","privacy-requests"],"https://api.example",true)).status,502);
  const input={version:1,action:"START",response:null,confirmed:true};globalThis.fetch=fixtureFetch("admin",async()=>Response.json({data:row}));assert.equal((await forwardWebsiteGovernance(request("POST",input),["governance","privacy-requests",id,"review"],"https://api.example",true)).status,200);
  globalThis.fetch=fixtureFetch("admin",async()=>Response.json({data:{...row,version:1}}));assert.equal((await forwardWebsiteGovernance(request("POST",input),["governance","privacy-requests",id,"review"],"https://api.example",true)).status,502);
  assert.equal((await forwardWebsiteGovernance(request("POST",{...input,confirmed:false}),["governance","privacy-requests",id,"review"],"https://api.example",true)).status,400);
  for(const role of ["staff","parent"]){globalThis.fetch=fixtureFetch(role,async()=>{throw Error("must not call storage");});assert.equal((await forwardWebsiteGovernance(request(),["governance","privacy-requests"],"https://api.example",true)).status,403);}
 }finally{globalThis.fetch=original;}
});
