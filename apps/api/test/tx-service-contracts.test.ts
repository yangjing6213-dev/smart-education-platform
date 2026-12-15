import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { parseWebContactInput, parseLearningReviewInput } from "@student-care/contracts";
test("public inquiry accepts a campus label without any routing authority", () => {
  const base = { request_id: randomUUID(), contact_name:"模拟数据", phone:"13800000000", topic:null, consent:true };
  assert.deepEqual(parseWebContactInput(base), base);
  const selected = {...base,campus_preference:"四小校区"};
  assert.deepEqual(parseWebContactInput(selected),selected);
  assert.equal(parseWebContactInput({...base, campus_id:randomUUID()}),undefined);
  assert.equal(parseWebContactInput({...selected, campus_preference:" "}),undefined);
});
test("teacher contact confirmation cannot silently publish a summary", () => {
  const body = {studentId:randomUUID(),date:"2026-12-14",sourceFingerprint:"f".repeat(64),confirmed:true};
  const close={...body,action:"resolve-contact"};
  assert.deepEqual(parseLearningReviewInput(close),close);
  assert.equal(parseLearningReviewInput({...body,action:"unknown"}),null);
  assert.equal(parseLearningReviewInput({...close,confirmed:false}),null);
});
