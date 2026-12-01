import assert from "node:assert/strict";
import test from "node:test";
import {existsSync,readFileSync} from "node:fs";
import { parseLearningSession, parseLearningSessionInput } from "../src/learning-session.js";
const id = "10000000-0000-4000-8000-000000000001";
const studentId = "10000000-0000-4000-8000-000000000002";
const choices = [
  { id: "A", label: "1" },
  { id: "B", label: "2" },
  { id: "C", label: "3" },
];
const view = {
  id,
  studentId,
  version: 1,
  status: "ACTIVE",
  consentVersion: "LEARNING_DEMO_V2",
  consentedAt: "2026-12-01T00:00:00.000Z",
  guidanceMode: "FIXED_LOCAL",
  studentLabel: "虚构练习学生",
  question: {
    id: "math-grade-3-addition-01",
    grade: "三年级",
    subject: "数学",
    prompt: "固定练习",
    knowledgePoint: "加法",
    choices,
  },
  durationMinutes: 5,
  startedAt: "2026-12-01T00:00:00.000Z",
  endsAt: "2026-12-01T00:05:00.000Z",
  mainAttempts: 0,
  lastHintAtAttempt: 0,
  mainCorrect: false,
  highestHintLevel: -1,
  visibleHint: null,
  consolidation: [],
  needsTeacherFollowUp: false,
};
test("fixed learning projections reject extra content, foreign children and invalid fields", () => {
  assert.deepEqual(parseLearningSession(view, studentId), view);
  for (const invalid of [
    { ...view, modelLog: "private" },
    { ...view, studentId: id },
    { ...view, version: 0 },
    { ...view, endsAt: view.startedAt },
    { ...view, question: { ...view.question, answer: "B" } },
    { ...view, mainAttempts: -1 },
    { ...view, visibleHint: { level: 4, text: "private" } },
  ])
    assert.equal(parseLearningSession(invalid, studentId), null);
});
test("fixed learning commands have exact keys and valid optimistic versions", () => {
  assert.ok(
    parseLearningSessionInput("start", {
      questionId: "math-grade-3-addition-01",
      consentVersion: "LEARNING_DEMO_V2",
      durationMinutes: 5,
    }),
  );
  assert.ok(
    parseLearningSessionInput("answer", { itemId: "main", choice: "B", expectedVersion: 1 }),
  );
  assert.ok(parseLearningSessionInput("hint", { level: 0, expectedVersion: 2 }));
  assert.ok(parseLearningSessionInput("close", { expectedVersion: 3 }));
  for (const [action, data] of [
    ["start", { questionId: "other", consentVersion: "LEARNING_DEMO_V2", durationMinutes: 5 }],
    ["answer", { itemId: "main", choice: "D", expectedVersion: 1 }],
    ["hint", { level: 4, expectedVersion: 1 }],
    ["close", { expectedVersion: 0 }],
    ["close", { expectedVersion: 1, campusId: id }],
  ] as readonly (readonly [string, unknown])[])
    assert.equal(parseLearningSessionInput(action, data), null);
});

test("OpenAPI declares the trusted fixed-question parent learning session routes", () => {
  const document = JSON.parse(readFileSync(existsSync(new URL("../openapi/v1.json", import.meta.url)) ? new URL("../openapi/v1.json", import.meta.url) : new URL("../../openapi/v1.json", import.meta.url), "utf8")) as {
    paths: Record<string, Record<string, unknown>>;
  };
  const required = [
    "/parent/students/{studentId}/learning-sessions",
    "/parent/learning-sessions/{sessionId}",
    "/parent/learning-sessions/{sessionId}/answer",
    "/parent/learning-sessions/{sessionId}/hint",
    "/parent/learning-sessions/{sessionId}/close",
  ];

  for (const path of required) {
    assert.ok(document.paths[path], `OpenAPI is missing ${path}`);
  }
  assert.ok(document.paths[required[0]!]?.get);
  assert.ok(document.paths[required[0]!]?.post);
  assert.ok(document.paths[required[1]!]?.get);
  assert.ok(document.paths[required[2]!]?.post);
  assert.ok(document.paths[required[3]!]?.post);
  assert.ok(document.paths[required[4]!]?.post);
});
