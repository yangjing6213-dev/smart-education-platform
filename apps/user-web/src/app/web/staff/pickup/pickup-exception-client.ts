import {
  parsePickupExceptionProjection,
  type PickupExceptionInput,
  type PickupExceptionDecision,
  type PickupExceptionView,
} from "@student-care/contracts";
export const INCIDENT_CATEGORIES = {
  NO_AUTHORIZATION: "未找到有效授权",
  INFORMATION_MISMATCH: "现场信息不一致",
  INVALID_CREDENTIAL: "凭证无效",
  OVERDUE: "接送超时",
} as const;
export const INCIDENT_STATUSES = {
  OPEN: "待处理",
  FOLLOWING: "跟进中",
  RESOLVED: "已结案",
} as const;
export const INCIDENT_OUTCOMES = {
  CONTACT_GUARDIAN: "已联系家长",
  INFORMATION_RECHECKED: "已重新核对信息",
  ARRANGEMENT_CONFIRMED: "已确认后续安排",
} as const;
const base = (admin: boolean) =>
  admin ? "/api/admin/pickup-exceptions" : "/api-local/staff/pickup-exceptions";
async function invoke(path: string, body?: unknown, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(path, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    credentials: "same-origin",
    redirect: "error",
    signal: signal ?? AbortSignal.timeout(10000),
    ...(body
      ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }
      : {}),
  });
  if (!response.ok)
    throw new Error(
      response.status === 403
        ? "当前账号没有此项权限，请联系机构管理员。"
        : response.status === 401
          ? "登录已失效，请重新登录。"
          : response.status === 409
            ? "记录已更新或已有同类待处理异常，请刷新确认。"
            : "接送异常服务暂时不可用，请稍后重试。",
    );
  const payload: unknown = await response.json();
  if (typeof payload !== "object" || payload === null || !("data" in payload))
    throw new Error("服务返回不完整，请刷新确认。");
  return payload.data;
}
export async function readPickupExceptions(admin = false, signal?: AbortSignal) {
  const projection = parsePickupExceptionProjection(await invoke(base(admin), undefined, signal));
  if (
    !projection ||
    (admin
      ? !projection.canReview || projection.canReport
      : !projection.canReport || projection.canReview)
  )
    throw new Error("服务返回不完整，请刷新确认。");
  return projection;
}
function row(value: unknown): PickupExceptionView {
  const record = parsePickupExceptionProjection({
    records: [value],
    candidates: [],
    canReport: false,
    canReview: false,
  })?.records[0];
  if (!record) throw new Error("服务返回不完整，请刷新确认。");
  return record;
}
export async function reportPickupException(input: PickupExceptionInput) {
  return row(await invoke(base(false), input));
}
export async function decidePickupException(id: string, decision: PickupExceptionDecision) {
  return row(await invoke(base(true) + "/" + encodeURIComponent(id) + "/review", decision));
}
