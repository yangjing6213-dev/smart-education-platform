import assert from "node:assert/strict";
import test from "node:test";
import { parseOperationAuditFilter, parseOperationAuditPage } from "../src/operation-audit.js";
const filter = { from: "2026-12-01", to: "2026-12-01" };
test("audit filters accept bounded calendar dates and fixed sources, never caller scope", () => {
  assert.deepEqual(parseOperationAuditFilter(filter), filter);
  assert.deepEqual(parseOperationAuditFilter({ ...filter, source: "CREDENTIAL" }), {
    ...filter,
    source: "CREDENTIAL",
  });
  for (const raw of [
    { ...filter, campusId: "other" },
    { ...filter, from: "0000-01-01" },
    { ...filter, from: "2026-02-30" },
    { ...filter, to: "2027-01-01" },
    { ...filter, source: "UNTRUSTED" },
    { ...filter, cursor: "../private" },
  ])
    assert.equal(parseOperationAuditFilter(raw), null);
});
const row = {
  id: "a".repeat(32),
  source: "CREDENTIAL",
  action: "CREATED",
  version: 1,
  actorLabel: "虚构管理员",
  actorRef: "b".repeat(16),
  objectRef: "c".repeat(16),
  occurredAt: "2026-11-30T16:00:00.123456Z",
};
test("a campus creation is readable in both the directory and the full audit feed", () => {
  const campus = { ...row, source: "DIRECTORY", action: "CAMPUS_CREATED" };
  for (const filters of [filter, { ...filter, source: "DIRECTORY" }]) {
    const page = { filters, records: [campus], nextCursor: null };
    assert.deepEqual(parseOperationAuditPage(page), page);
    assert.equal(
      parseOperationAuditPage({ ...page, records: [{ ...campus, action: "UNKNOWN_ACTION" }] }),
      null,
    );
  }
});

test("audit pages retain precise microseconds, calendar scope and a bounded redacted ordered projection", () => {
  const page = { filters: filter, records: [row], nextCursor: null };
  assert.deepEqual(parseOperationAuditPage(page), page);
  for (const raw of [
    { ...page, phone: "private" },
    { ...page, records: [{ ...row, childName: "private" }] },
    { ...page, records: [{ ...row, occurredAt: "2026-11-30T15:59:59.999999Z" }] },
    { ...page, records: [{ ...row, action: "SEND_PRIVATE_MESSAGE" }] },
    { ...page, filters: { ...filter, source: "SUPPLY" } },
    { ...page, records: [row, row] },
    { ...page, nextCursor: "x".repeat(50) },
    { ...page, records: [row, { ...row, id: "d".repeat(32) }] },
  ])
    assert.equal(parseOperationAuditPage(raw), null);
  assert(
    parseOperationAuditPage({
      ...page,
      records: [{ ...row, occurredAt: "2026-11-30T16:00:00.123457Z", id: "d".repeat(32) }, row],
    }),
  );
});
