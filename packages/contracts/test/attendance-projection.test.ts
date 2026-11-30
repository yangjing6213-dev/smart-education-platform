import assert from "node:assert/strict";
import test from "node:test";
import { parseAttendanceStaffList } from "../src/attendance.js";

test("attendance list rejects invalid or mismatched states instead of enabling arrival", () => {
  const record = {
    id: "00000000-0000-4000-8000-000000000001",
    student_id: "00000000-0000-4000-8000-000000000002",
    student_display_ref: "虚构孩子",
    class_ref: "虚构班级",
    service_date: "2026-12-01",
    status: "NOT_ARRIVED",
    arrival_time: null,
    departure_time: null,
    corrected: false,
    correction_status: null,
    version: 1,
    actions: ["arrive"],
  };
  assert.deepEqual(parseAttendanceStaffList([], record.service_date), []);
  assert.deepEqual(parseAttendanceStaffList([record], record.service_date), [record]);
  for (const change of [
    { status: "UNKNOWN" },
    { version: 0 },
    { service_date: "2026-12-02" },
    { actions: ["unknown"] },
    { correction_status: "UNKNOWN" },
    { arrival_time: "25:00" },
  ])
    assert.equal(
      parseAttendanceStaffList([{ ...record, ...change }], record.service_date),
      undefined,
    );
  assert.equal(parseAttendanceStaffList([record, record], record.service_date), undefined);
});
