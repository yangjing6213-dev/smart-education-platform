import type { Prisma } from "../../generated/prisma/client.js";

const shanghaiClock = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function shanghaiParts(value: Date) {
  const parts = shanghaiClock.formatToParts(value);
  const values = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return {
    date: `${values.year}-${values.month}-${values.day}`,
    time: `${values.hour}:${values.minute}`,
  };
}

export function isValidTime(value: unknown): value is string {
  return typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function canDepart(arrival: string | null, now: string): boolean {
  return isValidTime(arrival) && arrival <= now;
}

type LeaveWindow = { startTime: string | null; endTime: string | null };

export function readLeaveTimes(
  startDate: string,
  endDate: string,
  start: unknown,
  end: unknown,
): LeaveWindow | undefined {
  if (start === undefined && end === undefined) return { startTime: null, endTime: null };
  if (startDate !== endDate || !isValidTime(start) || !isValidTime(end) || start >= end)
    return undefined;
  return { startTime: start, endTime: end };
}

// A point at the end of a leave window is available. A departure exactly at its start is valid.
export function stayOverlapsLeave(
  window: LeaveWindow,
  arrival: string | null,
  departure: string | null,
): boolean {
  const { startTime, endTime } = window;
  if (!startTime || !endTime || !isValidTime(arrival)) return true;
  return arrival < endTime && (arrival >= startTime || (departure !== null && departure > startTime));
}

// For an open stay, compare the interval already spent in care, never a predicted departure.
export function openStayEnd(serviceDate: string, now: Date): string {
  const current = shanghaiParts(now);
  return serviceDate === current.date ? current.time : "24:00";
}

export async function hasLeaveConflict(
  database: Prisma.TransactionClient,
  row: {
    tenantId: string;
    campusId: string;
    studentId: string;
    serviceDate: Date;
  },
  arrival: string | null,
  departure: string | null,
): Promise<boolean> {
  const leaves = await database.leaveRequest.findMany({
    where: {
      tenantId: row.tenantId,
      campusId: row.campusId,
      studentId: row.studentId,
      status: "CONFIRMED",
      startDate: { lte: row.serviceDate },
      endDate: { gte: row.serviceDate },
    },
    select: { startTime: true, endTime: true },
  });
  return leaves.some((window) => stayOverlapsLeave(window, arrival, departure));
}
