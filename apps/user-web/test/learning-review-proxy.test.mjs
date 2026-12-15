/* global Request, Response */
import assert from "node:assert/strict";
import test from "node:test";
import {forwardWebsiteLearningReview} from "../../../packages/brand-assets/website-learning-review-proxy.ts";
import {fixtureFetch} from "../../../tests/e2e/helpers/website-role-fixture.mjs";
test("workbench returns only pending contact counts from the teacher's assigned classes", async () => {
  const original = globalThis.fetch;
  const date = "2026-12-14";
  const student = {
    studentId: "10000000-0000-4000-8000-000000000001", studentLabel: "模拟数据", classRef: "模拟班级",
    usedMinutes: 0, sessionCount: 0, completedSessions: 0, attentionCount: 0, activeSessions: 0,
    knowledgePoints: [], contactRequestedAt: "2026-12-12T00:00:00Z", publishedAt: null,
    canPublish: false, sourceFingerprint: "f".repeat(64),
  };
  try {
    globalThis.fetch = fixtureFetch("staff", async (_, init) => {
      assert.equal(init.headers.get("x-learning-queue"), "1");
      return Response.json({data: { date, assigned: true, students: [
        { ...student, contactQueue: { pending: 2, guardianOrder: 1 } },
        { ...student, studentId: "10000000-0000-4000-8000-000000000002" },
      ] }});
    });
    const response = await forwardWebsiteLearningReview(new Request(
      "https://site.example/api-local/staff/learning-review?date=" + date,
      {headers:{cookie:"student_care_session="+"s".repeat(43),"x-workbench-summary":"counts"}},
    ), ["staff","learning-review"], "https://api.example");
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {data:{pending:3}});
  } finally {
    globalThis.fetch = original;
  }
});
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
