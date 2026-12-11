export type PointKind = "AWARD" | "DEDUCT" | "REDEEM";
export const POINT_LABELS: Readonly<Record<PointKind, string>> = { AWARD: "奖分", DEDUCT: "扣分", REDEEM: "奖品兑换" };

type Scope = { campus_id: string; id: string };
export type CampusPointCommand = Scope & (
  | { action: "SAVE_OPTION"; version: number; kind: PointKind; label: string; points: number; active: boolean }
  | { action: "APPLY"; option_id: string; option_version: number; student_id: string; points?: number }
  | { action: "EDIT_RECORD"; record_id: string; revision: number; points: number }
  | { action: "DELETE_RECORD"; record_id: string; revision: number }
  | { action: "DELETE_OPTION"; option_id: string; option_version: number }
);
export interface PointOption {
  id: string; kind: PointKind; label: string; points: number; active: boolean; version: number;
}
export interface CampusPointState {
  campus_id: string;
  options: PointOption[];
  ranking: { student_id: string; class_ref: string; score: number; balance: number }[];
  history: { id: string; student_id: string; kind: PointKind; label: string; delta: number; at: string; revision: number }[];
}
const id = (v: unknown): v is string =>
  typeof v === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/iu.test(v);
const object = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const points = (v: unknown): v is number => Number.isSafeInteger(v) && Number(v) >= 1 && Number(v) <= 1000;
const version = (v: unknown, allowZero = false): v is number => Number.isSafeInteger(v) &&
  Number(v) >= (allowZero ? 0 : 1) && Number(v) < 2147483647;
const label = (v: unknown): v is string => typeof v === "string" &&
  v.length >= 1 && v.length <= 80 && v === v.trim() && !/[<>\u0000-\u001f\u007f]/u.test(v);
const kind = (v: unknown): v is PointKind => v === "AWARD" || v === "DEDUCT" || v === "REDEEM";

export function parseCampusPointCommand(v: unknown): CampusPointCommand | undefined {
  if (!object(v) || !id(v.campus_id) || !id(v.id)) return;
  const scope = { campus_id: v.campus_id.toLowerCase(), id: v.id.toLowerCase() };
  if (v.action === "SAVE_OPTION" && Object.keys(v).length === 8 && version(v.version, true) &&
    kind(v.kind) && label(v.label) && points(v.points) && typeof v.active === "boolean") {
    return { ...scope, action: v.action, version: v.version, kind: v.kind, label: v.label, points: v.points, active: v.active };
  }
  if (v.action === "DELETE_OPTION" && Object.keys(v).length === 5 && id(v.option_id) && version(v.option_version)) {
    return { ...scope, action: v.action, option_id: v.option_id.toLowerCase(), option_version: v.option_version };
  }
  if (v.action === "APPLY" && id(v.option_id) && version(v.option_version) && id(v.student_id) &&
    ((Object.keys(v).length === 6 && !Object.hasOwn(v, "points")) || (Object.keys(v).length === 7 && points(v.points)))) {
    return { ...scope, action: v.action, option_id: v.option_id.toLowerCase(), option_version: v.option_version,
      student_id: v.student_id.toLowerCase(), ...(points(v.points) ? { points: v.points } : {}) };
  }
  if (id(v.record_id) && version(v.revision, true)) {
    const record = { ...scope, record_id: v.record_id.toLowerCase(), revision: v.revision };
    if (v.action === "EDIT_RECORD" && Object.keys(v).length === 6 && points(v.points))
      return { ...record, action: v.action, points: v.points };
    if (v.action === "DELETE_RECORD" && Object.keys(v).length === 5)
      return { ...record, action: v.action };
  }
}

export function parseCampusPointState(v: unknown): CampusPointState | undefined {
  if (!object(v) || !id(v.campus_id) || !Array.isArray(v.options) || !Array.isArray(v.ranking) || !Array.isArray(v.history)) return;
  const options: PointOption[] = [];
  const ranking: CampusPointState["ranking"] = [];
  const history: CampusPointState["history"] = [];
  for (const row of v.options) {
    if (!object(row) || !id(row.id) || !kind(row.kind) || !label(row.label) || !points(row.points) ||
      typeof row.active !== "boolean" || !version(row.version)) return;
    options.push({ id: row.id, kind: row.kind, label: row.label, points: row.points, active: row.active, version: row.version });
  }
  for (const row of v.ranking) {
    if (!object(row) || !id(row.student_id) || typeof row.class_ref !== "string" || row.class_ref.length > 80 ||
      !Number.isSafeInteger(row.score) || !Number.isSafeInteger(row.balance) || Number(row.balance) < 0) return;
    ranking.push({ student_id: row.student_id, class_ref: row.class_ref, score: Number(row.score), balance: Number(row.balance) });
  }
  for (const row of v.history) {
    if (!object(row) || !id(row.id) || !id(row.student_id) || !kind(row.kind) || !label(row.label) ||
      typeof row.delta !== "number" || !points(Math.abs(row.delta)) || typeof row.at !== "string" ||
      !Number.isFinite(Date.parse(row.at)) || (row.revision !== undefined && !version(row.revision, true))) return;
    history.push({ id: row.id, student_id: row.student_id, kind: row.kind, label: row.label,
      delta: row.delta, at: row.at, revision: row.revision ?? 0 });
  }
  return { campus_id: v.campus_id, options, ranking, history };
}

export function pointBarPercentage(score: number): number {
  if (score <= 0) return 0;
  // 100 points mark the midpoint. The scale stays fixed as rank and filters change.
  return (score / (score + 100)) * 100;
}
