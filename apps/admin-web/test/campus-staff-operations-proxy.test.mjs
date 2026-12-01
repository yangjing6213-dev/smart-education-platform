/* global Request, Response */
import assert from "node:assert/strict";
import test from "node:test";
import {forwardWebsiteStaffOperations} from "../../../packages/brand-assets/website-campus-staff-operations-proxy.ts";
import {fixtureFetch} from "../../../tests/e2e/helpers/website-role-fixture.mjs";
const request=()=>new Request("https://site.example/api/admin/staff-operations",{headers:{host:"site.example",cookie:"student_care_session="+"s".repeat(43)}});
test("staff operations BFF refuses private extra fields, role mismatch and unknown commands",async()=>{
 const original=globalThis.fetch;try{globalThis.fetch=fixtureFetch("admin",async()=>Response.json({data:{staff:[],records:[]}}));assert.equal((await forwardWebsiteStaffOperations(request(),["staff-operations"],"https://api.example")).status,200);globalThis.fetch=fixtureFetch("admin",async()=>Response.json({data:{staff:[],records:[],password:"private"}}));assert.equal((await forwardWebsiteStaffOperations(request(),["staff-operations"],"https://api.example")).status,502);
 for(const role of ["parent","staff"]){globalThis.fetch=fixtureFetch(role,async()=>{throw Error("must not call storage");});assert.equal((await forwardWebsiteStaffOperations(request(),["staff-operations"],"https://api.example")).status,403);}
 assert.equal((await forwardWebsiteStaffOperations(request(),["staff-operations","foreign"],"https://api.example")).status,404);
 }finally{globalThis.fetch=original;}
});
