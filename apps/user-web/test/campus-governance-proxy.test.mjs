/* global Request, Response */
import assert from "node:assert/strict";
import test from "node:test";
import {forwardWebsiteGovernance} from "../../../packages/brand-assets/website-campus-governance-proxy.ts";
import {governancePolicies} from "../../../packages/contracts/src/campus-governance.ts";
import {fixtureFetch} from "../../../tests/e2e/helpers/website-role-fixture.mjs";
const request=(query="")=>new Request("https://site.example/api-local/consent-policies"+query,{headers:{host:"site.example",cookie:"student_care_session="+"s".repeat(43)}});
test("parent governance forwards canonical current policies and rejects other roles and forged scope",async()=>{
 const original=globalThis.fetch;try{globalThis.fetch=fixtureFetch("parent",async()=>Response.json({data:governancePolicies()}));assert.equal((await forwardWebsiteGovernance(request(),["consent-policies"],"https://api.example")).status,200);assert.equal((await forwardWebsiteGovernance(request("?campus_id=foreign"),["consent-policies"],"https://api.example")).status,400);
 for(const role of ["admin","staff"]){globalThis.fetch=fixtureFetch(role,async()=>{throw Error("must not call storage");});assert.equal((await forwardWebsiteGovernance(request(),["consent-policies"],"https://api.example")).status,403);}
 }finally{globalThis.fetch=original;}
});
