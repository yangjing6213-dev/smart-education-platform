import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import { PrismaAttendanceService } from "../src/modules/attendance/prisma-attendance.service.js";
import { PrismaLeaveService } from "../src/modules/leave/prisma-leave.service.js";

const scope = { actorId: randomUUID(), tenantId: randomUUID(), campusId: randomUUID() };
const staff = {
  scopes: [{ scope, capabilities: ["attendance:write", "attendance:review"] }],
} as const;
const leaveStaff = { scopes: [{ scope, capabilities: ["leave:review"] }] } as const;
const student = { displayRef: "模拟学生", classRef: "模拟甲班", status: "ACTIVE" };
const day = new Date("2026-12-14");
const base = { ...scope, studentId: randomUUID(), student, version: 1, updatedAt: day };
const membershipCampus = {
  findMany: async () => [{ membershipId: randomUUID(), classAssignments: [student] }],
};

test("confirming multi-day leave conflicts with an arrival, departure or pending correction, but returning it remains possible", async () => {
  const leave = {
    ...base, id: randomUUID(), status: "SUBMITTED", reasonCategory: "FAMILY_ARRANGEMENT",
    startDate: new Date("2026-12-13"), endDate: new Date("2026-12-15"), acknowledged: false,
  };
  for (const record of [
    { status: "ARRIVED", corrections: [] },
    { status: "DEPARTED", corrections: [] },
    { status: "NOT_ARRIVED", corrections: [{ status: "PENDING" }] },
  ]) {
    const db = {
      $transaction: (run: (tx: unknown) => Promise<unknown>) => run(db),
      membershipCampus,
      attendanceRecord: { findFirst: async () => record },
      leaveRequest: { findFirst: async () => leave, updateMany: async () => ({ count: 1 }) },
      leaveRequestRevision: { create: async () => ({}) },
    };
    const service = new PrismaLeaveService(db as unknown as PrismaClient);
    const approved = await service.review(leaveStaff, leave.id, { version: 1, action: "confirm" });
    assert.ok(!approved.ok && approved.error.code === "CONFLICT_STATE");
    const returned = await service.review(leaveStaff, leave.id, { version: 1, action: "return" });
    assert.ok(returned.ok && returned.data.status === "RETURNED");
  }
});

test("a confirmed leave blocks backfilled attendance at both correction submission and independent review", async () => {
  const record = {
    ...base, id: randomUUID(), serviceDate: day, classRef: student.classRef, status: "NOT_ARRIVED",
    arrivalTime: null, departureTime: null, corrected: false, corrections: [],
  };
  const correction = {
    id: randomUUID(), requestedByMembershipId: randomUUID(), proposedStatus: "DEPARTED",
    proposedArrivalTime: "08:10", proposedDepartureTime: "16:00", status: "PENDING",
  };
  const db = {
    $transaction: (run: (tx: unknown) => Promise<unknown>) => run(db),
    membershipCampus,
    attendanceRecord: {
      findFirst: async () => record,
      updateMany: async () => ({ count: 1 }),
      findFirstOrThrow: async () => ({ ...record, version: 2, corrections: [correction] }),
    },
    attendanceCorrection: {
      create: async () => correction, findFirst: async () => correction, updateMany: async () => ({ count: 1 }),
    },
    attendanceRecordRevision: { create: async () => ({}) },
    leaveRequest: { findMany: async () => [{ startTime: null, endTime: null }] },
  };
  const service = new PrismaAttendanceService(db as unknown as PrismaClient, () => new Date("2026-12-14T10:00:00Z"));
  const proposed = await service.requestCorrection(staff, record.id, {
    version: 1, reason: "LATE_ENTRY",
    proposed: { status: "DEPARTED", arrival_time: "08:10", departure_time: "16:00" },
  });
  assert.ok(!proposed.ok && proposed.error.code === "CONFLICT_STATE");
  const approved = await service.reviewCorrection(staff, record.id, { version: 1, action: "approve" });
  assert.ok(!approved.ok && approved.error.code === "CONFLICT_STATE");
  const returned = await service.reviewCorrection(staff, record.id, { version: 1, action: "return" });
  assert.ok(returned.ok);
});

test("direct attendance uses Shanghai server minutes and stops at midnight, while corrections remain reviewable", async () => {
  let instant = new Date("2026-12-14T15:58:00Z");
  const record = {
    ...base, id: randomUUID(), serviceDate: day, classRef: student.classRef, status: "NOT_ARRIVED",
    arrivalTime: null, departureTime: null, corrected: false, corrections: [],
  };
  const db = {
    $transaction: (run: (tx: unknown) => Promise<unknown>) => run(db),
    membershipCampus,
    attendanceRecord: {
      findFirst: async () => record,
      updateMany: async ({ data }: { data: object }) => {
        const version = record.version + 1;
        Object.assign(record, data, { version });
        return { count: 1 };
      },
      findFirstOrThrow: async () => record,
    },
    attendanceCorrection: { create: async () => ({ id: randomUUID() }) },
    attendanceRecordRevision: { create: async () => ({}) },
    leaveRequest: { findMany: async () => [] },
  };
  const service = new PrismaAttendanceService(db as unknown as PrismaClient, () => instant);
  const arrived = await service.transition(staff, record.id, { version: 1, time: "09:10" }, "arrive");
  assert.ok(arrived.ok && arrived.data.arrival_time === "23:58");
  const lateEntry = {
    version: 2, reason: "LATE_ENTRY",
    proposed: { status: "DEPARTED", arrival_time: "23:58", departure_time: "23:59" },
  } as const;
  const future = await service.requestCorrection(staff, record.id, lateEntry);
  assert.ok(!future.ok && future.error.code === "CONFLICT_STATE");
  instant = new Date("2026-12-14T16:00:00Z");
  const yesterday = await service.getStaff(staff, record.id);
  assert.ok(yesterday.ok);
  assert.deepEqual(yesterday.data.actions, ["correct"]);
  const invalid = await service.transition(staff, record.id, { version: 2, time: "23:59" }, "depart");
  assert.ok(!invalid.ok && invalid.error.code === "CONFLICT_STATE");
  assert.equal(record.version, 2);
  assert.ok((await service.requestCorrection(staff, record.id, lateEntry)).ok);
  assert.equal(record.status, "ARRIVED");
  assert.equal(record.version, 3);
});
