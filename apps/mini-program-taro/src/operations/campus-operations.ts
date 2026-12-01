import {
  parseLearningSafetyFilter,
  parseLearningSafetyReport,
} from "../../../../packages/contracts/src/campus-operations.ts";
import {
  governanceExact,
  governancePolicies,
  governanceUuid,
  governanceVersion,
  governanceText,
  parseGovernanceConsent,
  parsePrivacyRecord,
  parseConsentGrant,
  parsePrivacyCreate,
  type GovernanceConsent,
  type PrivacyRecord,
} from "../../../../packages/contracts/src/campus-governance.ts";
import {
  parseCampusStaffCatalog,
  parseStaffOperationRecord,
  parseStaffOperationCreate,
  type StaffOperationRecord,
} from "../../../../packages/contracts/src/campus-staff-operations.ts";
import {
  parsePlatformCatalog,
  parsePlatformCase,
  type PlatformCase,
} from "../../../../packages/contracts/src/platform-operations.ts";
export type Get = (path: string) => Promise<unknown>;
export type Post = (path: string, input: unknown) => Promise<unknown>;
export class OperationsInputError extends Error {}
export function operationsMessage(error: unknown): string {
  if (error instanceof OperationsInputError) return error.message;
  const code =
    typeof error === "object" && error !== null && "statusCode" in error
      ? Number(error.statusCode)
      : 0;
  return code === 401
    ? "登录已过期，请重新登录。"
    : code === 403
      ? "当前账号没有此校区或岗位的操作权限。"
      : code === 404
        ? "记录不存在或不在当前范围。"
        : code === 409
          ? "资料或版本已变化，请刷新后再处理。"
          : "资料暂不可用，请刷新后重试。";
}
export async function loadLearningSafety(get: Get, input: unknown) {
  const filter = parseLearningSafetyFilter(input);
  if (!filter) throw new OperationsInputError("请选择有效日期，包含首尾最多31天。");
  const data = parseLearningSafetyReport(
    await get("/admin/operations/learning-safety?from=" + filter.from + "&to=" + filter.to),
  );
  if (!data || data.filters.from !== filter.from || data.filters.to !== filter.to)
    throw new OperationsInputError("汇总与筛选条件不一致，请刷新。");
  return data;
}
export type GovernanceCatalog = { consents: GovernanceConsent[]; privacy: PrivacyRecord[] };
export async function loadGovernance(get: Get, admin: boolean): Promise<GovernanceCatalog> {
  const prefix = admin ? "/admin/governance/" : "/";
  const [rawConsents, rawPrivacy] = await Promise.all([
    get(prefix + "consents"),
    get(prefix + "privacy-requests"),
  ]);
  if (
    !Array.isArray(rawConsents) ||
    rawConsents.length > 500 ||
    !Array.isArray(rawPrivacy) ||
    rawPrivacy.length > 500
  )
    throw Error();
  const consents = rawConsents.map(parseGovernanceConsent),
    privacy = rawPrivacy.map(parsePrivacyRecord);
  if (
    consents.some((v) => !v) ||
    privacy.some((v) => !v) ||
    new Set(consents.map((v) => v!.id)).size !== consents.length ||
    new Set(privacy.map((v) => v!.id)).size !== privacy.length
  )
    throw Error();
  if (
    !admin &&
    JSON.stringify(await get("/consent-policies")) !== JSON.stringify(governancePolicies())
  )
    throw new OperationsInputError("授权说明已更新，请刷新后核对。");
  return { consents: consents as GovernanceConsent[], privacy: privacy as PrivacyRecord[] };
}
type GovernanceCommand = {
  admin: boolean;
  kind: "consents" | "privacy-requests";
  action: "create" | "review" | "revoke" | "withdraw";
  id?: string;
  input: unknown;
};
export async function sendGovernanceCommand(post: Post, command: GovernanceCommand) {
  const { admin, kind, action, id, input } = command;
  if (
    (action !== "create" && !governanceUuid(id)) ||
    (admin ? action !== "review" : action === "review")
  )
    throw new OperationsInputError("操作无效，请重新选择记录。");
  let valid: unknown = false;
  if (action === "create")
    valid = kind === "consents" ? parseConsentGrant(input) : parsePrivacyCreate(input);
  else if (admin)
    valid =
      kind === "consents"
        ? governanceExact(input, ["version", "reviewVersion", "action", "confirmed"]) &&
          governanceVersion(input.version) &&
          Number.isSafeInteger(input.reviewVersion) &&
          Number(input.reviewVersion) >= 0 &&
          ["REVIEWED", "REQUIRED_HOLD"].includes(String(input.action)) &&
          input.confirmed === true
        : governanceExact(input, ["version", "action", "response", "confirmed"]) &&
          governanceVersion(input.version) &&
          input.confirmed === true &&
          (input.action === "START"
            ? input.response === null
            : input.action === "RESPOND" && governanceText(input.response, 500));
  else
    valid =
      action === (kind === "consents" ? "revoke" : "withdraw") &&
      governanceExact(input, ["version"]) &&
      governanceVersion(input.version);
  if (!valid) throw new OperationsInputError("请完整核对本次操作。");
  const path =
    (admin ? "/admin/governance/" : "/") +
    kind +
    (action === "create" ? "" : "/" + id + "/" + action);
  const raw = await post(path, input),
    result = kind === "consents" ? parseGovernanceConsent(raw) : parsePrivacyRecord(raw);
  const previous =
    typeof input === "object" && input !== null && "version" in input ? Number(input.version) : 0;
  if (
    !result ||
    (id && result.id !== id) ||
    result.version !== previous + (admin && kind === "consents" ? 0 : 1)
  )
    throw Error();
  if (
    admin &&
    kind === "consents" &&
    typeof input === "object" &&
    input !== null &&
    "reviewVersion" in input &&
    (result as GovernanceConsent).reviewVersion !== Number(input.reviewVersion) + 1
  )
    throw Error();
  return result;
}
export async function loadStaffOperations(get: Get) {
  const result = parseCampusStaffCatalog(await get("/admin/staff-operations"));
  if (!result) throw Error();
  return result;
}
export async function createStaffOperation(post: Post, input: unknown) {
  const valid = parseStaffOperationCreate(input);
  if (!valid) throw new OperationsInputError("请核对老师、日期及记录分类。");
  const result = parseStaffOperationRecord(await post("/admin/staff-operations", valid));
  if (!result || result.id !== valid.id || result.version !== 1 || result.kind !== valid.kind)
    throw Error();
  return result;
}
export async function updateStaffOperation(
  post: Post,
  row: StaffOperationRecord,
  status: string,
  nextFollowUpDate: string | null,
) {
  const result = parseStaffOperationRecord(
    await post("/admin/staff-operations/" + row.id + "/state", {
      version: row.version,
      status,
      nextFollowUpDate,
      confirmed: true,
    }),
  );
  if (
    !result ||
    result.id !== row.id ||
    result.version !== row.version + 1 ||
    result.status !== status
  )
    throw Error();
  return result;
}
export async function loadPlatformOperations(get: Get) {
  const result = parsePlatformCatalog(await get("/admin/platform-operations"));
  if (!result) throw Error();
  return result;
}
export async function updatePlatformCase(post: Post, row: PlatformCase) {
  const status = row.status === "OPEN" ? "IN_PROGRESS" : "CLOSED";
  if (row.status === "CLOSED") throw new OperationsInputError("该事项已完成。");
  const result = parsePlatformCase(
    await post("/admin/platform-operations/support-cases/" + row.id + "/state", {
      version: row.version,
      status,
      confirmed: true,
    }),
  );
  if (
    !result ||
    result.id !== row.id ||
    result.version !== row.version + 1 ||
    result.status !== status
  )
    throw Error();
  return result;
}
