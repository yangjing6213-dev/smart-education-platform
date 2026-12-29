export type StaffDailyArrivalCode = "ARRIVED_AS_PLANNED" | "LATE" | "ABSENT" | "CUSTOM";
export type StaffDailyHomeworkCode = "COMPLETED" | "IN_PROGRESS" | "NEEDS_SUPPORT" | "CUSTOM";
export type StaffDailyActivityCode = "PARTICIPATED" | "OBSERVED" | "NOT_RECORDED" | "NONE" | "CUSTOM";
export type StaffDailyClassroomCode = "ROUTINE" | "NEEDS_ATTENTION" | "NEEDS_FOLLOW_UP" | "CUSTOM";
export type StaffDailyFollowUpCode = "NONE" | "OBSERVE_TOMORROW" | "OWNER_ATTENTION" | "SEE_NOTE" | "CUSTOM";

export interface StaffDailyValues {
  readonly reportNote?: string;
  readonly arrival: StaffDailyArrivalCode;
  readonly homework: StaffDailyHomeworkCode;
  readonly activity: StaffDailyActivityCode;
  readonly classroom: StaffDailyClassroomCode;
  readonly followUp: StaffDailyFollowUpCode;
}

export type StaffDailySourceKind =
  "TASK" | "ATTENDANCE" | "CARE_RECORD" | "PICKUP" | "PICKUP_EXCEPTION";

export interface StaffDailySourceReference {
  readonly kind: StaffDailySourceKind;
  readonly id: string;
  readonly version: number;
}

export type StaffDailyStatus = "DRAFT" | "SUBMITTED" | "RETURNED" | "CONFIRMED";

export type StaffDailyAuditAction =
  | "CREATED"
  | "EDITED"
  | "SUBMITTED"
  | "RESUBMITTED"
  | "REVIEW_CONFIRMED"
  | "REVIEW_RETURNED"
  | "CONFIRMATION_WITHDRAWN"
  | "SOURCES_INVALIDATED";

export interface StaffDailyAuditEvent {
  readonly action: StaffDailyAuditAction;
  readonly reportVersion: number;
  readonly actorLabel: string | null;
  readonly initiatedByLabel: string;
  readonly occurredAt: string;
}

export interface StaffDailyReport {
  readonly id: string;
  readonly version: number;
  readonly kind: "staffDaily";
  readonly tenantId: string;
  readonly campusId: string;
  readonly classId: string;
  readonly date: string;
  readonly values: StaffDailyValues;
  readonly sourceRefs: readonly StaffDailySourceReference[];
  readonly status: StaffDailyStatus;
  readonly createdBy: string;
  readonly reviewedBy: string | null;
  readonly updatedBy: string;
  readonly updatedAt: string;
}

export type DailyDraftRef = { readonly date: string; readonly id: string; readonly version: number };

export function parseUnavailableDailyDrafts(value: unknown): DailyDraftRef[] {
  if (!Array.isArray(value) || value.length > 200) throw new Error("旧日报提示格式不正确。");
  return value.map((row: unknown) => {
    if (row && typeof row === "object" && !Array.isArray(row) && Object.keys(row).length === 3 &&
        "id" in row && typeof row.id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(row.id) &&
        "date" in row && typeof row.date === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(row.date) &&
        Number.isFinite(Date.parse(row.date)) && new Date(row.date).toISOString().slice(0, 10) === row.date &&
        "version" in row && typeof row.version === "number" && Number.isSafeInteger(row.version) &&
        row.version > 0 && row.version < 2147483647) {
      return { id: row.id, date: row.date, version: row.version };
    }
    throw new Error("旧日报提示格式不正确。");
  });
}

type DailyListing<Row> = {
  readonly records: readonly Row[];
  readonly canCreate: boolean;
  readonly unavailable?: readonly DailyDraftRef[];
};

// Each page is validated independently. A changed account cannot continue from a foreign report.
export async function collectDailyPages<Row extends { id: string; date: string }>(
  load: (before?: string) => Promise<unknown>, parse: (page: unknown) => DailyListing<Row>,
): Promise<DailyListing<Row>> {
  const records: Row[] = [];
  const unavailable: DailyDraftRef[] = [];
  const invalid = () => new Error("工作日报列表已变化，请重新读取。");
  let before: string | undefined;
  let previousDate: string | undefined;
  let canCreate: boolean | undefined;
  do {
    const page = await load(before);
    let cursor: unknown;
    let payload = page;
    if (page && typeof page === "object" && "next" in page) {
      const { next, ...rest } = page;
      if (typeof next !== "string") throw invalid();
      payload = rest;
      cursor = next;
    }
    const part = parse(payload);
    if (canCreate !== undefined && canCreate !== part.canCreate) throw invalid();
    canCreate = part.canCreate;
    const batch = [...part.records, ...(part.unavailable ?? [])];
    const until = previousDate;
    if (batch.length > 200 || (until && batch.some(row => row.date >= until))) throw invalid();
    records.push(...part.records);
    unavailable.push(...(part.unavailable ?? []));
    before = undefined;
    if (cursor !== undefined) {
      if (batch.length !== 200) throw invalid();
      const last = batch.reduce((a, b) => a.date < b.date ? a : b);
      if (cursor !== last.id) throw invalid();
      before = last.id;
      previousDate = last.date;
    }
  } while (before);
  return { records, canCreate, ...(unavailable.length ? { unavailable } : {}) };
}
