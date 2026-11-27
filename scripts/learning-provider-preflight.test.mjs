import assert from "node:assert/strict";
import test from "node:test";
import { makeProbe, checkReply } from "./learning-provider-preflight.mjs";

test("builds a fixed, anonymous first-hint exercise", () => {
  const probe = makeProbe();
  assert.match(probe.question, /238.*165/);
  assert.deepEqual(Object.keys(probe).sort(), ["allowedHints", "instruction", "level", "question"]);
  assert.equal(probe.level, 0);
  assert.throws(() => makeProbe({ studentId: "example" }));
});

test("accepts exactly one reviewed first-level hint choice", () => {
  for (const hint of makeProbe().allowedHints) {
    assert.equal(checkReply(JSON.stringify({ hintId: hint.id })), hint.text);
  }
});

test("rejects answers, extra fields, malformed and oversized output", () => {
  for (const response of [
    "403",
    "给出最终答案",
    "{}",
    '{"hintId":"unknown"}',
    '{"hintId":"columns","answer":"403"}',
    '["columns"]',
    "x".repeat(4097),
  ])
    assert.throws(() => checkReply(response));
});
