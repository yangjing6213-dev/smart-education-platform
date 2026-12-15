import assert from "node:assert/strict";
import test from "node:test";
import {loadStaffLearningReview,publishStaffLearningReview,resolveStaffLearningContact} from "../src/learning/staff-learning-review.ts";
test("native teacher review validates date and avoids scope claims or private projections",async()=>{
 const date="2026-12-01";let calls=0;
 assert.equal((await loadStaffLearningReview(async p=>{calls++;assert.equal(p,"/staff/learning-review?date="+date);return{date,assigned:false,students:[]}},date)).assigned,false);
 await assert.rejects(loadStaffLearningReview(async()=>{calls++;},"2026-02-30"));assert.equal(calls,1);
 await assert.rejects(loadStaffLearningReview(async()=>({date,assigned:false,students:[],privateAnswers:[]}),date));
 await assert.rejects(publishStaffLearningReview(async()=>{throw Error("must not write")},date,{canPublish:false}));
});

test("人工办结一次联系请求不发布学习摘要，无待办、回执错位或未更新均不确认", async () => {
  const date = "2026-12-14";
  const row = {
    studentId: "00000000-0000-4000-8000-000000000001", studentLabel: "模拟学生", classRef: "模拟班",
    usedMinutes: 0, sessionCount: 0, completedSessions: 0, attentionCount: 0, activeSessions: 0,
    knowledgePoints: [], contactRequestedAt: "2026-12-14T08:10:00.000Z",
    publishedAt: null, canPublish: false, sourceFingerprint: "a".repeat(64),
  };
  const resolved = { ...row, contactRequestedAt: null, sourceFingerprint:"b".repeat(64) };
  const view = student => ({date, assigned:true, students:[student]});
  const waiting = { ...row, contactQueue: { pending: 2, guardianOrder: 1 } };
  assert.deepEqual(await loadStaffLearningReview(async () => view(waiting), date), view(waiting));
  await assert.rejects(loadStaffLearningReview(async () => view({ ...waiting, contactQueue: { pending: 2, guardianOrder: 0 } }), date));
  const calls = [];
  const post = async (path, body) => { calls.push([path, body]); return view(resolved); };
  await assert.rejects(resolveStaffLearningContact(post, date, resolved));
  assert.equal(calls.length, 0);
  assert.deepEqual(await resolveStaffLearningContact(post, date, row), view(resolved));
  assert.deepEqual(calls, [["/staff/learning-review", {
    studentId:row.studentId, date, sourceFingerprint:row.sourceFingerprint, confirmed:true, action:"resolve-contact",
  }]]);
  await assert.rejects(resolveStaffLearningContact(async () => view(row), date, row));
  await assert.rejects(resolveStaffLearningContact(async () => view({
    ...resolved, studentId:"00000000-0000-4000-8000-000000000002",
  }), date, row));
});

test("当日新练习复核时只提交新来源版本，按服务端最新累计数展示", async () => {
  const date="2026-12-14", studentId="00000000-0000-4000-8000-000000000001";
  const row = {
    studentId, studentLabel:"模拟学生", classRef:"模拟班", usedMinutes:12, sessionCount:2,
    completedSessions:2, attentionCount:0, activeSessions:0, knowledgePoints:[], contactRequestedAt:null,
    publishedAt:null, canPublish:true, sourceFingerprint:"b".repeat(64),
  };
  const result = await publishStaffLearningReview(async (path, body) => {
    assert.equal(path,"/staff/learning-review");
    assert.deepEqual(body,{studentId, date, sourceFingerprint:row.sourceFingerprint, confirmed:true});
    return {date,assigned:true,students:[{...row,canPublish:false,publishedAt:"2026-12-14T11:00:00.000Z"}]};
  }, date, row);
  assert.equal(result.students[0].sessionCount,2);
});
