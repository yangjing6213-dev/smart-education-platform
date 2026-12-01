import assert from "node:assert/strict";
import test from "node:test";
import {loadStaffLearningReview,publishStaffLearningReview} from "../src/learning/staff-learning-review.ts";
test("native teacher review validates date and avoids scope claims or private projections",async()=>{
 const date="2026-12-01";let calls=0;
 assert.equal((await loadStaffLearningReview(async p=>{calls++;assert.equal(p,"/staff/learning-review?date="+date);return{date,assigned:false,students:[]}},date)).assigned,false);
 await assert.rejects(loadStaffLearningReview(async()=>{calls++;},"2026-02-30"));assert.equal(calls,1);
 await assert.rejects(loadStaffLearningReview(async()=>({date,assigned:false,students:[],privateAnswers:[]}),date));
 await assert.rejects(publishStaffLearningReview(async()=>{throw Error("must not write")},date,{canPublish:false}));
});
