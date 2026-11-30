import assert from "node:assert/strict";
import test from "node:test";
import {
  parsePickupExceptionInput,
  parsePickupExceptionDecision,
  parsePickupExceptionProjection,
} from "../src/pickup-exception.js";

const id = "a1652000-0000-4000-8000-000000000001";
test("pickup incidents accept only an identified child, calendar date and fixed category", () => {
  const input = { studentId: id, date: "2026-12-01", category: "INFORMATION_MISMATCH" };
  assert.deepEqual(parsePickupExceptionInput(input), input);
  for (const bad of [
    null,
    [],
    { ...input, tenantId: id },
    { ...input, credential: "private" },
    { ...input, date: "2026-02-30" },
    { ...input, studentId: "child" },
    { ...input, category: "FREE_TEXT" },
  ]) {
    assert.equal(parsePickupExceptionInput(bad), undefined);
  }
});
test("pickup incident decisions require a positive version and a matching fixed outcome", () => {
  assert.deepEqual(
    parsePickupExceptionDecision({ version: 1, action: "FOLLOW", outcome: "CONTACT_GUARDIAN" }),
    { version: 1, action: "FOLLOW", outcome: "CONTACT_GUARDIAN" },
  );
  assert.deepEqual(
    parsePickupExceptionDecision({ version: 2, action: "RESOLVE", outcome: "CONTACT_GUARDIAN" }),
    { version: 2, action: "RESOLVE", outcome: "CONTACT_GUARDIAN" },
  );
  for (const bad of [
    { version: 0, action: "FOLLOW", outcome: "CONTACT_GUARDIAN" },
    { version: 1, action: "FOLLOW" },
    { version: 1, action: "RESOLVE" },
    { version: 1, action: "RESOLVE", outcome: "RELEASE_CHILD" },
    { version: 1, action: "DELETE" },
  ]) {
    assert.equal(parsePickupExceptionDecision(bad), undefined);
  }
});
test("pickup incident projections fail closed on malformed state and duplicate records", () => {
  const row = {
    id,
    studentId: id,
    studentLabel: "虚构学生甲",
    classRef: "虚构一班",
    date: "2026-12-01",
    category: "OVERDUE",
    status: "OPEN",
    version: 1,
    outcome: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    reviewedAt: null,
  };
  const view = {
    records: [row],
    candidates: [{ id, label: "虚构学生甲", classRef: "虚构一班" }],
    canReport: true,
    canReview: false,
  };
  assert.deepEqual(parsePickupExceptionProjection(view), view);
  assert.equal(parsePickupExceptionProjection({ ...view, records: [row, row] }), undefined);
  assert.equal(
    parsePickupExceptionProjection({ ...view, records: [{ ...row, status: "RESOLVED" }] }),
    undefined,
  );
  assert.equal(parsePickupExceptionProjection({ ...view, canReview: "true" }), undefined);
});
