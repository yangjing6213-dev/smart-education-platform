export type MonthlyFeedbackSupplementCode = "KEEP_WATCHING" | "PROGRESSING" | "FOLLOW_UP" | "EXCELLENT" | "CUSTOM";

export type MonthlyFeedbackItem =
  | "LEARNING_PARTICIPATION"
  | "DAILY_HABITS"
  | "ACTIVITY_PARTICIPATION"
  | "FAMILY_SCHOOL_COLLABORATION";

export interface MonthlyFeedbackSupplements {
  readonly reportNote?: string;
  readonly learningParticipation: MonthlyFeedbackSupplementCode;
  readonly dailyHabits: MonthlyFeedbackSupplementCode;
  readonly activityParticipation: MonthlyFeedbackSupplementCode;
  readonly familySchoolCollaboration: MonthlyFeedbackSupplementCode;
}

export type MonthlyFeedbackSourceKind = "GROWTH_RECORD" | "ATTENDANCE_OVERVIEW" | "STAFF_DAILY";

export interface MonthlyFeedbackSource {
  readonly kind: MonthlyFeedbackSourceKind;
  readonly id: string;
  readonly version: number;
  readonly date: string;
}

export interface MonthlyFeedbackSourceSummary {
  readonly kind: MonthlyFeedbackSourceKind;
  readonly label: string;
  readonly count: number;
  readonly dates: readonly string[];
}

export type MonthlyFeedbackStatus =
  "DRAFT" | "SUBMITTED" | "RETURNED" | "CONFIRMED" | "PUBLISHED" | "REVIEW_REQUIRED";

export interface MonthlyFeedback extends ScopedRow {
  readonly kind: "monthlyFeedback";
  readonly month: string;
  readonly sourceVersion: number;
  readonly sources: readonly MonthlyFeedbackSource[];
  readonly supplements: MonthlyFeedbackSupplements;
  readonly status: MonthlyFeedbackStatus;
  readonly createdBy: string;
  readonly reviewedBy: string | null;
  readonly published: boolean;
  readonly parentAcknowledgedBy: readonly string[];
  readonly updatedBy: string;
  readonly updatedAt: string;
}

export interface ScopedRow {
  readonly id: string;
  readonly version: number;
  readonly tenantId: string;
  readonly campusId: string;
  readonly classId: string;
}

export interface MonthlyFeedbackParentSummary {
  readonly id: string;
  readonly version: number;
  readonly month: string;
  readonly status: "PUBLISHED" | "REVIEW_REQUIRED";
  readonly items: ReadonlyArray<{
    readonly label: string;
    readonly value: MonthlyFeedbackSupplementCode;
  }>;
  readonly acknowledged: boolean;
  readonly synthetic: true;
}

export function schoolMonth(now = Date.now()): string {
  return new Date(now + 8 * 60 * 60 * 1000).toISOString().slice(0, 7);
}

export interface MonthlyWriter {
  scope: string;
  classes: readonly string[];
  labels?: readonly string[];
}

const className = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= 80;
const scopeId = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{64}$/u.test(v);

export function monthlyWriter(value: unknown): MonthlyWriter | null {
  if (!value || typeof value !== "object" || !("scope" in value) || !scopeId(value.scope) ||
      !("classes" in value) || !Array.isArray(value.classes) || !value.classes.length ||
      !value.classes.every(className) || new Set(value.classes).size !== value.classes.length) return null;
  if ("labels" in value) {
    if (!Array.isArray(value.labels) || value.labels.length !== value.classes.length ||
      !value.labels.every(className)) return null;
    return { scope: value.scope, classes: [...value.classes], labels: [...value.labels] };
  }
  return { scope: value.scope, classes: [...value.classes] };
}

export function validMonthlyTarget(v: Record<string, unknown>): v is Record<string, unknown> & { classRef: string; scope: string } {
  return className(v.classRef) && scopeId(v.scope);
}
