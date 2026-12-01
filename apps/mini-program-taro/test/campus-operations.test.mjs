import assert from "node:assert/strict";
import test from "node:test";
import {URL} from "node:url";
import {loadLearningSafety,loadGovernance,sendGovernanceCommand,operationsMessage} from "../src/operations/campus-operations.ts";
import {governancePolicies} from "../../../packages/contracts/src/campus-governance.ts";
test("Mini management validates date scope before issuing a request and rejects fabricated reports",async()=>{
 let calls=0;const get=async()=>{calls++;return {};};
 await assert.rejects(loadLearningSafety(get,{from:"2026-12-01",to:"2026-12-31",campusId:"forged"}));assert.equal(calls,0);
 await assert.rejects(loadLearningSafety(get,{from:"2026-12-01",to:"2026-12-01"}));assert.equal(calls,1);
});
test("Mini parent governance loads only current policy, scoped records, and validates response IDs and versions",async()=>{
 const seen=[];const get=async path=>{seen.push(path);return path==="/consent-policies"?governancePolicies():[];};
 assert.deepEqual(await loadGovernance(get,false),{consents:[],privacy:[]});
 assert.deepEqual(seen,["/consents","/privacy-requests","/consent-policies"]);
 await assert.rejects(loadGovernance(async()=>[{privatePhone:"hidden"}],true));
 let sent=false;await assert.rejects(sendGovernanceCommand(async()=>{sent=true;return {}},{admin:false,kind:"consents",action:"revoke",id:"not-an-id",input:{version:1}}));assert.equal(sent,false);
 assert.equal(operationsMessage(new TypeError("Failed to fetch")),"资料暂不可用，请刷新后重试。");
});

test("learning safety uses the actual session path guard and refuses forged or arbitrary query paths",async()=>{
 const {InviteSession}=await import("../src/auth/invite-session.ts");
 const saved={accessToken:"s".repeat(43),expiresAt:"2099-12-01T00:00:00.000Z"},seen=[];
 const session=new InviteSession({baseUrl:"https://api.example.invalid",allowLocalHttp:false,sessionStore:{load:()=>saved,save(){},clear(){}},request:async(url)=>{const path=new URL(url).pathname+new URL(url).search;seen.push(path);return {statusCode:200,data:{data:path==="/me"?{actor_id:"10000000-0000-4000-8000-000000000001",display_name:"虚构管理员",memberships:[{status:"ACTIVE",capabilities:["memberships:manage"]}]}:{}}};}});
 await session.restore();
 await session.getAuthenticated("/admin/operations/learning-safety?from=2026-12-01&to=2026-12-01");
 const count=seen.length;
 for(const path of ["/admin/operations/learning-safety?from=2026-02-30&to=2026-03-01","/admin/operations/learning-safety?from=2026-12-01&to=2026-12-01&campusId=forged","/admin/operations/learning-safety?from=2026-12-01&to=2026-12-01#private","/admin/operations/learning-safety?from=2026-12-01&to=2026-12-01&from=2026-12-01","/parent/fees?scope=all"])await assert.rejects(session.getAuthenticated(path));
 await assert.rejects(session.postAuthenticated("/admin/operations/learning-safety?from=2026-12-01&to=2026-12-01",{}));
 assert.equal(seen.length,count);
});
