/* global Request, Response, URL */
import assert from "node:assert/strict";
import test from "node:test";
import {forwardWebsiteCampusOperations} from "../../../packages/brand-assets/website-campus-operations-proxy.ts";
import {fixtureFetch} from "../../../tests/e2e/helpers/website-role-fixture.mjs";
const counts={sessions:0,active:0,completed:0,closed:0,expired:0,hintedSessions:0,hintDisplays:0,mainAttempts:0,wrongAttempts:0,mainCorrectSessions:0,firstAttemptCorrectSessions:0,answeredAfterHintSessions:0,practiceAnswers:0,practiceCorrect:0,needsTeacherFollowUpSessions:0},rate={numerator:0,denominator:0,percent:null},data={metricVersion:"PERSISTED_LEARNING_SAFETY_V1",filters:{from:"2026-12-01",to:"2026-12-01"},asOf:"2026-12-01T10:00:00.000Z",basis:"SESSION_START_SHANGHAI",counts,rates:{answerError:rate,hintContinuation:rate,practiceCompletion:rate,practiceAccuracy:rate},unrecorded:["SEVERE_SAFETY_EVENTS","TEACHER_HANDOFFS"]};
const request=(query="?from=2026-12-01&to=2026-12-01")=>new Request("https://site.example/api/admin/operations/learning-safety"+query,{headers:{host:"site.example",cookie:"student_care_session="+"s".repeat(43)}});
test("learning BFF only forwards a selected-campus admin's exact report and refuses private or contradictory fields",async()=>{
 const original=globalThis.fetch;try{
   let calls=0;globalThis.fetch=fixtureFetch("admin",async(url)=>{calls++;assert.equal(new URL(url).pathname,"/admin/operations/learning-safety");return Response.json({data});});
   assert.equal((await forwardWebsiteCampusOperations(request(),["operations","learning-safety"],"https://api.example")).status,200);assert.equal(calls,1);
   for(const invalid of [{...data,child:"private"},{...data,filters:{from:"2026-12-02",to:"2026-12-02"}},{...data,counts:{...counts,sessions:1}}]){globalThis.fetch=fixtureFetch("admin",async()=>Response.json({data:invalid}));assert.equal((await forwardWebsiteCampusOperations(request(),["operations","learning-safety"],"https://api.example")).status,502);}
   for(const role of ["staff","parent"]){globalThis.fetch=fixtureFetch(role,async()=>{throw Error("must not call business");});assert.equal((await forwardWebsiteCampusOperations(request(),["operations","learning-safety"],"https://api.example")).status,403);}
   for(const query of ["","?from=2026-12-01&to=2027-01-02","?from=2026-12-01&to=2026-12-01&tenantId=forged","?from=2026-12-01&from=2026-12-01&to=2026-12-01"])assert.equal((await forwardWebsiteCampusOperations(request(query),["operations","learning-safety"],"https://api.example")).status,400);
 }finally{globalThis.fetch=original;}
});
