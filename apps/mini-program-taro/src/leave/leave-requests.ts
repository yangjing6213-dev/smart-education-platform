import { validLeaveNote } from "../../../../packages/contracts/src/leave.ts";
export type LeaveReasonCategory = "FAMILY_ARRANGEMENT" | "TEMPORARY_MATTER";
export type ParentLeaveAction = "resubmit" | "withdraw" | "acknowledge";
export type StaffLeaveAction = "confirm" | "return";
export type LeaveRequestStatus = "SUBMITTED" | "RETURNED" | "CONFIRMED" | "WITHDRAWN";

type LeavePeriod = {
  readonly startDate: string;
  readonly endDate: string;
  readonly startTime?: string;
  readonly endTime?: string;
};

export type ParentLeaveRequest = LeavePeriod & {
  readonly id: string;
  readonly studentId: string;
  readonly studentLabel: string;
  readonly reasonCategory: LeaveReasonCategory;
  readonly reasonNote?: string;
  readonly status: LeaveRequestStatus;
  readonly version: number;
  readonly acknowledged: boolean;
  readonly actions: readonly ParentLeaveAction[];
  readonly updatedAt: string;
};

export type StaffLeaveRequest = Omit<ParentLeaveRequest, "actions"> & {
  readonly classLabel: string;
  readonly actions: readonly StaffLeaveAction[];
};

export type AuthenticatedGet = (path: string) => Promise<unknown>;
export type AuthenticatedPost = (path: string, body: unknown) => Promise<unknown>;

export type ParentLeaveInput = LeavePeriod & {
  readonly studentId: string;
  readonly reasonCategory: LeaveReasonCategory;
  readonly reasonNote?: string;
};

export type ParentResubmitInput = Omit<ParentLeaveInput, "studentId">;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/u;
const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/u;
const REASONS: readonly LeaveReasonCategory[] = ["FAMILY_ARRANGEMENT", "TEMPORARY_MATTER"];
const STATUSES: readonly LeaveRequestStatus[] = ["SUBMITTED", "RETURNED", "CONFIRMED", "WITHDRAWN"];
const PARENT_ACTIONS: readonly ParentLeaveAction[] = ["resubmit", "withdraw", "acknowledge"];
const STAFF_ACTIONS: readonly StaffLeaveAction[] = ["confirm", "return"];

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function exactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(value);
  return actual.length === keys.length && actual.every((key) => keys.includes(key));
}

function date(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function timestamp(value: unknown): value is string {
  return (
    typeof value === "string" && ISO_TIMESTAMP.test(value) && Number.isFinite(Date.parse(value))
  );
}

function label(value: unknown): value is string {
  return (
    typeof value === "string" &&
    !!value.trim() &&
    value.length <= 80 &&
    !UUID.test(value.trim())
  );
}

function version(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) > 0;
}

function actionList<T extends string>(value: unknown, allowed: readonly T[]): value is T[] {
  return (
    Array.isArray(value) &&
    value.length <= allowed.length &&
    value.every((action, index) => allowed.includes(action as T) && value.indexOf(action) === index)
  );
}

function clock(value: unknown): value is string {
  return typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/u.test(value);
}

function timeFields(value: Record<string, unknown>) {
  if (!("start_time" in value || "end_time" in value)) return {};
  if (!clock(value.start_time) || !clock(value.end_time) ||
      value.start_date !== value.end_date || value.start_time >= value.end_time)
    throw new Error("请假时段格式不正确。");
  return { startTime: value.start_time, endTime: value.end_time };
}

function sendTimes(input: LeavePeriod) {
  if (!("startTime" in input || "endTime" in input)) return {};
  if (input.startDate !== input.endDate || !clock(input.startTime) || !clock(input.endTime) || input.startTime >= input.endTime)
    throw new Error("请假时段应在同一天，结束时间应晚于开始时间。");
  return { start_time: input.startTime, end_time: input.endTime };
}

function samePeriod(a: LeavePeriod, b: LeavePeriod) {
  return a.startDate === b.startDate && a.endDate === b.endDate &&
    a.startTime === b.startTime && a.endTime === b.endTime;
}

export function leavePeriod(row: LeavePeriod) {
  if (row.startTime && row.endTime)
    return row.startDate + " " + row.startTime + " 至 " + row.endTime + "（北京时间）";
  return row.startDate === row.endDate ? row.startDate + " 全天" : row.startDate + " 至 " + row.endDate;
}

function parseParentRequest(value: unknown): ParentLeaveRequest {
  const keys = [
    "id",
    "student_id",
    "student_display_ref",
    "start_date",
    "end_date",
    "reason_category",
    ...(record(value) && "reason_note" in value ? ["reason_note"] : []),
    "status",
    "version",
    "acknowledged",
    "actions",
    "updated_at",
  ];
  if (
    !record(value) ||
    !exactKeys(value, "start_time" in value ? [...keys, "start_time", "end_time"] : keys) ||
    typeof value.id !== "string" ||
    !UUID.test(value.id) ||
    typeof value.student_id !== "string" ||
    !UUID.test(value.student_id) ||
    !label(value.student_display_ref) ||
    !date(value.start_date) ||
    !date(value.end_date) ||
    value.start_date > value.end_date ||
    !REASONS.includes(value.reason_category as LeaveReasonCategory) ||
    ("reason_note" in value && !validLeaveNote(value.reason_note)) ||
    !STATUSES.includes(value.status as LeaveRequestStatus) ||
    !version(value.version) ||
    typeof value.acknowledged !== "boolean" ||
    !actionList(value.actions, PARENT_ACTIONS) ||
    !timestamp(value.updated_at)
  ) {
    throw new Error("请假申请信息格式不正确。");
  }
  // 请求头丢失时，服务端在称呼前加时段。须在页面使用绑定称呼前恢复时间。
  const display = value.student_display_ref.trim();
  const encoded = !("start_time" in value) && /^时段假 \d{2}:\d{2}–/u.test(display);
  const interval = encoded ? /^时段假 (\d{2}:\d{2})–(\d{2}:\d{2}) · (.+)$/u.exec(display) : null;
  if (encoded && (!interval || !label(interval[3]))) throw new Error("请假时段格式不正确。");
  return {
    id: value.id,
    studentId: value.student_id,
    studentLabel: interval?.[3]?.trim() ?? display,
    startDate: value.start_date,
    endDate: value.end_date,
    ...timeFields(interval ? { ...value, start_time: interval[1], end_time: interval[2] } : value),
    reasonCategory: value.reason_category as LeaveReasonCategory,
    ...(typeof value.reason_note === "string" ? { reasonNote: value.reason_note } : {}),
    status: value.status as LeaveRequestStatus,
    version: value.version,
    acknowledged: value.acknowledged,
    actions: value.actions,
    updatedAt: value.updated_at,
  };
}

function parseStaffRequest(value: unknown, pendingOnly = true): StaffLeaveRequest {
  if (!record(value)) throw new Error("请假审核信息格式不正确。");
  const keys = [
    "id",
    "student_id",
    "student_display_ref",
    "start_date",
    "end_date",
    "reason_category",
    ...(record(value) && "reason_note" in value ? ["reason_note"] : []),
    "status",
    "version",
    "acknowledged",
    "actions",
    "updated_at",
    "class_ref",
  ];
  if (
    !exactKeys(value, "start_time" in value ? [...keys, "start_time", "end_time"] : keys) ||
    !label(value.class_ref) ||
    !STATUSES.includes(value.status as LeaveRequestStatus) ||
    !actionList(value.actions, STAFF_ACTIONS)
  ) {
    throw new Error("请假审核信息格式不正确。");
  }
  if (
    (pendingOnly && value.status !== "SUBMITTED") ||
    (value.status === "SUBMITTED" && value.actions.length === 0) ||
    (value.status !== "SUBMITTED" && value.actions.length !== 0)
  ) {
    throw new Error("请假审核状态格式不正确。");
  }
  const parent = parseParentRequest({
    id: value.id,
    student_id: value.student_id,
    student_display_ref: value.student_display_ref,
    start_date: value.start_date,
    end_date: value.end_date,
    ...("start_time" in value ? { start_time: value.start_time, end_time: value.end_time } : {}),
    reason_category: value.reason_category,
    ...("reason_note" in value ? { reason_note: value.reason_note } : {}),
    status: value.status,
    version: value.version,
    acknowledged: value.acknowledged,
    actions: [],
    updated_at: value.updated_at,
  });
  return { ...parent, classLabel: value.class_ref.trim(), actions: value.actions };
}

function parseList<T extends { readonly id: string }>(value: unknown, parse: (item: unknown) => T, message: string): T[] {
  if (!Array.isArray(value)) throw new Error(message);
  const result: T[] = [];
  const ids = new Set<string>();
  const batchSize = 100;
  for (let offset = 0; offset < value.length; offset += batchSize) {
    for (const row of value.slice(offset, offset + batchSize)) {
      const item = parse(row);
      const id = item.id.toLowerCase();
      if (ids.has(id)) throw new Error(message);
      ids.add(id);
      result.push(item);
    }
  }
  return result;
}

export const LEAVE_PAGE_SIZE = 20;

export function leavePage<T>(filtered: readonly T[], requested: number) {
  const pages = Math.max(1, Math.ceil(filtered.length / LEAVE_PAGE_SIZE));
  const page = Math.max(1, Math.min(requested, pages));
  const offset = (page - 1) * LEAVE_PAGE_SIZE;
  return { page, pages, rows: filtered.slice(offset, offset + LEAVE_PAGE_SIZE) };
}

function validInput(input: ParentLeaveInput | ParentResubmitInput): boolean {
  return (
    date(input.startDate) &&
    date(input.endDate) &&
    input.startDate <= input.endDate &&
    (input.reasonNote === undefined || validLeaveNote(input.reasonNote)) &&
    REASONS.includes(input.reasonCategory)
  );
}

export async function loadParentLeaveRequests(get: AuthenticatedGet): Promise<ParentLeaveRequest[]> {
  return parseList(await get("/parent/leave-requests"), parseParentRequest, "请假申请列表格式不正确。");
}

export async function createParentLeaveRequest(
  post: AuthenticatedPost,
  input: ParentLeaveInput,
): Promise<ParentLeaveRequest> {
  if (!UUID.test(input.studentId)) throw new Error("请选择已确认关联的学生。");
  if (!validInput(input)) {
    if (!date(input.startDate) || !date(input.endDate) || input.startDate > input.endDate) {
      throw new Error("请检查请假开始和结束日期。");
    }
    throw new Error("请选择申请原因，事由最多填写 200 字。");
  }
  const result = parseParentRequest(await post("/parent/leave-requests", {
    student_id: input.studentId,
    start_date: input.startDate,
    end_date: input.endDate,
    ...sendTimes(input),
    reason_category: input.reasonCategory,
    ...(input.reasonNote?.trim() ? { reason_note: input.reasonNote.trim() } : {}),
  }));
  if (result.studentId !== input.studentId || result.status !== "SUBMITTED" || !samePeriod(input, result)) {
    throw new Error("请假申请状态未能确认，请刷新列表核对。");
  }
  return result;
}

export async function runParentLeaveAction(
  post: AuthenticatedPost,
  request: ParentLeaveRequest,
  action: ParentLeaveAction,
  resubmit?: ParentResubmitInput,
): Promise<ParentLeaveRequest> {
  if (!request.actions.includes(action)) throw new Error("该申请当前没有此操作，请刷新列表。");
  let path: string;
  let body: Record<string, unknown>;
  if (action === "resubmit") {
    if (resubmit === undefined || !validInput(resubmit)) {
      throw new Error("请检查请假开始和结束日期，并选择申请原因。");
    }
    path = `/parent/leave-requests/${request.id}/resubmit`;
    body = {
      version: request.version,
      start_date: resubmit.startDate,
      end_date: resubmit.endDate,
      ...sendTimes(resubmit),
      reason_category: resubmit.reasonCategory,
      ...(resubmit.reasonNote !== undefined ? { reason_note: resubmit.reasonNote.trim() } : {}),
    };
  } else {
    path = `/parent/leave-requests/${request.id}/${action}`;
    body = { version: request.version };
  }
  const result = parseParentRequest(await post(path, body));
  if (result.id !== request.id || result.studentId !== request.studentId ||
      !samePeriod(action === "resubmit" && resubmit ? resubmit : request, result))
    throw new Error("请假申请返回信息不一致，请刷新核对。");
  return result;
}

export async function loadStaffLeaveRequests(get: AuthenticatedGet): Promise<StaffLeaveRequest[]> {
  return parseList(await get("/staff/leave-requests"), parseStaffRequest, "请假审核列表格式不正确。");
}

export async function loadApprovedStaffLeaves(get: AuthenticatedGet): Promise<StaffLeaveRequest[]> {
  const records = parseList(await get("/staff/leave-requests?history=approved"), value => parseStaffRequest(value, false), "请假记录格式不正确。");
  if (records.some(row => row.status !== "CONFIRMED" || row.actions.length)) throw new Error("请假记录状态不正确。");
  return records;
}

export async function reviewStaffLeaveRequest(
  post: AuthenticatedPost,
  request: StaffLeaveRequest,
  action: StaffLeaveAction,
): Promise<StaffLeaveRequest> {
  if (!request.actions.includes(action)) throw new Error("该申请当前没有此审核操作，请刷新列表。");
  const result = parseStaffRequest(await post(`/staff/leave-requests/${request.id}/review`, {
    version: request.version,
    action,
  }), false);
  if (result.id !== request.id || result.studentId !== request.studentId || !samePeriod(request, result))
    throw new Error("请假审核返回信息不一致，请刷新核对。");
  return result;
}
