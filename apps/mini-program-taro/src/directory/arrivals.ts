import type { DirectoryStudent } from "../../../../packages/contracts/src/campus-directory";
import { parseAttendanceStaffList, type AttendanceStaffProjection as RecordRow } from "../../../../packages/contracts/src/attendance.ts";

export function attendanceClock() {
  const local = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString();
  return { day: local.slice(0, 10), time: local.slice(11, 16) };
}

export function canArrive(student: DirectoryStudent, row: RecordRow | undefined, day: string) {
  return student.record_status === "ACTIVE" && student.attendance_status === "NORMAL" &&
    (!row || (row.student_id === student.id && row.class_ref === student.class_ref && row.service_date === day &&
      row.status === "NOT_ARRIVED" &&
      row.correction_status !== "PENDING" && row.actions.includes("arrive")));
}

export function canWithdraw(student: DirectoryStudent, row: RecordRow | undefined, day: string) {
  return student.record_status === "ACTIVE" && row?.student_id === student.id && row.service_date === day &&
    row.class_ref === student.class_ref && row.status === "ARRIVED" && row.correction_status === null &&
    row.actions.includes("depart");
}

interface Batch {
  students: readonly DirectoryStudent[];
  rows: readonly RecordRow[];
  day: string;
  action: "arrive" | "withdraw";
  post: (path: string, body: unknown) => Promise<unknown>;
  authorized: () => boolean;
  clock?: typeof attendanceClock;
}

export async function writeArrivals({ students, rows, day, action, post, authorized, clock = attendanceClock }: Batch) {
  const available = () => authorized() && day === clock().day;
  const failed: string[] = [];
  let saved = 0;
  const path = "/staff/attendance-records";
  const unique = new Map(students.map(student => [student.id, student]));
  for (const student of unique.values()) {
    if (!available()) throw new Error("日期或权限已变化。");
    try {
      let row = rows.find(r => r.student_id === student.id);
      if (action === "arrive" && !row && canArrive(student, row, day)) {
        const created = await post(path, { student_id: student.id, service_date: day });
        row = parseAttendanceStaffList([created], day)?.[0];
      }
      if (!row || !available() || !(action === "arrive" ? canArrive : canWithdraw)(student, row, day))
        throw new Error("登记状态已变化。");
      const body = action === "arrive" ? { version: row.version, time: clock().time } : { version: row.version };
      const response = await post(path + "/" + encodeURIComponent(row.id) + "/" + action, body);
      const next = parseAttendanceStaffList([response], day)?.[0];
      if (!next || next.id !== row.id || next.student_id !== student.id ||
          next.class_ref !== student.class_ref || next.version <= row.version ||
          next.status !== (action === "arrive" ? "ARRIVED" : "NOT_ARRIVED"))
        throw new Error("登记回执不匹配。");
      saved++;
    } catch (error) {
      if (!available() || (typeof error === "object" && error !== null && "statusCode" in error &&
          [401, 403].includes(Number(error.statusCode)))) throw error;
      failed.push(student.name);
    }
  }
  return { saved, failed };
}
