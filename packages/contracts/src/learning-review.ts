export type LearningReviewStudent = {
  studentId: string;
  studentLabel: string;
  classRef: string;
  usedMinutes: number;
  sessionCount: number;
  completedSessions: number;
  attentionCount: number;
  activeSessions: number;
  knowledgePoints: { label: string; sessionCount: number; completedSessions: number }[];
  contactRequestedAt: string | null;
  contactQueue?: { pending: number; guardianOrder: number };
  publishedAt: string | null;
  canPublish: boolean;
  sourceFingerprint: string;
};
export type LearningReview = { date: string; assigned: boolean; students: LearningReviewStudent[] };
export type LearningReviewInput = {
  studentId: string;
  date: string;
  sourceFingerprint: string;
  confirmed: true;
  action?: "resolve-contact";
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const fingerprint = /^[0-9a-f]{64}$/u;
const object = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const exact = (v: Record<string, unknown>, keys: string[]) =>
  Object.keys(v).length === keys.length &&
  keys.every((k) => Object.prototype.hasOwnProperty.call(v, k));
const count = (v: unknown): v is number =>
  Number.isSafeInteger(v) && Number(v) >= 0 && Number(v) <= 1000000;
const stamp = (v: unknown): v is string | null =>
  v === null ||
  (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/u.test(v) && Number.isFinite(Date.parse(v)));
export function learningReviewDate(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/u.test(v)) return false;
  const d = new Date(v + "T00:00:00.000Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v;
}
export function parseLearningReviewInput(v: unknown): LearningReviewInput | null {
  if (
    !object(v) ||
    !exact(v, [
      "studentId",
      "date",
      "sourceFingerprint",
      "confirmed",
      ...(v.action === "resolve-contact" ? ["action"] : []),
    ]) ||
    typeof v.studentId !== "string" ||
    !uuid.test(v.studentId) ||
    !learningReviewDate(v.date) ||
    typeof v.sourceFingerprint !== "string" ||
    !fingerprint.test(v.sourceFingerprint) ||
    v.confirmed !== true
  )
    return null;
  return v as LearningReviewInput;
}
export function parseLearningReview(v: unknown): LearningReview | null {
  if (
    !object(v) ||
    !exact(v, ["date", "assigned", "students"]) ||
    !learningReviewDate(v.date) ||
    typeof v.assigned !== "boolean" ||
    !Array.isArray(v.students) ||
    v.students.length > 10000 ||
    (!v.assigned && v.students.length > 0)
  )
    return null;
  const seen = new Set<string>();
  for (const s of v.students) {
    if (
      !object(s) ||
      !exact(s, [
        "studentId",
        "studentLabel",
        "classRef",
        "usedMinutes",
        "sessionCount",
        "completedSessions",
        "attentionCount",
        "activeSessions",
        "knowledgePoints",
        "contactRequestedAt",
        ...("contactQueue" in s ? ["contactQueue"] : []),
        "publishedAt",
        "canPublish",
        "sourceFingerprint",
      ]) ||
      typeof s.studentId !== "string" ||
      !uuid.test(s.studentId) ||
      seen.has(s.studentId) ||
      typeof s.studentLabel !== "string" ||
      !s.studentLabel ||
      s.studentLabel.length > 120 ||
      typeof s.classRef !== "string" ||
      !s.classRef ||
      s.classRef.length > 80 ||
      !count(s.usedMinutes) ||
      !count(s.sessionCount) ||
      !count(s.completedSessions) ||
      s.completedSessions > s.sessionCount ||
      !count(s.attentionCount) ||
      s.attentionCount > s.sessionCount ||
      !count(s.activeSessions) ||
      !Array.isArray(s.knowledgePoints) ||
      s.knowledgePoints.length > 12 ||
      !stamp(s.contactRequestedAt) ||
      ("contactQueue" in s &&
        (!s.contactRequestedAt ||
          !object(s.contactQueue) ||
          !exact(s.contactQueue, ["pending", "guardianOrder"]) ||
          !count(s.contactQueue.pending) ||
          !s.contactQueue.pending ||
          !count(s.contactQueue.guardianOrder) ||
          !s.contactQueue.guardianOrder)) ||
      !stamp(s.publishedAt) ||
      typeof s.canPublish !== "boolean" ||
      typeof s.sourceFingerprint !== "string" ||
      !fingerprint.test(s.sourceFingerprint)
    )
      return null;
    for (const point of s.knowledgePoints)
      if (
        !object(point) ||
        !exact(point, ["label", "sessionCount", "completedSessions"]) ||
        !["两位数加法", "两位数加法与进位"].includes(String(point.label)) ||
        !count(point.sessionCount) ||
        point.sessionCount > s.sessionCount ||
        !count(point.completedSessions) ||
        point.completedSessions > point.sessionCount
      )
        return null;
    if (s.canPublish && (s.publishedAt !== null || s.activeSessions > 0 || s.sessionCount === 0))
      return null;
    seen.add(s.studentId);
  }
  return v as LearningReview;
}
