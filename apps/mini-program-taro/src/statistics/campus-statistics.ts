import {
  parseStatisticsFilter,
  parseCampusStatistics,
} from "../../../../packages/contracts/src/campus-statistics.ts";
export async function loadCampusStatistics(get: (path: string) => Promise<unknown>, body: unknown) {
  const filter = parseStatisticsFilter(body);
  if (!filter) throw new Error("请选择有效日期，包含首尾最多31天。");
  const path =
    "/admin/campus-statistics?from=" +
    encodeURIComponent(filter.from) +
    "&to=" +
    encodeURIComponent(filter.to) +
    (filter.classRef ? "&classRef=" + encodeURIComponent(filter.classRef) : "");
  const result = parseCampusStatistics(await get(path));
  if (
    !result ||
    result.filters.from !== filter.from ||
    result.filters.to !== filter.to ||
    result.filters.classRef !== filter.classRef
  )
    throw new Error("统计响应与筛选条件不一致。");
  return result;
}
