/* global Request, Response */
import assert from "node:assert/strict";
import test from "node:test";
import {forwardWebsiteLearningReview} from "../../../packages/brand-assets/website-learning-review-proxy.ts";
import {fixtureFetch} from "../../../tests/e2e/helpers/website-role-fixture.mjs";
test("teacher review BFF enforces teacher identity, exact date, origin and private projection",async()=>{
 const old=globalThis.fetch,path=["staff","learning-review"],date="2026-12-01";
 const request=(search="?date="+date,extra={})=>new Request("https://site.example/api-local/staff/learning-review"+search,{headers:{host:"site.example",cookie:"student_care_session="+"s".repeat(43),...extra}});
 try{globalThis.fetch=fixtureFetch("staff",async()=>Response.json({data:{date,assigned:false,students:[]}}));assert.equal((await forwardWebsiteLearningReview(request(),path,"https://api.example")).status,200);
  for(const search of ["","?date=2026-02-30","?date="+date+"&date="+date,"?date="+date+"&tenant_id=spoof"])assert.equal((await forwardWebsiteLearningReview(request(search),path,"https://api.example")).status,400);
  assert.equal((await forwardWebsiteLearningReview(request(undefined,{"x-campus-id":"spoof"}),path,"https://api.example")).status,400);
  for(const role of ["parent","admin"]){globalThis.fetch=fixtureFetch(role,async()=>{throw Error("business call must not run")});assert.equal((await forwardWebsiteLearningReview(request(),path,"https://api.example")).status,403);}
  globalThis.fetch=fixtureFetch("staff",async()=>Response.json({data:{date,assigned:false,students:[],rawAnswers:[]}}));assert.equal((await forwardWebsiteLearningReview(request(),path,"https://api.example")).status,502);
 }finally{globalThis.fetch=old;}
});
