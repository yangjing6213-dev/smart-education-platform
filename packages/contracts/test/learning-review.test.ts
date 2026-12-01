import assert from "node:assert/strict";
import test from "node:test";
import { parseLearningReview, parseLearningReviewInput } from "../src/learning-review.js";
test("learning review accepts only an explicit human confirmation and a dated source fingerprint", () => {
  const input = {
    studentId: "10000000-0000-4000-8000-000000000001",
    date: "2026-12-01",
    sourceFingerprint: "a".repeat(64),
    confirmed: true,
  };
  assert.deepEqual(parseLearningReviewInput(input), input);
  for (const bad of [
    { ...input, confirmed: false },
    { ...input, date: "2026-02-30" },
    { ...input, tenantId: input.studentId },
    { ...input, sourceFingerprint: "a" },
  ])
    assert.equal(parseLearningReviewInput(bad), null);
  assert.equal(
    parseLearningReview({ date: input.date, assigned: false, students: [] })?.assigned,
    false,
  );
  assert.equal(
    parseLearningReview({ date: input.date, assigned: false, students: [], privateAnswers: [] }),
    null,
  );
});
