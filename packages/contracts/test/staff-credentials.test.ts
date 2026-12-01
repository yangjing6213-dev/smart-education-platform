import assert from "node:assert/strict";
import test from "node:test";
import {
  parseStaffCredentialCreate,
  parseStaffCredentialEdit,
  parseStaffCredentialProjection,
  credentialExpiry,
} from "../src/staff-credentials.js";
const staffId = "00000000-0000-4000-8000-000000000001",
  id = "00000000-0000-4000-8000-000000000002";
const input = {
  staffId,
  category: "TEACHING_QUALIFICATION",
  issueDate: "2026-01-01",
  expiryDate: "2026-12-31",
  responsibleRole: "CAMPUS_OWNER",
};
test("credential metadata accepts exact manual inputs and rejects injected scope and invalid dates", () => {
  assert.deepEqual(parseStaffCredentialCreate(input), input);
  for (const raw of [
    { ...input, campusId: id },
    { ...input, expiryDate: "2025-01-01" },
    { ...input, issueDate: "0000-01-01" },
    { ...input, issueDate: "2026-02-30" },
    { ...input, category: "AUTOMATIC_CERTIFICATION" },
    { ...input, responsibleRole: "PLATFORM_ADMIN" },
    { ...input, staffId: "other" },
  ])
    assert.equal(parseStaffCredentialCreate(raw), null);
  const edit = {
    version: 1,
    issueDate: input.issueDate,
    expiryDate: input.expiryDate,
    responsibleRole: input.responsibleRole,
  };
  assert.deepEqual(parseStaffCredentialEdit(edit), edit);
  assert.equal(parseStaffCredentialEdit({ ...edit, version: 0 }), null);
  assert.equal(parseStaffCredentialEdit({ ...edit, staffId }), null);
});
test("credential expiry is an informational Beijing calendar boundary including thirty days", () => {
  assert.equal(credentialExpiry("2026-11-30", "2026-12-01"), "EXPIRED");
  assert.equal(credentialExpiry("2026-12-01", "2026-12-01"), "EXPIRING_SOON");
  assert.equal(credentialExpiry("2026-12-31", "2026-12-01"), "EXPIRING_SOON");
  assert.equal(credentialExpiry("2027-01-01", "2026-12-01"), "VALID");
});
test("credential projection ties scoped personnel to sequential immutable revisions and refuses private fields", () => {
  const revision = {
    version: 1,
    action: "CREATED",
    issueDate: input.issueDate,
    expiryDate: input.expiryDate,
    responsibleRole: input.responsibleRole,
    updatedAt: "2026-12-01T00:00:00.000Z",
    byLabel: "虚构管理员",
  };
  const row = {
    id,
    staffId,
    staffLabel: "虚构老师",
    category: input.category,
    issueDate: input.issueDate,
    expiryDate: input.expiryDate,
    responsibleRole: input.responsibleRole,
    version: 1,
    updatedAt: revision.updatedAt,
    expiryStatus: "EXPIRING_SOON",
    history: [revision],
  };
  const value = {
    asOf: "2026-12-01",
    staff: [{ id: staffId, label: "虚构老师", status: "ACTIVE" }],
    records: [row],
  };
  assert.deepEqual(parseStaffCredentialProjection(value), value);
  for (const raw of [
    { ...value, tenantId: id },
    { ...value, records: [row, row] },
    { ...value, staff: [] },
    { ...value, records: [{ ...row, staffLabel: "wrong" }] },
    { ...value, records: [{ ...row, expiryStatus: "VALID" }] },
    { ...value, records: [{ ...row, history: [] }] },
    { ...value, records: [{ ...row, history: [{ ...revision, version: 2 }] }] },
    { ...value, records: [{ ...row, certificateNumber: "private" }] },
  ])
    assert.equal(parseStaffCredentialProjection(raw), null);
});
