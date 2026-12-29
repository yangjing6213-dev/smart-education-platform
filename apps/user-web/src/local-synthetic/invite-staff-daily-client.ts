import { type DailyDraftRef, collectDailyPages, parseUnavailableDailyDrafts, DAILY_CONFLICT_HELP, parseDailyReportFields, sameDailyValues } from "@student-care/contracts";
import type { StaffDailyValues } from "./staff-daily.js";

export type InviteStaffDailyStatus = "DRAFT" | "SUBMITTED" | "RETURNED" | "CONFIRMED";
export type InviteStaffDailyAction = "edit" | "submit" | "resubmit";
export type InviteStaffDailySourceKind =
  | "TASK"
  | "ATTENDANCE"
  | "CARE_RECORD"
  | "PICKUP"
  | "PICKUP_EXCEPTION";

export interface InviteStaffDailyRecord {
  readonly id: string;
  readonly version: number;
  readonly status: InviteStaffDailyStatus;
  readonly date: string;
  readonly values: StaffDailyValues;
  readonly sourceCounts: Readonly<Record<InviteStaffDailySourceKind, number>>;
  readonly learningSummary: {
    readonly completedLearnerBand: "2_PLUS";
    readonly usedGuidance: boolean;
    readonly needsTeacherFollowUp: boolean;
  } | null;
  readonly actions: readonly InviteStaffDailyAction[];
}

export interface InviteStaffDailySnapshot {
  readonly unavailable?: readonly DailyDraftRef[];
  readonly status: "IDLE" | "CONNECTING" | "BUSY" | "READY" | "ERROR";
  readonly records: readonly InviteStaffDailyRecord[];
  readonly canCreate: boolean;
  readonly message: string;
  readonly error: string | null;
}

interface Listing {
  readonly unavailable?: readonly DailyDraftRef[];
  readonly records: readonly InviteStaffDailyRecord[];
  readonly canCreate: boolean;
}

type ClientError = Error & { readonly status?: number };

const sourceKinds: readonly InviteStaffDailySourceKind[] = [
  "TASK",
  "ATTENDANCE",
  "CARE_RECORD",
  "PICKUP",
  "PICKUP_EXCEPTION",
];
const emptySnapshot: InviteStaffDailySnapshot = {
  status: "IDLE",
  records: [],
  canCreate: false,
  message: "登录老师账号后可查看工作日报。",
  error: null,
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function exactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && Object.keys(value).every((key) => keys.includes(key));
}

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function parseValues(value: unknown): StaffDailyValues {
  const fields = parseDailyReportFields(value);
  if (!fields) throw new Error("工作日报内容格式不正确。");
  return fields;
}

function parseCounts(value: unknown): Readonly<Record<InviteStaffDailySourceKind, number>> {
  if (!isObject(value) || !exactKeys(value, sourceKinds)) throw new Error("日报来源统计格式不正确。");
  const counts = {} as Record<InviteStaffDailySourceKind, number>;
  for (const kind of sourceKinds) {
    const count = value[kind];
    if (!Number.isSafeInteger(count) || (count as number) < 0 || (count as number) > 10000)
      throw new Error("日报来源统计格式不正确。");
    counts[kind] = count as number;
  }
  return counts;
}

function parseLearningSummary(value: unknown): InviteStaffDailyRecord["learningSummary"] {
  if (value === null) return null;
  if (
    !isObject(value) ||
    !exactKeys(value, ["completedLearnerBand", "usedGuidance", "needsTeacherFollowUp"]) ||
    value.completedLearnerBand !== "2_PLUS" ||
    typeof value.usedGuidance !== "boolean" ||
    typeof value.needsTeacherFollowUp !== "boolean"
  )
    throw new Error("学习摘要格式不正确。");
  return {
    completedLearnerBand: "2_PLUS",
    usedGuidance: value.usedGuidance,
    needsTeacherFollowUp: value.needsTeacherFollowUp,
  };
}

function parseRecord(value: unknown): InviteStaffDailyRecord {
  const keys = [
    "id",
    "version",
    "status",
    "date",
    "values",
    "sourceCounts",
    "learningSummary",
    "actions",
  ] as const;
  if (
    !isObject(value) ||
    !exactKeys(value, keys) ||
    typeof value.id !== "string" ||
    !uuid.test(value.id) ||
    !Number.isSafeInteger(value.version) ||
    (value.version as number) < 1 ||
    !["DRAFT", "SUBMITTED", "RETURNED", "CONFIRMED"].includes(String(value.status)) ||
    !validDate(value.date) ||
    !Array.isArray(value.actions) ||
    value.actions.some((action) => !["edit", "submit", "resubmit"].includes(String(action)))
  )
    throw new Error("工作日报资料格式不正确。");
  return {
    id: value.id,
    version: value.version as number,
    status: value.status as InviteStaffDailyStatus,
    date: value.date,
    values: parseValues(value.values),
    sourceCounts: parseCounts(value.sourceCounts),
    learningSummary: parseLearningSummary(value.learningSummary),
    actions: value.actions as InviteStaffDailyAction[],
  };
}

function parseListing(value: unknown): Listing {
  if (!isObject(value) || !exactKeys(value, "unavailable" in value ? ["records", "canCreate", "unavailable"] : ["records", "canCreate"]) || !Array.isArray(value.records))
    throw new Error("工作日报列表格式不正确。");
  if (value.records.length > 200 || typeof value.canCreate !== "boolean")
    throw new Error("工作日报列表格式不正确。");
  return { records: value.records.map(parseRecord), canCreate: value.canCreate,
    ...("unavailable" in value ? { unavailable: parseUnavailableDailyDrafts(value.unavailable) } : {}) };
}

function safeOrigin(value: string): string {
  const url = new URL(value);
  if (
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    !(
      url.protocol === "https:" ||
      (url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname) && !!url.port)
    )
  )
    throw new Error("工作日报需要安全的同源网页地址。");
  return url.origin;
}

function inviteError(error: unknown): string {
  const status = (error as ClientError | null)?.status;
  if (status === 401) return "登录已失效，请重新登录。";
  if (status === 403) return "当前账号没有工作日报权限。";
  if (status === 409) return DAILY_CONFLICT_HELP;
  return error instanceof Error ? error.message : "工作日报暂时无法读取，请重试。";
}

export class InviteStaffDailyClient {
  private value: InviteStaffDailySnapshot = emptySnapshot;
  private readonly base: string;
  private readonly fetcher: typeof fetch;
  private busy = false;
  private generation = 0;

  public constructor(options: { readonly baseUrl: string; readonly fetcher?: typeof fetch }) {
    this.base = safeOrigin(options.baseUrl);
    this.fetcher = options.fetcher ?? globalThis.fetch.bind(globalThis);
  }

  public get snapshot(): InviteStaffDailySnapshot {
    return structuredClone(this.value);
  }

  public disconnect(): void {
    this.generation += 1;
    this.busy = false;
    this.value = emptySnapshot;
  }

  public restore(): Promise<void> {
    this.value = {
      ...emptySnapshot,
      status: "CONNECTING",
      message: "正在核对老师身份…",
    };
    return this.refresh();
  }

  public async refresh(): Promise<void> {
    if (this.busy) return;
    const generation = ++this.generation;
    this.busy = true;
    this.value = {
      ...this.value,
      status: "BUSY",
      message: "正在读取工作日报…",
      error: null,
    };
    try {
      const listing = await collectDailyPages(before => this.request("/staff/daily-reports", "GET", undefined, before), parseListing);
      if (generation !== this.generation) return;
      this.value = {
        status: "READY",
        ...listing,
        message: "工作日报已更新。",
        error: null,
      };
    } catch (error) {
      if (generation !== this.generation) return;
      this.value = {
        status: "ERROR",
        records: [],
        canCreate: false,
        message: inviteError(error),
        error: inviteError(error),
      };
    } finally {
      if (generation === this.generation) this.busy = false;
    }
  }

  public async create(date: string, values: StaffDailyValues): Promise<void> {
    if (this.value.status !== "READY" || !this.value.canCreate || !validDate(date)) return;
    await this.mutate("/staff/daily-reports", "POST", { date, values }, (row) => [
      ...this.value.records.filter((current) => current.id !== row.id),
      row,
    ]);
  }

  public async edit(reportId: string, version: number, values: StaffDailyValues, send = false): Promise<void> {
    const current = this.value.records.find((record) => record.id === reportId);
    if (
      !current ||
      !current.actions.includes("edit") || current.version !== version || this.busy ||
      !uuid.test(reportId) ||
      !Number.isSafeInteger(version) ||
      version < 1
    )
      return;
    await this.mutate(`/staff/daily-reports/${reportId}`, "PATCH", { version, values }, (row) => {
      if (row.id !== reportId || row.version !== version + 1 || row.status !== "DRAFT" ||
          row.date !== current.date || !sameDailyValues(values, row.values) ||
          (send && !row.actions.includes("submit"))) throw new Error("草稿回执不匹配，未送审。请重新核对。");
      return this.replace(row);
    });
    if (send && this.value.status === "READY") await this.submit(reportId, version + 1);
  }

  public async submit(reportId: string, version: number): Promise<void> {
    const current = this.value.records.find((record) => record.id === reportId);
    if (
      !current ||
      !current.actions.includes("submit") || current.version !== version ||
      !uuid.test(reportId) ||
      !Number.isSafeInteger(version) ||
      version < 1
    )
      return;
    await this.mutate(`/staff/daily-reports/${reportId}/submit`, "POST", { version }, (row) => {
      if (row.id !== reportId || row.version !== version + 1 || row.status !== "SUBMITTED" ||
          row.date !== current.date || !sameDailyValues(current.values, row.values))
        throw new Error("日报送审回执不匹配，请刷新核对。");
      return this.replace(row);
    });
  }

  public async resubmit(
    reportId: string,
    version: number,
    values: StaffDailyValues,
  ): Promise<void> {
    const current = this.value.records.find((record) => record.id === reportId);
    if (
      !current ||
      !current.actions.includes("resubmit") || current.version !== version ||
      !uuid.test(reportId) ||
      !Number.isSafeInteger(version) ||
      version < 1
    )
      return;
    await this.mutate(
      `/staff/daily-reports/${reportId}/resubmit`,
      "POST",
      { version, values },
      (row) => {
        if (row.id !== reportId || row.version !== version + 1 || row.status !== "SUBMITTED" ||
            row.date !== current.date || !sameDailyValues(values, row.values))
          throw new Error("日报送审回执不匹配，请刷新核对。");
        return this.replace(row);
      },
    );
  }

  private replace(row: InviteStaffDailyRecord): InviteStaffDailyRecord[] {
    return this.value.records.map((current) => (current.id === row.id ? row : current));
  }

  private async mutate(
    path: string,
    method: "POST" | "PATCH",
    body: unknown,
    update: (row: InviteStaffDailyRecord) => InviteStaffDailyRecord[],
  ): Promise<void> {
    if (this.busy || this.value.status !== "READY") return;
    const generation = ++this.generation;
    this.busy = true;
    this.value = { ...this.value, status: "BUSY", message: "正在保存工作日报…", error: null };
    try {
      const row = parseRecord(await this.request(path, method, body));
      if (generation !== this.generation) return;
      this.value = {
        ...this.value,
        status: "READY",
        records: update(row),
        message: row.status === "SUBMITTED" ? "工作日报已提交审核。" : "工作日报已保存。",
        error: null,
      };
    } catch (error) {
      if (generation !== this.generation) return;
      this.value = {
        status: "ERROR",
        records: [],
        canCreate: false,
        message: inviteError(error),
        error: inviteError(error),
      };
    } finally {
      if (generation === this.generation) this.busy = false;
    }
  }

  private async request(path: string, method = "GET", body?: unknown, before?: string): Promise<unknown> {
    const headers = new Headers({ accept: "application/json" });
    if (method === "GET" && path === "/staff/daily-reports") headers.set("x-daily-view", before ? "1." + before : "1");
    if (body !== undefined) headers.set("content-type", "application/json");
    let response: Response;
    try {
      response = await this.fetcher(new URL(`/api-local${path}`, this.base), {
        method,
        credentials: "same-origin",
        cache: "no-store",
        headers,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch {
      throw new Error("工作日报暂时无法连接，请重试。");
    }
    const payload: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      const error = new Error("工作日报请求未完成。") as ClientError;
      Object.assign(error, { status: response.status });
      throw error;
    }
    if (!isObject(payload) || !("data" in payload)) throw new Error("工作日报返回内容不正确。");
    return payload.data;
  }
}
