import {
  parseOperationAuditFilter,
  parseOperationAuditPage,
} from "../../../../packages/contracts/src/operation-audit.ts";
export async function loadOperationAudit(get: (path: string) => Promise<unknown>, raw: unknown) {
  const f = parseOperationAuditFilter(raw);
  if (!f) throw new Error("请选择有效日期，含首尾最多31天。");
  const path =
    "/admin/operation-audit?from=" +
    f.from +
    "&to=" +
    f.to +
    (f.source ? "&source=" + f.source : "") +
    (f.cursor ? "&cursor=" + encodeURIComponent(f.cursor) : "");
  const result = parseOperationAuditPage(await get(path));
  if (
    !result ||
    result.filters.from !== f.from ||
    result.filters.to !== f.to ||
    result.filters.source !== f.source ||
    (f.cursor !== undefined && result.nextCursor === f.cursor)
  )
    throw new Error("审计响应与筛选条件不一致。");
  return result;
}
