export const STATISTICS_KIND_LABELS = {
  TASK: "工作任务",
  ATTENDANCE: "考勤",
  PICKUP_EXCEPTION: "接送异常",
  HEALTH_INCIDENT: "健康异常",
} as const;
export const STATISTICS_STATES = {
  TASK: ["ASSIGNED", "CLAIMED", "IN_PROGRESS", "COMPLETED", "CHECKED", "RETURNED", "CANCELLED"],
  ATTENDANCE: ["NOT_ARRIVED", "ARRIVED", "DEPARTED"],
  PICKUP_EXCEPTION: ["OPEN", "FOLLOWING", "RESOLVED"],
  HEALTH_INCIDENT: [
    "DRAFT",
    "SUBMITTED",
    "RETURNED",
    "CONFIRMED",
    "EXCEPTION_PENDING",
    "PUBLISHED",
    "REVOKED",
    "WITHDRAWN",
  ],
} as const;
export type StatisticsKind = keyof typeof STATISTICS_KIND_LABELS;
export type StatisticsFilter = { from: string; to: string; classRef?: string };
export type StatisticsGroup = {
  date: string;
  classRef: string;
  kind: StatisticsKind;
  status: string;
  count: number;
  sources: { id: string; version: number }[];
};
export type CampusStatistics = {
  campusName: string;
  filters: StatisticsFilter;
  classes: string[];
  totals: Record<StatisticsKind, number> & { total: number };
  groups: StatisticsGroup[];
};
const object = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const own = (v: object, k: string) => Object.prototype.hasOwnProperty.call(v, k);
const exact = (v: unknown, keys: readonly string[]): v is Record<string, unknown> =>
  object(v) && Object.keys(v).length === keys.length && keys.every((k) => own(v, k));
const label = (v: unknown, max = 80): v is string =>
  typeof v === "string" &&
  v.trim() === v &&
  v.length > 0 &&
  v.length <= max &&
  Array.from(v).every((c) => c.charCodeAt(0) >= 32 && c.charCodeAt(0) !== 127);
const count = (v: unknown): v is number =>
  Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) <= 10000;
const date = (v: unknown): v is string =>
  typeof v === "string" &&
  /^\d{4}-\d\d-\d\d$/u.test(v) &&
  Number.isFinite(Date.parse(v + "T00:00:00.000Z")) &&
  new Date(v + "T00:00:00.000Z").toISOString().slice(0, 10) === v;
const uuid = (v: unknown): v is string =>
  typeof v === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(v);
export function statisticsToday(now = Date.now()) {
  return new Date(now + 8 * 3600_000).toISOString().slice(0, 10);
}
export function parseStatisticsFilter(v: unknown): StatisticsFilter | null {
  if (
    !object(v) ||
    !exact(v, own(v, "classRef") ? ["from", "to", "classRef"] : ["from", "to"]) ||
    !date(v.from) ||
    !date(v.to) ||
    v.from > v.to ||
    (Date.parse(v.to) - Date.parse(v.from)) / 86400_000 > 30 ||
    (own(v, "classRef") && !label(v.classRef))
  )
    return null;
  return v as StatisticsFilter;
}
export function parseCampusStatistics(v: unknown): CampusStatistics | null {
  if (
    !exact(v, ["campusName", "filters", "classes", "totals", "groups"]) ||
    !label(v.campusName, 120)
  )
    return null;
  const filter = parseStatisticsFilter(v.filters);
  if (
    !filter ||
    !Array.isArray(v.classes) ||
    v.classes.length > 1000 ||
    !v.classes.every((x) => label(x)) ||
    new Set(v.classes).size !== v.classes.length ||
    (filter.classRef && !v.classes.includes(filter.classRef)) ||
    !exact(v.totals, ["TASK", "ATTENDANCE", "PICKUP_EXCEPTION", "HEALTH_INCIDENT", "total"]) ||
    !Object.values(v.totals).every(count) ||
    !Array.isArray(v.groups) ||
    v.groups.length > 10000
  )
    return null;
  const totals = { TASK: 0, ATTENDANCE: 0, PICKUP_EXCEPTION: 0, HEALTH_INCIDENT: 0, total: 0 },
    seen = new Set<string>(),
    groups = new Set<string>();
  for (const row of v.groups) {
    if (
      !exact(row, ["date", "classRef", "kind", "status", "count", "sources"]) ||
      !date(row.date) ||
      row.date < filter.from ||
      row.date > filter.to ||
      !label(row.classRef) ||
      !v.classes.includes(row.classRef) ||
      (filter.classRef && row.classRef !== filter.classRef) ||
      typeof row.kind !== "string" ||
      !own(STATISTICS_KIND_LABELS, row.kind) ||
      typeof row.status !== "string" ||
      !(STATISTICS_STATES[row.kind as StatisticsKind] as readonly string[]).includes(row.status) ||
      !count(row.count) ||
      row.count < 1 ||
      !Array.isArray(row.sources) ||
      row.sources.length !== row.count
    )
      return null;
    const key = JSON.stringify([row.date, row.classRef, row.kind, row.status]);
    if (groups.has(key)) return null;
    groups.add(key);
    for (const source of row.sources) {
      if (
        !exact(source, ["id", "version"]) ||
        !uuid(source.id) ||
        !Number.isSafeInteger(source.version) ||
        (source.version as number) < 1 ||
        seen.has(row.kind + "/" + source.id)
      )
        return null;
      seen.add(row.kind + "/" + source.id);
    }
    totals[row.kind as StatisticsKind] += row.count;
    totals.total += row.count;
  }
  const reported = v.totals;
  if (totals.total > 10000 || Object.entries(totals).some(([k, n]) => reported[k] !== n))
    return null;
  return v as CampusStatistics;
}
