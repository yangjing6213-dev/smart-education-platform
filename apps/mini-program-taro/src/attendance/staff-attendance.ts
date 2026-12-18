import {
  DEFAULT_ATTENDANCE_RADIUS_M,
  isAttendanceRadius,
  type AttendanceSlot,
  type AttendanceSlotRecord,
  type StaffAttendanceView,
  type TeacherPunchInput,
} from "../../../../packages/contracts/src/teacher-attendance.ts";

export const ATTENDANCE_PATH = "/staff/teacher-attendance";

export const slotNames: Record<AttendanceSlot, string> = {
  AM_IN: "上午上班",
  AM_OUT: "上午下班",
  PM_IN: "下午上班",
  PM_OUT: "下午下班",
};

export const statusNames: Record<AttendanceSlotRecord["status"], string> = {
  PENDING: "待打卡",
  NORMAL: "正常",
  LATE: "迟到",
  EARLY: "早退",
  MISSING: "缺卡",
  REVIEW: "待人工核对",
  EXEMPT: "免打",
};

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const positive = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;
const validSlot = (value: unknown) =>
  typeof value === "string" && Object.prototype.hasOwnProperty.call(slotNames, value);
const datePattern = /^\d{4}-\d{2}-\d{2}$/u;
const monthPattern = /^20\d\d-(?:0[1-9]|1[0-2])$/u;

export function canOfferCorrection(row: AttendanceSlotRecord, failedLocation: boolean) {
  return row.can_correct && (row.status !== "PENDING" || failedLocation);
}
export function isLocationFailure(error: unknown) {
  return locationPermissionDenied(error) || (object(error) && (
    (typeof error.errMsg === "string" && error.errMsg.startsWith("getLocation:fail")) ||
    ["LOCATION_STALE", "LOCATION_INVALID", "LOCATION_ACCURACY", "OUTSIDE_RADIUS"].includes(String(error.code))));
}

export function isAbnormal(record: AttendanceSlotRecord) {
  return record.status === "LATE" || record.status === "EARLY" || record.status === "MISSING";
}

export async function readAttendance(
  get: (path: string) => Promise<unknown>,
  month?: string,
): Promise<StaffAttendanceView> {
  if (month !== undefined && !monthPattern.test(month)) throw new Error("月份无效。");
  const data = await get(month ? ATTENDANCE_PATH + "?month=" + month : ATTENDANCE_PATH);
  if (
    !object(data) ||
    typeof data.today !== "string" ||
    !datePattern.test(data.today) ||
    typeof data.month !== "string" ||
    !monthPattern.test(data.month) ||
    (month && data.month !== month) ||
    typeof data.campus_name !== "string" ||
    typeof data.campus_id !== "string" ||
    (data.radius_m !== undefined && !isAttendanceRadius(data.radius_m)) ||
    !(data.current_slot === null || validSlot(data.current_slot)) ||
    !(data.enrolled_from === null || typeof data.enrolled_from === "string") ||
    !object(data.summary) ||
    !Array.isArray(data.days) ||
    !Array.isArray(data.corrections)
  ) {
    throw new Error("考勤数据格式异常。");
  }
  const summary = data.summary;
  const counts = [
    "scheduled_days",
    "due_days",
    "punched_days",
    "onsite_days",
    "complete_days",
    "abnormal_days",
    "late_count",
    "early_count",
    "missing_count",
    "manual_count",
  ];
  if (
    !counts.every((key) => Number.isSafeInteger(summary[key]) && Number(summary[key]) >= 0) ||
    !data.days.every(
      (day) =>
        object(day) &&
        typeof day.date === "string" &&
        datePattern.test(day.date) &&
        Array.isArray(day.slots) &&
        day.slots.every(
          (s: unknown) =>
            object(s) &&
            validSlot(s.slot) &&
            typeof s.status === "string" &&
            Object.prototype.hasOwnProperty.call(statusNames, s.status) &&
            typeof s.can_correct === "boolean" &&
            [s.campus_name, s.campus_id, s.target, s.open, s.close].every(
              (v) => typeof v === "string",
            ) &&
            (s.actual_time === null || typeof s.actual_time === "string") &&
            (s.source === null || ["WEB", "MINI", "MANUAL"].includes(String(s.source))),
        ),
    ) ||
    !data.corrections.every(
      (c) =>
        object(c) &&
        validSlot(c.slot) &&
        ["PENDING", "APPROVED", "RETURNED"].includes(String(c.status)) &&
        [c.id, c.date, c.actual_time, c.reason].every((v) => typeof v === "string") &&
        (c.review_reason === null || typeof c.review_reason === "string"),
    )
  )
    throw new Error("考勤数据格式异常。");
  return { ...data, radius_m: data.radius_m ?? DEFAULT_ATTENDANCE_RADIUS_M } as unknown as StaffAttendanceView;
}

type Locate = (options: {
  type: "wgs84";
  isHighAccuracy: true;
  highAccuracyExpireTime: number;
}) => Promise<{
  latitude: number;
  longitude: number;
  horizontalAccuracy?: number;
  accuracy?: number;
}>;

export async function captureAttendanceLocation(locate: Locate, now: () => number = Date.now) {
  // WeChat supplies no sample timestamp. Bound this foreground request by its start time.
  const started = now();
  const location = await locate({
    type: "wgs84",
    isHighAccuracy: true,
    highAccuracyExpireTime: 5000,
  });
  const { latitude, longitude, horizontalAccuracy } = location;
  const accuracy = positive(horizontalAccuracy) ? horizontalAccuracy : location.accuracy;
  if (now() - started > 60_000)
    throw Object.assign(new Error("定位已过期，请重新定位。"), { code: "LOCATION_STALE" });
  if (
    !Number.isFinite(latitude) ||
    Math.abs(latitude) > 90 ||
    !Number.isFinite(longitude) ||
    Math.abs(longitude) > 180
  )
    throw Object.assign(new Error("未取得有效位置。"), { code: "LOCATION_INVALID" });
  if (!positive(accuracy) || accuracy > 50)
    throw Object.assign(new Error("定位精度不足。"), {
      code: "LOCATION_ACCURACY",
      ...(positive(accuracy) ? { accuracy } : {}),
    });
  return { latitude, longitude, accuracy, located_at: new Date(started).toISOString() };
}

export async function postAttendancePunch(
  date: string,
  slot: AttendanceSlot,
  locate: Locate,
  post: (path: string, input: TeacherPunchInput) => Promise<unknown>,
  isCurrent: () => boolean,
  now: () => number = Date.now,
) {
  const location = await captureAttendanceLocation(locate, now);
  if (!isCurrent()) throw Object.assign(new Error("页面或账号已变化。"), { code: "CONFLICT" });
  await post(ATTENDANCE_PATH + "/punch", { date, slot, ...location, source: "MINI" });
}

export function locationPermissionDenied(error: unknown) {
  return (
    object(error) &&
    typeof error.errMsg === "string" &&
    /auth deny|auth denied|authorize:fail|permission denied|system permission|privacy permission/iu.test(
      error.errMsg,
    )
  );
}

export function describeAttendanceError(error: unknown): string {
  if (locationPermissionDenied(error))
    return "定位权限未开启。请检查微信和系统定位设置，再重新打卡；也可申请补卡。";
  if (!object(error)) return "请求未完成，请刷新记录后重试。";
  if (
    typeof error.errMsg === "string" &&
    /privacy agreement|not declared|privacy api banned|api.*no permission|jsapi.*permission/iu.test(
      error.errMsg,
    )
  )
    return "小程序的位置服务暂不可用。可使用老师网站打卡，并联系机构管理员检查微信位置接口。";
  if (typeof error.errMsg === "string" && error.errMsg.startsWith("getLocation:fail"))
    return "未能获取当前位置，请检查手机定位服务后在开阔处重试。";
  switch (error.code) {
    case "OUTSIDE_RADIUS": {
      const radius = isAttendanceRadius(error.radius_m) ? error.radius_m : DEFAULT_ATTENDANCE_RADIUS_M;
      return (
        (positive(error.distance_m) ? "距校区约 " + Math.round(error.distance_m) + " 米，" : "") +
        `请在校区 ${radius} 米范围内重新打卡。`
      );
    }
    case "LOCATION_ACCURACY":
      return (
        (positive(error.accuracy) ? "定位误差约 " + Math.ceil(error.accuracy) + " 米。" : "") +
        "需要定位精度达到 50 米以内，请到开阔处重试。"
      );
    case "LOCATION_STALE":
      return "定位已过期，请重新打卡获取新位置。";
    case "LOCATION_INVALID":
      return "未取得有效位置，请检查定位服务后重试。";
    case "WINDOW_CLOSED":
      return "该打卡时段已关闭。请刷新今日安排，或在我的记录中申请补卡。";
    case "NOT_SCHEDULED":
      return "当前没有可打的班次，请刷新查看排班。";
    case "ALREADY_PENDING":
      return "该时段已有待审核申请，可在我的记录中查看。";
    case "REVIEW_REQUIRED":
      return "该时段的校区归属待核对，请在我的记录中提交补卡申请。";
    case "TOO_OLD":
      return "已超过 7 天的补卡期限，请联系对应校区的管理员。";
    case "FORBIDDEN_SCOPE":
      return "账号的考勤权限或所属校区已变化，请重新读取。";
    case "INVALID_INPUT":
      return "提交内容无效，请核对日期、时段和填写的信息。";
    case "CONFLICT":
      return "记录或登录状态已变化，请刷新后再试。";
  }
  if (error.statusCode === 401 || error.statusCode === 403)
    return "请使用有考勤权限的老师账号重新登录。";
  return "请求未完成，请刷新记录确认结果后重试。";
}
