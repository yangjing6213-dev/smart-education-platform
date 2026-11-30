import assert from "node:assert/strict";
import test from "node:test";
import {
  loadStaffPickupExceptions,
  reportStaffPickupException,
} from "../src/pickup/pickup-exception.ts";
const id = "a1652000-0000-4000-8000-000000000001";
test("Mini incident reader accepts only the teacher projection", async () => {
  assert.deepEqual(
    await loadStaffPickupExceptions(async (path) => {
      assert.equal(path, "/staff/pickup-exceptions");
      return { records: [], candidates: [], canReport: true, canReview: false };
    }),
    { records: [], candidates: [], canReport: true, canReview: false },
  );
  await assert.rejects(
    loadStaffPickupExceptions(async () => ({
      records: [],
      candidates: [],
      canReport: true,
      canReview: true,
    })),
  );
});
test("Mini incident report sends only fixed fields and rejects a mismatched receipt", async () => {
  const input = { studentId: id, date: "2026-12-01", category: "OVERDUE" };
  const row = {
    ...input,
    id,
    studentLabel: "虚构学生甲",
    classRef: "虚构一班",
    status: "OPEN",
    version: 1,
    outcome: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    reviewedAt: null,
  };
  assert.deepEqual(
    await reportStaffPickupException(async (path, body) => {
      assert.equal(path, "/staff/pickup-exceptions");
      assert.deepEqual(body, input);
      return row;
    }, input),
    row,
  );
  await assert.rejects(
    reportStaffPickupException(
      async () => ({ ...row, studentId: "a1652000-0000-4000-8000-000000000002" }),
      input,
    ),
  );
  let invoked = false;
  await assert.rejects(
    reportStaffPickupException(
      async () => {
        invoked = true;
      },
      { ...input, credential: "private" },
    ),
  );
  assert.equal(invoked, false);
});
