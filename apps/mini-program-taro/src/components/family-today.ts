import type { AttendanceParentProjection } from "../../../../packages/contracts/src/attendance.ts";

// The parent feed does not identify individual children. Never match a row by
// display name or present these figures as the selected child's attendance.
export function familyAttendance(rows: unknown, day: string): string {
  if (!Array.isArray(rows)) throw new Error("到校记录格式错误");
  const ids = new Set<string>();
  const today: AttendanceParentProjection[] = [];
  const validTime = (time: unknown) => time === null ||
    (typeof time === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time));
  for (const row of rows) {
    if (!row || typeof row.id !== "string" || !row.id || ids.has(row.id) ||
      typeof row.service_date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(row.service_date) ||
      !["ARRIVED","NOT_ARRIVED","DEPARTED"].includes(row.status) ||
      !validTime(row.arrival_time) || !validTime(row.departure_time) ||
      typeof row.confirmed_leave !== "boolean" || typeof row.corrected !== "boolean") {
      throw new Error("到校记录格式错误");
    }
    ids.add(row.id);
    if (row.service_date === day) today.push(row);
  }
  const arrived = today.filter(row => row.status === "ARRIVED" || row.status === "DEPARTED");
  const departed = arrived.filter(row => row.status === "DEPARTED");
  if (!arrived.length) return "暂无到校记录";
  return "到校 " + arrived.length + " 人次" + (departed.length ? " · 离园 " + departed.length + " 人次" : "");
}
