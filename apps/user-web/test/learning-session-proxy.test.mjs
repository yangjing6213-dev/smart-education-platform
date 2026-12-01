/* global Request, Response */
import assert from "node:assert/strict";
import test from "node:test";
import { forwardWebsiteLearningSessions } from "../../../packages/brand-assets/website-learning-session-proxy.ts";
import { fixtureFetch } from "../../../tests/e2e/helpers/website-role-fixture.mjs";
const id = "10000000-0000-4000-8000-000000000001",
  studentId = "10000000-0000-4000-8000-000000000002";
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
function req(path, body, origin = "https://site.example") {
  return new Request("https://site.example/api-local/" + path.join("/"), {
    method: body ? "POST" : "GET",
    headers: {
      host: "site.example",
      cookie: "student_care_session=" + "s".repeat(43),
      ...(body ? { origin, "content-type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}
test("website fixed sessions enforce role, origin, exact projection and version", async () => {
  const original = globalThis.fetch;
  const list = ["parent", "students", studentId, "learning-sessions"],
    detail = ["parent", "learning-sessions", id];
  try {
    globalThis.fetch = fixtureFetch("parent", async () => Response.json({ data: [view] }));
    assert.equal(
      (await forwardWebsiteLearningSessions(req(list), list, "https://api.example")).status,
      200,
    );
    globalThis.fetch = fixtureFetch("parent", async () => Response.json({ data: view }));
    assert.equal(
      (await forwardWebsiteLearningSessions(req(detail), detail, "https://api.example")).status,
      200,
    );
    globalThis.fetch = fixtureFetch("parent", async () =>
      Response.json({ data: { ...view, privateAnswer: "B" } }),
    );
    assert.equal(
      (await forwardWebsiteLearningSessions(req(detail), detail, "https://api.example")).status,
      502,
    );
    const answer = [...detail, "answer"],
      input = { itemId: "main", choice: "B", expectedVersion: 1 };
    assert.equal(
      (
        await forwardWebsiteLearningSessions(
          req(answer, input, "https://other.example"),
          answer,
          "https://api.example",
        )
      ).status,
      403,
    );
    globalThis.fetch = fixtureFetch("parent", async () => Response.json({ data: view }));
    assert.equal(
      (await forwardWebsiteLearningSessions(req(answer, input), answer, "https://api.example"))
        .status,
      502,
    );
    globalThis.fetch = fixtureFetch("parent", async () =>
      Response.json({ data: { ...view, version: 2, mainCorrect: true } }),
    );
    assert.equal(
      (await forwardWebsiteLearningSessions(req(answer, input), answer, "https://api.example"))
        .status,
      200,
    );
    for (const role of ["admin", "staff"]) {
      globalThis.fetch = fixtureFetch(role, async () => {
        throw Error("must not request sessions");
      });
      assert.equal(
        (await forwardWebsiteLearningSessions(req(detail), detail, "https://api.example")).status,
        403,
      );
    }
    assert.equal(
      (
        await forwardWebsiteLearningSessions(
          req([...detail, "raw"]),
          [...detail, "raw"],
          "https://api.example",
        )
      ).status,
      404,
    );
  } finally {
    globalThis.fetch = original;
  }
});
