import assert from "node:assert/strict";
import test from "node:test";
import { parseLearningSafetyFilter, parseLearningSafetyReport, learningRate } from "../src/campus-operations.js";

test("learning summary accepts exact Shanghai date ranges and explicit unknown safety coverage", () => {
  assert.deepEqual(parseLearningSafetyFilter({from:"2026-11-01",to:"2026-12-01"}), {from:"2026-11-01",to:"2026-12-01"});
  for (const input of [{from:"2026-11-31",to:"2026-12-01"},{from:"2026-11-01",to:"2026-12-02"},{from:"2026-12-01",to:"2026-11-30"},{from:"2026-11-01",to:"2026-11-02",campusId:"forged"}]) assert.equal(parseLearningSafetyFilter(input),null);
  assert.deepEqual(learningRate(1,3),{numerator:1,denominator:3,percent:33.3});
  assert.deepEqual(learningRate(0,0),{numerator:0,denominator:0,percent:null});
  const counts={sessions:3,active:1,completed:1,closed:0,expired:1,hintedSessions:2,hintDisplays:4,mainAttempts:3,wrongAttempts:2,mainCorrectSessions:1,firstAttemptCorrectSessions:0,answeredAfterHintSessions:1,practiceAnswers:2,practiceCorrect:1,needsTeacherFollowUpSessions:1};
  const report={metricVersion:"PERSISTED_LEARNING_SAFETY_V1",filters:{from:"2026-12-01",to:"2026-12-01"},asOf:"2026-12-01T10:00:00.000Z",basis:"SESSION_START_SHANGHAI",counts,rates:{answerError:learningRate(2,3),hintContinuation:learningRate(1,2),practiceCompletion:learningRate(2,2),practiceAccuracy:learningRate(1,2)},unrecorded:["SEVERE_SAFETY_EVENTS","TEACHER_HANDOFFS"]};
  assert.deepEqual(parseLearningSafetyReport(report),report);
  assert.equal(parseLearningSafetyReport({...report,studentName:"private"}),null);
  assert.equal(parseLearningSafetyReport({...report,counts:{...counts,sessions:4}}),null);
  assert.equal(parseLearningSafetyReport({...report,rates:{...report.rates,answerError:learningRate(1,3)}}),null);
});
