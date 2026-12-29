export const FEE_COLLECTION_LIMIT = 200;
export const FEE_QR_IMAGE_BYTES = 64 * 1024;
export const FEE_ISSUE_BODY_BYTES = 100 * 1024;
export const FEE_COLLECTION_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

type FeeCode = { mime: "image/png" | "image/jpeg"; base64: string };
export type ParentFeeCollection = { id: string; version: number; has_qr: boolean; confirmed: boolean };
type FeeClass = { ref: string; label: string; count: number };
type FeeConfirmation = { id: string; confirmed_at: string };

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const uuid = (value: unknown): value is string => typeof value === "string" && FEE_COLLECTION_UUID.test(value);
const positive = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value > 0;

export function parseFeeCode(value: unknown): FeeCode | null {
  if (!record(value) || Object.keys(value).length !== 2 || (value.mime !== "image/png" && value.mime !== "image/jpeg") ||
    typeof value.base64 !== "string" || value.base64.length < 24 || value.base64.length > 4 * Math.ceil(FEE_QR_IMAGE_BYTES / 3) ||
    value.base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/u.test(value.base64)) return null;
  return { mime: value.mime, base64: value.base64 };
}

export function parseParentFeeCollections(value: unknown): ParentFeeCollection[] | null {
  if (!Array.isArray(value) || value.length > FEE_COLLECTION_LIMIT) return null;
  const rows: ParentFeeCollection[] = [];
  for (const row of value) {
    if (!record(row) || !uuid(row.id) || !positive(row.version) ||
      typeof row.has_qr !== "boolean" || typeof row.confirmed !== "boolean") return null;
    rows.push({ id: row.id, version: row.version, has_qr: row.has_qr, confirmed: row.confirmed });
  }
  return rows;
}

export function parseAdminFeeCollections(value: unknown): { classes: FeeClass[]; confirmations: FeeConfirmation[] } | null {
  if (!record(value) || !Array.isArray(value.classes) || value.classes.length > FEE_COLLECTION_LIMIT ||
    !Array.isArray(value.confirmations) || value.confirmations.length > FEE_COLLECTION_LIMIT) return null;
  const classes: FeeClass[] = [], confirmations: FeeConfirmation[] = [];
  for (const row of value.classes) {
    if (!record(row) || typeof row.ref !== "string" || row.ref.length < 1 || row.ref.length > 80 ||
      typeof row.label !== "string" || row.label.length < 1 || row.label.length > 80 || !positive(row.count)) return null;
    classes.push({ ref: row.ref, label: row.label, count: row.count });
  }
  for (const row of value.confirmations) {
    if (!record(row) || !uuid(row.id) || typeof row.confirmed_at !== "string" || !Number.isFinite(Date.parse(row.confirmed_at))) return null;
    confirmations.push({ id: row.id, confirmed_at: row.confirmed_at });
  }
  return { classes, confirmations };
}

export type FeeView = { documents: number; rows: number; name: string; classroom: string };
export type FeeTotals = { chargeMinor: number; paymentMinor: number; refundMinor: number; balanceDueMinor: number; currency: "CNY" };
export type FeeRegistration = { expected_version: number; action: "SETTLE" | "RECHECK" | "CORRECT"; reason?: string };
const counted = (v: unknown): v is number => v === 0 || positive(v);
const exactFeeFields = (v: Record<string, unknown>, fields: string) =>
  Object.keys(v).sort().join(",") === fields;

export function parseFeeView(page: unknown, name: unknown, classroom: unknown): FeeView | null {
  if (typeof page !== "string" || !/^[1-9]\d{0,5}\.[1-9]\d{0,5}$/u.test(page)) return null;
  const [documents, rows] = page.split(".").map(Number);
  if ((name !== undefined && typeof name !== "string") ||
    (classroom !== undefined && typeof classroom !== "string")) return null;
  try {
    const text = decodeURIComponent(name ?? ""), ref = decodeURIComponent(classroom ?? "");
    if ([text, ref].some(part => part.length > 80 || /[\u0000-\u001f\u007f]/u.test(part))) return null;
    return { documents: documents!, rows: rows!, name: text.trim(), classroom: ref };
  } catch { return null; }
}

export function parseFeeRegistration(value: unknown): FeeRegistration | null {
  if (!record(value) || !positive(value.expected_version) || value.expected_version >= 2147483647) return null;
  const { action, expected_version, reason } = value;
  if (action === "SETTLE" && exactFeeFields(value, "action,expected_version")) return { action, expected_version };
  if ((action === "CORRECT" || action === "RECHECK") && exactFeeFields(value, "action,expected_version,reason") &&
    typeof reason === "string" && reason.trim() && reason.length <= 120 && !/[\u0000-\u001f\u007f]/u.test(reason))
    return { action, expected_version, reason: reason.trim() };
  return null;
}

export function parseFeeTotals(value: unknown): FeeTotals | null {
  if (!record(value) || !exactFeeFields(value, "balanceDueMinor,chargeMinor,currency,paymentMinor,refundMinor")) return null;
  const { chargeMinor, paymentMinor, refundMinor, balanceDueMinor, currency } = value;
  if (currency !== "CNY" || !counted(chargeMinor) || !counted(paymentMinor) || !counted(refundMinor) ||
    !counted(balanceDueMinor) || !Number.isSafeInteger(chargeMinor + refundMinor) ||
    Math.max(0, chargeMinor + refundMinor - paymentMinor) !== balanceDueMinor) return null;
  return { chargeMinor, paymentMinor, refundMinor, balanceDueMinor, currency };
}

export function feePageCount(total: number): number {
  return Math.max(1, Math.ceil(total / FEE_COLLECTION_LIMIT));
}

function validPage(page: unknown, total: unknown, count: number) {
  return positive(page) && counted(total) && page <= feePageCount(total) &&
    count === Math.min(FEE_COLLECTION_LIMIT, total - (page - 1) * FEE_COLLECTION_LIMIT);
}

export function parseParentFeePage(value: unknown, docs: unknown, ledger: unknown) {
  if (!record(value) || !Array.isArray(docs) || !record(ledger) || !Array.isArray(ledger.entries) ||
    !exactFeeFields(value, "asOf,collections,documentsPage,documentsTotal,future,ledgerPage,ledgerTotal,overdue,payable,pending,refreshAfterMs,subtotal")) return null;
  const { asOf, refreshAfterMs, documentsPage, documentsTotal, ledgerPage, ledgerTotal, payable, pending, future, overdue } = value;
  const subtotal = parseFeeTotals(value.subtotal), total = parseFeeTotals(ledger.reconciliation);
  const collections = parseParentFeeCollections(value.collections);
  if (!subtotal || !total || !collections || !positive(refreshAfterMs) || refreshAfterMs > 86_400_000 ||
    typeof asOf !== "string" || !/^\d{4}-\d{2}-\d{2}$/u.test(asOf) ||
    !Number.isFinite(Date.parse(asOf)) || new Date(asOf).toISOString().slice(0,10) !== asOf ||
    !positive(documentsPage) || !counted(documentsTotal) || !positive(ledgerPage) || !counted(ledgerTotal) ||
    !validPage(documentsPage, documentsTotal, docs.length) || !validPage(ledgerPage, ledgerTotal, ledger.entries.length) ||
    !counted(payable) || !counted(pending) || !counted(future) || !counted(overdue) ||
    !Number.isSafeInteger(payable + pending + future + overdue) || payable + pending + future + overdue !== total.balanceDueMinor ||
    collections.some(item => !docs.some(doc => record(doc) && doc.id === item.id && doc.version === item.version &&
      doc.status === "AVAILABLE" && doc.available === true && typeof doc.validFrom === "string" && typeof doc.validTo === "string" &&
      asOf >= doc.validFrom && asOf <= doc.validTo))) return null;
  for (const key of ["chargeMinor", "paymentMinor", "refundMinor"] as const) {
    if (subtotal[key] > total[key] || (ledgerTotal === ledger.entries.length && subtotal[key] !== total[key])) return null;
  }
  return { asOf, refreshAfterMs, documentsPage, documentsTotal, ledgerPage, ledgerTotal, payable, pending, future, overdue, total, subtotal, collections };
}
export type ParentFeePage = NonNullable<ReturnType<typeof parseParentFeePage>>;

export type FeeHistoryItem = { version: number; at: string; actor: string; action: "SETTLED" | "CORRECTED"; reason: string | null };
export type FeeReport = { id: string; confirmedAt: string | null; priorConfirmedAt?: string; history: FeeHistoryItem[] };
export type AdminFeePage = {
  documentsPage: number; documentsTotal: number; studentsPage: number; studentsTotal: number;
  campus: string; reports: FeeReport[]; classes: { id: string; ref: string }[];
};
export function parseAdminFeePage(value: unknown, students: unknown[], documents: unknown[]): AdminFeePage | null {
  if (!record(value) || !exactFeeFields(value, "campus,classes,documentsPage,documentsTotal,reports,studentsPage,studentsTotal")) return null;
  const { campus, classes, reports, documentsPage, documentsTotal, studentsPage, studentsTotal } = value;
  if (!uuid(campus) || !positive(documentsPage) || !counted(documentsTotal) || !positive(studentsPage) || !counted(studentsTotal) ||
    !validPage(documentsPage, documentsTotal, documents.length) || !validPage(studentsPage, studentsTotal, students.length) ||
    !Array.isArray(classes) || classes.length !== students.length || !Array.isArray(reports) || reports.length !== documents.length) return null;
  const result: AdminFeePage = { campus, studentsPage, studentsTotal, documentsPage, documentsTotal, classes: [], reports: [] };
  const timestamp = (x: unknown): x is string => typeof x === "string" && x.length <= 40 && Number.isFinite(Date.parse(x));
  for (const [i, item] of classes.entries()) {
    const student = students[i];
    if (!record(item) || !uuid(item.id) || !record(student) || student.id !== item.id ||
      typeof item.ref !== "string" || !item.ref || item.ref.length > 80) return null;
    result.classes.push({ id: item.id, ref: item.ref });
  }
  for (const [i, item] of reports.entries()) {
    const document = documents[i];
    if (!record(item) || !uuid(item.id) || !record(document) || document.id !== item.id ||
      !(item.confirmedAt === null || timestamp(item.confirmedAt)) || !Array.isArray(item.history)) return null;
    const history: FeeHistoryItem[] = [];
    for (const event of item.history) {
      if (!record(event) || !timestamp(event.at) || !positive(event.version) || !positive(document.version) ||
        event.version > document.version || typeof event.actor !== "string" || !event.actor || event.actor.length > 100 ||
        !(event.action === "SETTLED" && event.reason === null || (event.action === "CORRECTED" || event.action === "SETTLED") &&
          typeof event.reason === "string" && !!event.reason.trim() && event.reason.length <= 120)) return null;
      history.push({ at: event.at, version: event.version, actor: event.actor, action: event.action, reason: event.reason });
    }
    const last = history[history.length - 1];
    const prior = item.priorConfirmedAt;
    if (prior !== undefined && (!timestamp(prior) || item.confirmedAt !== null || document.status !== "AVAILABLE" ||
      last?.action !== "CORRECTED" || last.version !== document.version)) return null;
    result.reports.push({ id: item.id, confirmedAt: item.confirmedAt, history, ...(prior ? { priorConfirmedAt: prior } : {}) });
  }
  return result;
}
