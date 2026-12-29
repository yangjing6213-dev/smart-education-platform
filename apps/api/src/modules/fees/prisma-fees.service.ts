import { createHash, randomUUID } from "node:crypto";
import { FEE_COLLECTION_LIMIT, FEE_QR_IMAGE_BYTES, parseFeeCode, parseFeeRegistration, type FeeView } from "@student-care/contracts";
import { parentDocuments, parentSummary, adminReports, priorFeedback, effectiveEntries, pageNumber, pageWindow, checkedTotals } from "./fee-view.js";
import { inspectCampusMedia, type PrivateCampusMedia } from "../campus-content/private-media.js";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import type { FeesContext, FeesOperations } from "../../nest/api-tokens.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const PERIOD = /^\d{4}-(?:0[1-9]|1[0-2])$/u;
const DATE = /^\d{4}-\d{2}-\d{2}$/u;
const MAX_MINOR = Number.MAX_SAFE_INTEGER;
const DOCUMENT_TYPES = new Set(["FEE_ITEM", "BILL", "AGREEMENT"]);
const STATUS_REASONS: Readonly<Record<string, string>> = {
  VOIDED: "该资料已作废。",
  EXPIRED: "该资料已过期。",
  REVOKED: "该资料已撤回。",
};

type RawDocument = {
  id: string;
  version: number;
  documentType: string;
  title: string;
  studentId: string;
  studentLabel: string;
  status: string;
  amountMinor: bigint | number | string | null;
  currency: string;
  period: string;
  validFrom: Date | string;
  validTo: Date | string;
  summary: string;
};

type RawLedger = {
  id: string;
  entryType: string;
  amountMinor: bigint | number | string;
  period: string;
  occurredOn: Date | string;
  documentId: string;
  documentVersion: number;
  studentId: string;
  studentLabel: string;
};

class FeeFailure extends Error {
  public constructor(
    public readonly code:
      | "VALIDATION_FAILED"
      | "FORBIDDEN_SCOPE"
      | "NOT_FOUND_SCOPED"
      | "CONFLICT_STATE",
    public readonly statusCode: 400 | 403 | 404 | 409,
  ) {
    super(code);
  }
}

const invalid = () => new FeeFailure("VALIDATION_FAILED", 400);
const forbidden = () => new FeeFailure("FORBIDDEN_SCOPE", 403);
const notFound = () => new FeeFailure("NOT_FOUND_SCOPED", 404);
const conflict = () => new FeeFailure("CONFLICT_STATE", 409);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function exactKeys(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return (
    isRecord(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  );
}

function validDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    DATE.test(value) &&
    Number.isFinite(Date.parse(`${value}T00:00:00.000Z`)) &&
    new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value
  );
}

function dateOnly(value: Date | string): string {
  return value instanceof Date ? value.toISOString().slice(0, 10) : value;
}

function safeMinor(value: bigint | number | string | null): number | null {
  if (value === null) return null;
  const amount = Number(value);
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error("Unsafe fee amount in storage.");
  return amount;
}


function assertContext(context: FeesContext, capability: "binding:read" | "fees:manage") {
  if (
    !UUID.test(context.actorId) ||
    !UUID.test(context.tenantId) ||
    !UUID.test(context.campusId) ||
    !context.capabilities.includes(capability)
  )
    throw forbidden();
}

function parseCreate(value: unknown) {
  const keys = [
    "student_id",
    "document_type",
    "title",
    "period",
    "amount_minor",
    "valid_from",
    "valid_to",
    "summary",
  ];
  if (
    !exactKeys(value, keys) ||
    typeof value.student_id !== "string" ||
    !UUID.test(value.student_id) ||
    typeof value.document_type !== "string" ||
    !DOCUMENT_TYPES.has(value.document_type) ||
    typeof value.title !== "string" ||
    value.title.trim().length === 0 ||
    value.title.length > 120 ||
    typeof value.period !== "string" ||
    !PERIOD.test(value.period) ||
    (value.document_type === "AGREEMENT"
      ? value.amount_minor !== null
      : !Number.isSafeInteger(value.amount_minor) ||
        Number(value.amount_minor) < 0 ||
        Number(value.amount_minor) > MAX_MINOR) ||
    !validDate(value.valid_from) ||
    !validDate(value.valid_to) ||
    value.valid_to < value.valid_from ||
    typeof value.summary !== "string" ||
    value.summary.trim().length === 0 ||
    value.summary.length > 500
  )
    throw invalid();

  return {
    studentId: value.student_id.toLowerCase(),
    documentType: value.document_type,
    title: value.title.trim(),
    period: value.period,
    amountMinor: value.amount_minor as number | null,
    validFrom: value.valid_from,
    validTo: value.valid_to,
    summary: value.summary.trim(),
  };
}

function parseExpectedVersion(value: unknown): number {
  if (
    !exactKeys(value, ["expected_version"]) ||
    !Number.isSafeInteger(value.expected_version) ||
    Number(value.expected_version) < 1 ||
    Number(value.expected_version) >= 2_147_483_647
  )
    throw invalid();
  return Number(value.expected_version);
}

function collectibleFees(context: FeesContext, today: string) {
  return Prisma.sql`
    FROM fee_documents d
    JOIN students s ON (s.tenant_id,s.campus_id,s.id)=(d.tenant_id,d.campus_id,d.student_id)
    JOIN guardian_relationships g ON (g.tenant_id,g.campus_id,g.student_id)=(d.tenant_id,d.campus_id,d.student_id)
    JOIN binding_applications a ON (a.tenant_id,a.campus_id,a.id)=(g.tenant_id,g.campus_id,g.binding_application_id)
    JOIN fee_issuances i ON (i.tenant_id,i.campus_id,i.id)=(d.tenant_id,d.campus_id,d.issuance_id)
    WHERE d.tenant_id=${context.tenantId}::uuid AND d.campus_id=${context.campusId}::uuid
      AND g.guardian_user_id=${context.actorId}::uuid AND a.applicant_user_id=g.guardian_user_id AND a.student_candidate_ref=g.student_id
      AND s.status='ACTIVE' AND g.status='ACTIVE' AND a.status='APPROVED'
      AND d.status='AVAILABLE' AND d.amount_minor>0 AND d.document_type IN ('FEE_ITEM','BILL')
      AND d.valid_from<=${today}::date AND d.valid_to>=${today}::date
      AND (SELECT sum(CASE WHEN l.entry_type='PAYMENT' THEN -l.amount_minor ELSE l.amount_minor END)
        ${effectiveEntries})=d.amount_minor
  `;
}

export class PrismaFeesService implements FeesOperations {
  public constructor(
    private readonly prisma: PrismaClient,
    private readonly now: () => Date = () => new Date(),
    private readonly collectionMedia?: PrivateCampusMedia,
  ) {}

  private today(at = this.now()): string {
    return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
  }

  public async parentFees(context: FeesContext, view?: FeeView) {
    assertContext(context, "binding:read");
    const now = this.now();
    const today = this.today(now);
    // An open code must expire on the server's Beijing day boundary, regardless of the device clock.
    const refreshAfterMs = Date.parse(today + "T00:00:00+08:00") + 86_400_000 - now.getTime();
    return this.prisma.$transaction(
      async (tx) => {
        // Keep the legacy response format. The paged clients use a scoped opaque key instead of a UUID prefix.
        const studentAlias = (id: string) => "student-" + createHash("sha256")
          .update([context.tenantId, context.campusId, context.actorId, id].join(":"))
          .digest("hex").slice(0, view ? 24 : 8);
        const scope = parentDocuments(context);
        const { total, ...breakdown } = await parentSummary(tx, scope, today);
        const documentsPage = pageNumber(view?.documents, breakdown.documentsTotal);
        const ledgerPage = pageNumber(view?.rows, breakdown.ledgerTotal);
        const documents = await tx.$queryRaw<RawDocument[]>`
          SELECT
            d.id::text AS "id",
            d.version AS "version",
            d.document_type::text AS "documentType",
            d.title AS "title",
            d.student_id::text AS "studentId",
            s.display_ref AS "studentLabel",
            CASE
              WHEN d.status::text = 'AVAILABLE' AND d.valid_to < ${today}::date THEN 'EXPIRED'
              ELSE d.status::text
            END AS "status",
            CASE
              WHEN d.status='PAID' OR (d.status='AVAILABLE' AND d.valid_to>=${today}::date) THEN d.amount_minor
              ELSE NULL
            END AS "amountMinor",
            d.currency AS "currency",
            d.period AS "period",
            d.valid_from AS "validFrom",
            d.valid_to AS "validTo",
            d.summary AS "summary"
          ${scope}
          ORDER BY d.created_at DESC, d.id
          ${pageWindow(documentsPage)}
        `;

        const ledgerRows = await tx.$queryRaw<RawLedger[]>`
          SELECT
            l.id::text AS "id",
            l.entry_type::text AS "entryType",
            l.amount_minor AS "amountMinor",
            l.period AS "period",
            l.occurred_on AS "occurredOn",
            d.id::text AS "documentId",
            d.version AS "documentVersion",
            l.student_id::text AS "studentId",
            d.display_ref AS "studentLabel"
          FROM (
            SELECT d.tenant_id, d.campus_id, d.id, d.version, d.student_id, s.display_ref
            ${scope} AND d.status IN ('AVAILABLE','PAID','EXPIRED')
          ) d
          CROSS JOIN LATERAL (
            SELECT l.id, l.entry_type, l.amount_minor, l.period, l.occurred_on, l.student_id, l.created_at
            ${effectiveEntries}
          ) l
          ORDER BY l.occurred_on DESC, l.created_at DESC, l.id
          ${view ? pageWindow(ledgerPage) : Prisma.empty}
        `;

        // Fetch the approved relationships for both visible pages, including ledger-only students.
        const pageIds = view ? [...new Set([...documents, ...ledgerRows].map(row => row.studentId))] : [];
        const bindings = await tx.$queryRaw<
          { id: string; relationship: string; studentId: string; studentLabel: string | null; status: string }[]
        >`
          SELECT ${pageIds.length ? Prisma.sql`DISTINCT ON (ba.student_candidate_ref)` : Prisma.empty}
            ba.id::text AS "id",
            'GUARDIAN'::text AS "relationship",
            ba.student_candidate_ref::text AS "studentId",
            s.display_ref AS "studentLabel",
            CASE
              WHEN gr.status::text = 'ACTIVE' THEN 'APPROVED'
              WHEN gr.status::text = 'RELEASED' THEN 'RELEASED'
              WHEN ba.status::text = 'PENDING' THEN 'PENDING'
              WHEN ba.status::text = 'WITHDRAWN' THEN 'WITHDRAWN'
              WHEN ba.status::text = 'EXPIRED' THEN 'EXPIRED'
              WHEN ba.status::text = 'REJECTED' THEN 'REJECTED'
              ELSE 'EXPIRED'
            END AS "status"
          FROM binding_applications ba
          LEFT JOIN guardian_relationships gr
            ON gr.tenant_id = ba.tenant_id
            AND gr.campus_id = ba.campus_id
            AND gr.binding_application_id = ba.id
            AND gr.guardian_user_id = ba.applicant_user_id
            AND gr.student_id = ba.student_candidate_ref
          LEFT JOIN students s
            ON s.tenant_id = ba.tenant_id
            AND s.campus_id = ba.campus_id
            AND s.id = COALESCE(gr.student_id, ba.student_candidate_ref)
          WHERE ba.tenant_id = ${context.tenantId}::uuid
            AND ba.campus_id = ${context.campusId}::uuid
            AND ba.applicant_user_id = ${context.actorId}::uuid
          ${pageIds.length ? Prisma.sql`
            AND gr.status='ACTIVE' AND ba.status='APPROVED'
            AND ba.student_candidate_ref IN (SELECT value::uuid FROM jsonb_array_elements_text(${JSON.stringify(pageIds)}::jsonb))
            ORDER BY ba.student_candidate_ref, ba.created_at DESC, ba.id`
          : Prisma.sql`ORDER BY (gr.status IS NOT DISTINCT FROM 'ACTIVE') DESC, ba.created_at DESC, ba.id LIMIT 50`}
        `;
        const entries = ledgerRows.map((row) => ({
          id: row.id,
          type: row.entryType,
          amountMinor: safeMinor(row.amountMinor)!,
          currency: "CNY" as const,
          period: row.period,
          occurredOn: dateOnly(row.occurredOn),
          documentId: row.documentId,
          documentVersion: row.documentVersion,
          studentAlias: studentAlias(row.studentId),
          studentLabel: row.studentLabel,
          synthetic: true as const,
        }));
        const totals = entries.reduce(
          (result, row) => {
            result[row.type as "CHARGE" | "PAYMENT" | "REFUND"] += row.amountMinor ?? 0;
            return result;
          },
          { CHARGE: 0, PAYMENT: 0, REFUND: 0 },
        );
        const subtotal = checkedTotals(totals.CHARGE, totals.PAYMENT, totals.REFUND);
        const collections = !view || !documents.length ? [] :
          await tx.$queryRaw<{ id: string; version: number; has_qr: boolean; confirmed: boolean }[]>`
            SELECT DISTINCT d.id::text AS id, d.version, i.qr_mime IS NOT NULL AS has_qr, EXISTS (
              SELECT FROM fee_payment_confirmations p
              WHERE (p.tenant_id,p.campus_id,p.document_id,p.document_version)=(d.tenant_id,d.campus_id,d.id,d.version)
            ) AS confirmed
            ${collectibleFees(context, today)}
            AND d.id IN (SELECT value::uuid FROM jsonb_array_elements_text(${JSON.stringify(documents.map(d => d.id))}::jsonb))
          `;
        const documentsView = documents.map((row) => {
          const status = row.status;
          const available = status === "AVAILABLE" || status === "PAID";
          return {
            id: row.id,
            version: row.version,
            documentType: row.documentType,
            title: row.title,
            studentId: row.studentId,
            studentAlias: studentAlias(row.studentId),
            studentLabel: row.studentLabel,
            status,
            amount: available && row.amountMinor !== null ? safeMinor(row.amountMinor)! / 100 : null,
            currency: available ? (row.currency as "CNY") : null,
            period: row.period,
            sourceVersion: row.version,
            validFrom: dateOnly(row.validFrom),
            validTo: dateOnly(row.validTo),
            available,
            ...(available
              ? { summary: row.summary }
              : { unavailableReason: STATUS_REASONS[status] ?? "该资料当前不可查看。" }),
            synthetic: true as const,
          };
        });

        return {
          bindingApplications: bindings.map((row) => ({
            id: row.id,
            relationship: row.relationship,
            studentAlias: studentAlias(row.studentId),
            studentLabel: row.studentLabel,
            status: row.status,
          })),
          documents: documentsView,
          ledger: {
            scope: "parent" as const,
            synthetic: true as const,
            entries,
            reconciliation: total,
          },
          ...(view ? { paging: { ...breakdown, documentsPage, ledgerPage, asOf: today, refreshAfterMs, subtotal, collections } } : {}),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  public async adminFees(context: FeesContext, view?: FeeView) {
    assertContext(context, "fees:manage");
    return this.prisma.$transaction(async tx => {
      await this.actorMembership(context, tx);
      const studentClass = Prisma.sql`LEFT JOIN campus_classes c
        ON (c.tenant_id,c.campus_id,c.class_ref)=(s.tenant_id,s.campus_id,s.class_ref)`;
      const label = view ? Prisma.sql`s.display_ref || ' · ' || coalesce(c.display_name,s.class_ref) || ' · ' || left(s.id::text,4) || '-' || right(s.id::text,6)`
        : Prisma.sql`s.display_ref`;
      const studentScope = Prisma.sql`FROM students s ${studentClass}
        WHERE s.tenant_id=${context.tenantId}::uuid AND s.campus_id=${context.campusId}::uuid AND s.status='ACTIVE'
        ${view?.name ? Prisma.sql`AND strpos(lower(s.display_ref),lower(${view.name}))>0` : Prisma.empty}
        ${view?.classroom ? Prisma.sql`AND s.class_ref=${view.classroom}` : Prisma.empty}`;
      const scope = Prisma.sql`FROM fee_documents d
        JOIN students s ON (s.tenant_id,s.campus_id,s.id)=(d.tenant_id,d.campus_id,d.student_id) ${studentClass}
        WHERE d.tenant_id=${context.tenantId}::uuid AND d.campus_id=${context.campusId}::uuid`;
      const [counts] = await tx.$queryRaw<{ students: number; documents: number }[]>`
        SELECT (SELECT count(*) ${studentScope})::int AS students,(SELECT count(*) ${scope})::int AS documents`;
      const studentsTotal = counts!.students, documentsTotal = counts!.documents;
      const studentsPage = pageNumber(view?.rows, studentsTotal), documentsPage = pageNumber(view?.documents, documentsTotal);
      const students = await tx.$queryRaw<{ id: string; label: string; ref: string }[]>`
        SELECT s.id::text AS id, ${label} AS label, s.class_ref AS ref ${studentScope}
        ORDER BY s.display_ref, s.id ${pageWindow(studentsPage)}`;
      const documents = await tx.$queryRaw<RawDocument[]>`
        SELECT
          d.id::text AS "id",
          d.version AS "version",
          d.document_type::text AS "documentType",
          d.title AS "title",
          d.student_id::text AS "studentId",
          ${label} AS "studentLabel",
          d.status::text AS "status",
          d.amount_minor AS "amountMinor",
          d.currency AS "currency",
          d.period AS "period",
          d.valid_from AS "validFrom",
          d.valid_to AS "validTo",
          d.summary AS "summary"
        ${scope}
        ORDER BY d.created_at DESC, d.id ${pageWindow(documentsPage)}
      `;
      const reports = view ? await adminReports(tx, scope, documents, this.today()) : [];
      return {
        synthetic: true as const,
        students: students.map(({ id, label }) => ({ id, label })),
        ...(view ? { paging: { campus: context.campusId, studentsTotal, studentsPage, documentsTotal, documentsPage,
          classes: students.map(({ id, ref }) => ({ id, ref })), reports } } : {}),
        documents: documents.map((row) => ({
          id: row.id,
          version: row.version,
          documentType: row.documentType,
          title: row.title,
          studentId: row.studentId,
          studentLabel: row.studentLabel,
          period: row.period,
          amountMinor: safeMinor(row.amountMinor),
          status: row.status,
          validFrom: dateOnly(row.validFrom),
          validTo: dateOnly(row.validTo),
          summary: row.summary,
          synthetic: true as const,
        })),
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  }

  public async createFee(context: FeesContext, value: unknown) {
    assertContext(context, "fees:manage");
    const input = parseCreate(value);
    const actorMembershipId = await this.actorMembership(context);
    const id = randomUUID();
    const today = this.today();

    return this.prisma.$transaction(async (tx) => {
      const student = await tx.$queryRaw<{ id: string; label: string }[]>`
        SELECT id::text AS "id", display_ref AS "label"
        FROM students
        WHERE tenant_id = ${context.tenantId}::uuid
          AND campus_id = ${context.campusId}::uuid
          AND id = ${input.studentId}::uuid
          AND status = 'ACTIVE'
        LIMIT 1
        FOR SHARE
      `;
      if (student.length !== 1) throw notFound();

      const rows = await tx.$queryRaw<RawDocument[]>`
        INSERT INTO fee_documents (
          tenant_id, campus_id, id, student_id, document_type, title, period,
          amount_minor, currency, valid_from, valid_to, status, summary,
          version, created_by_membership_id
        ) VALUES (
          ${context.tenantId}::uuid, ${context.campusId}::uuid, ${id}::uuid,
          ${input.studentId}::uuid, ${input.documentType}::fee_document_type,
          ${input.title}, ${input.period}, ${input.amountMinor}::bigint, 'CNY',
          ${input.validFrom}::date, ${input.validTo}::date, 'AVAILABLE'::fee_document_status,
          ${input.summary}, 1, ${actorMembershipId}::uuid
        )
        RETURNING
          id::text AS "id", version AS "version", document_type::text AS "documentType",
          title AS "title", student_id::text AS "studentId",
          ${student[0]!.label}::text AS "studentLabel", status::text AS "status",
          amount_minor AS "amountMinor", currency AS "currency", period AS "period",
          valid_from AS "validFrom", valid_to AS "validTo", summary AS "summary"
      `;
      const created = rows[0];
      if (!created) throw new Error("Fee document insert returned no row.");

      await tx.$executeRaw`
        INSERT INTO fee_document_audit_events (
          tenant_id, campus_id, document_id, actor_membership_id, action, document_version
        ) VALUES (
          ${context.tenantId}::uuid, ${context.campusId}::uuid, ${id}::uuid,
          ${actorMembershipId}::uuid, 'CREATED'::fee_document_audit_action, 1
        )
      `;

      if (input.amountMinor !== null && input.amountMinor > 0 && input.documentType !== "AGREEMENT") {
        await tx.$executeRaw`
          INSERT INTO fee_ledger_entries (
            tenant_id, campus_id, document_id, student_id, entry_type, amount_minor,
            currency, period, occurred_on, created_by_membership_id
          ) VALUES (
            ${context.tenantId}::uuid, ${context.campusId}::uuid, ${id}::uuid,
            ${input.studentId}::uuid, 'CHARGE'::fee_ledger_entry_type, ${input.amountMinor}::bigint,
            'CNY', ${input.period}, ${today}::date, ${actorMembershipId}::uuid
          )
        `;
      }

      return this.adminDocument(created);
    });
  }

  public async adminCollections(context: FeesContext) {
    assertContext(context, "fees:manage");
    await this.actorMembership(context);
    const [classes, confirmations] = await Promise.all([
      this.prisma.$queryRaw<{ ref: string; label: string; count: number }[]>`
        SELECT c.class_ref AS ref, coalesce(c.display_name,c.class_ref) AS label, count(*)::int AS count
        FROM campus_classes c JOIN students s ON (s.tenant_id,s.campus_id,s.class_ref)=(c.tenant_id,c.campus_id,c.class_ref)
        WHERE c.tenant_id=${context.tenantId}::uuid AND c.campus_id=${context.campusId}::uuid AND c.status='ACTIVE' AND s.status='ACTIVE'
        GROUP BY c.class_ref,c.display_name ORDER BY label,c.class_ref LIMIT ${FEE_COLLECTION_LIMIT}
      `,
      this.prisma.$queryRaw<{ id: string; confirmed_at: Date }[]>`
        SELECT d.id::text AS id,p.confirmed_at
        FROM fee_documents d JOIN fee_payment_confirmations p
          ON (p.tenant_id,p.campus_id,p.document_id,p.document_version)=(d.tenant_id,d.campus_id,d.id,d.version)
        WHERE d.tenant_id=${context.tenantId}::uuid AND d.campus_id=${context.campusId}::uuid
        ORDER BY d.created_at DESC,d.id LIMIT ${FEE_COLLECTION_LIMIT}
      `,
    ]);
    return { campus_id: context.campusId, classes, confirmations };
  }

  public async issueFees(context: FeesContext, value: unknown) {
    assertContext(context, "fees:manage");
    if (!exactKeys(value, [
      "request_id", "campus_id", "student_ids", "class_refs", "document_type", "title",
      "period", "amount_minor", "valid_from", "valid_to", "summary", "qr_image",
      ...(isRecord(value) && Object.hasOwn(value, "expected_count") ? ["expected_count"] : []),
    ])) throw invalid();
    const { request_id, campus_id, student_ids, class_refs, qr_image, expected_count, ...details } = value;
    if (Object.hasOwn(value, "expected_count") && (typeof expected_count !== "number" ||
      !Number.isInteger(expected_count) || expected_count < 1 || expected_count > FEE_COLLECTION_LIMIT)) throw invalid();
    if (typeof request_id !== "string" || !UUID.test(request_id) ||
      !Array.isArray(student_ids) || student_ids.length > FEE_COLLECTION_LIMIT ||
      !student_ids.every((id) => typeof id === "string" && UUID.test(id)) ||
      !Array.isArray(class_refs) || class_refs.length > FEE_COLLECTION_LIMIT ||
      !class_refs.every((ref) => typeof ref === "string" && ref.length > 0 && ref.length <= 80) ||
      (!student_ids.length && !class_refs.length)) throw invalid();
    if (campus_id !== context.campusId) throw forbidden();

    const students = [...new Set<string>(student_ids.map((id: string) => id.toLowerCase()))].sort();
    const classes = [...new Set<string>(class_refs)].sort();
    const input = parseCreate({ ...details, student_id: students[0] ?? context.actorId });
    if (input.documentType === "AGREEMENT" && (classes.length > 0 || students.length !== 1)) throw invalid();
    const id = request_id.toLowerCase();
    const code = qr_image === null ? null : parseFeeCode(qr_image);
    if (qr_image !== null && (!code || !input.amountMinor)) throw invalid();
    let sealed: { mime: string; checksum: string; bytes: Buffer } | null = null;
    if (code) {
      if (!this.collectionMedia) throw Object.assign(new Error("Collection image storage unavailable."), { statusCode: 503, code: "QR_STORAGE_UNAVAILABLE" });
      const bytes = Buffer.from(code.base64, "base64");
      if (bytes.length > FEE_QR_IMAGE_BYTES || bytes.toString("base64") !== code.base64) throw invalid();
      const verified = inspectCampusMedia(code.mime, bytes);
      sealed = {
        mime: code.mime,
        checksum: verified.checksum,
        bytes: this.collectionMedia.seal(bytes, { ...context, fileId: id }, verified.checksum),
      };
    }

    const digest = createHash("sha256").update(JSON.stringify([context.actorId, students, classes, input, sealed?.checksum ?? null])).digest("hex");
    const today = this.today();
    return this.prisma.$transaction(async (tx) => {
      const member = await this.actorMembership(context, tx, true);
      // Serialize retries for the same scoped issuance without blocking an unrelated billing batch.
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${context.tenantId + ":" + context.campusId + ":" + id},0))`;
      const prior = (await tx.$queryRaw<{ request_hash: string; count: number }[]>`
        SELECT request_hash,recipient_count AS count FROM fee_issuances
        WHERE tenant_id=${context.tenantId}::uuid AND campus_id=${context.campusId}::uuid AND id=${id}::uuid
      `)[0];
      if (prior) {
        if (prior.request_hash !== digest || (expected_count !== undefined && prior.count !== expected_count)) throw conflict();
        return { count: prior.count };
      }

      const scoped = await tx.$queryRaw<{ ref: string }[]>`
        SELECT class_ref AS ref FROM campus_classes WHERE tenant_id=${context.tenantId}::uuid
          AND campus_id=${context.campusId}::uuid AND status='ACTIVE'
          AND class_ref IN (SELECT value FROM jsonb_array_elements_text(${JSON.stringify(classes)}::jsonb))
        ORDER BY class_ref FOR SHARE
      `;
      if (scoped.length !== classes.length) throw notFound();
      const recipients = await tx.$queryRaw<{ id: string; ref: string }[]>`
        SELECT id::text,class_ref AS ref FROM students
        WHERE tenant_id=${context.tenantId}::uuid AND campus_id=${context.campusId}::uuid AND status='ACTIVE'
          AND (id IN (SELECT value::uuid FROM jsonb_array_elements_text(${JSON.stringify(students)}::jsonb))
          OR class_ref IN (SELECT value FROM jsonb_array_elements_text(${JSON.stringify(classes)}::jsonb)))
        ORDER BY id LIMIT ${FEE_COLLECTION_LIMIT + 1} FOR SHARE
      `;
      const recipientIds = new Set(recipients.map(row => row.id));
      const recipientClasses = new Set(recipients.map(row => row.ref));
      if (!students.every(student => recipientIds.has(student)) || !classes.every(cls => recipientClasses.has(cls))) throw notFound();
      if (expected_count !== undefined && recipients.length !== expected_count) throw conflict();
      if (recipients.length < 1 || recipients.length > FEE_COLLECTION_LIMIT) throw invalid();

      await tx.$executeRaw`
        INSERT INTO fee_issuances (tenant_id,campus_id,id,actor_membership_id,request_hash,recipient_count,qr_mime,qr_hash,qr_encrypted)
        VALUES (${context.tenantId}::uuid,${context.campusId}::uuid,${id}::uuid,${member}::uuid,${digest},${recipients.length},
                ${sealed?.mime ?? null},${sealed?.checksum ?? null},${sealed?.bytes ?? null}::bytea)
      `;
      await tx.$executeRaw`
        INSERT INTO fee_documents (tenant_id,campus_id,student_id,document_type,title,period,amount_minor,valid_from,valid_to,summary,created_by_membership_id,issuance_id)
        SELECT ${context.tenantId}::uuid,${context.campusId}::uuid,value::uuid,${input.documentType}::fee_document_type,${input.title},${input.period},
          ${input.amountMinor}::bigint,${input.validFrom}::date,${input.validTo}::date,${input.summary},${member}::uuid,${id}::uuid
        FROM jsonb_array_elements_text(${JSON.stringify([...recipientIds])}::jsonb)
      `;
      await tx.$executeRaw`
        INSERT INTO fee_document_audit_events (tenant_id,campus_id,document_id,actor_membership_id,action,document_version)
        SELECT tenant_id,campus_id,id,${member}::uuid,'CREATED',1 FROM fee_documents
        WHERE tenant_id=${context.tenantId}::uuid AND campus_id=${context.campusId}::uuid AND issuance_id=${id}::uuid
      `;
      if (input.amountMinor) await tx.$executeRaw`
        INSERT INTO fee_ledger_entries (tenant_id,campus_id,document_id,student_id,entry_type,amount_minor,currency,period,occurred_on,created_by_membership_id)
        SELECT tenant_id,campus_id,id,student_id,'CHARGE',amount_minor,'CNY',period,${today}::date,${member}::uuid FROM fee_documents
        WHERE tenant_id=${context.tenantId}::uuid AND campus_id=${context.campusId}::uuid AND issuance_id=${id}::uuid
      `;
      return { count: recipients.length };
    });
  }

  public async parentCollections(context: FeesContext) {
    assertContext(context, "binding:read");
    const today = this.today();
    const rows = await this.prisma.$queryRaw<{ id: string; version: number; has_qr: boolean; confirmed: boolean; created_at: Date }[]>`
      SELECT DISTINCT d.id::text AS id,d.version,d.created_at,
        i.qr_mime IS NOT NULL AS has_qr, EXISTS (
          SELECT 1 FROM fee_payment_confirmations p
          WHERE (p.tenant_id,p.campus_id,p.document_id,p.document_version)=(d.tenant_id,d.campus_id,d.id,d.version)
        ) AS confirmed
      ${collectibleFees(context, today)}
      ORDER BY d.created_at DESC,id LIMIT ${FEE_COLLECTION_LIMIT}
    `;
    return rows.map(({ id, version, has_qr, confirmed }) => ({ id, version, has_qr, confirmed }));
  }

  public async collectionCode(context: FeesContext, id: string) {
    assertContext(context, "binding:read");
    if (!UUID.test(id)) throw invalid();
    const today = this.today();
    const row = (await this.prisma.$queryRaw<{ issuance_id: string; mime: string; checksum: string; bytes: Uint8Array }[]>`
      SELECT i.id::text AS issuance_id,i.qr_mime AS mime,i.qr_hash AS checksum,i.qr_encrypted AS bytes
      ${collectibleFees(context, today)}
      AND d.id=${id}::uuid AND i.qr_mime IS NOT NULL
      AND NOT EXISTS (SELECT FROM fee_payment_confirmations p
        WHERE (p.tenant_id,p.campus_id,p.document_id,p.document_version)=(d.tenant_id,d.campus_id,d.id,d.version))
      LIMIT 1
    `)[0];
    if (!row || !this.collectionMedia) throw notFound();
    const bytes = this.collectionMedia.open(row.bytes, { ...context, fileId: row.issuance_id }, row.checksum);
    return { mime: row.mime, base64: bytes.toString("base64") };
  }

  public async confirmPayment(context: FeesContext, id: string, value: unknown) {
    assertContext(context, "binding:read");
    if (!UUID.test(id)) throw invalid();
    const version = parseExpectedVersion(value);
    const today = this.today();
    return this.prisma.$transaction(async tx => {
      const row = (await tx.$queryRaw<{ version: number; relation_id: string }[]>`
        SELECT d.version,g.id::text AS relation_id
        ${collectibleFees(context, today)}
        AND d.id=${id}::uuid ORDER BY g.id LIMIT 1 FOR SHARE OF d,g,a,s
      `)[0];
      if (!row) throw notFound();
      if (row.version !== version) throw conflict();
      await tx.$executeRaw`
        INSERT INTO fee_payment_confirmations (tenant_id,campus_id,document_id,document_version,relation_id)
        VALUES (${context.tenantId}::uuid,${context.campusId}::uuid,${id}::uuid,${version},${row.relation_id}::uuid)
        ON CONFLICT (tenant_id,campus_id,document_id,document_version) DO NOTHING
      `;
      return { confirmed: true };
    });
  }

  public async registerPayment(context: FeesContext, id: string, value: unknown) {
    assertContext(context, "fees:manage");
    const input = parseFeeRegistration(value);
    if (!UUID.test(id) || !input) throw invalid();
    const expected = input.expected_version;
    const settle = input.action !== "CORRECT";
    const action = settle ? "SETTLED" : "CORRECTED";
    const status = settle ? "PAID" : "AVAILABLE";
    const next = expected + 1;
    const key = Prisma.sql`tenant_id=${context.tenantId}::uuid AND campus_id=${context.campusId}::uuid`;
    return this.prisma.$transaction(async tx => {
      const actor = await this.actorMembership(context, tx, true);
      const [doc] = await tx.$queryRaw<{ version: number; status: string; amount: bigint | null }[]>`
        SELECT version,status::text,amount_minor AS amount FROM fee_documents
        WHERE ${key} AND id=${id}::uuid AND document_type IN ('BILL','FEE_ITEM') AND issuance_id IS NOT NULL
        FOR UPDATE`;
      if (!doc) throw notFound();
      const receipt = { id: id.toLowerCase(), version: next, status };
      const [event] = await tx.$queryRaw<{ payment: string; action: string; actor: string; reason: string | null }[]>`
        SELECT payment_id::text AS payment,action,actor_membership_id::text AS actor,reason FROM fee_settlement_events
        WHERE ${key} AND document_id=${id}::uuid AND document_version=${doc.version}`;
      if (doc.version === next && doc.status === status && event?.action === action &&
        event.actor === actor && event.reason === (input.reason ?? null)) return receipt;
      if (doc.version !== expected || !doc.amount || doc.status !== (settle ? "AVAILABLE" : "PAID")) throw conflict();
      const payment = settle ? randomUUID() : event?.payment;
      if (!payment || (!settle && event?.action !== "SETTLED")) throw conflict();
      if (settle) {
        const today = this.today();
        const proof = input.action === "RECHECK" ? Prisma.sql`${priorFeedback(today)} IS NOT NULL` :
          Prisma.sql`EXISTS (SELECT FROM fee_payment_confirmations p WHERE
            (p.tenant_id,p.campus_id,p.document_id,p.document_version)=(d.tenant_id,d.campus_id,d.id,d.version))`;
        const count = await tx.$executeRaw`INSERT INTO fee_ledger_entries
          (tenant_id,campus_id,id,document_id,student_id,entry_type,amount_minor,currency,period,occurred_on,created_by_membership_id)
          SELECT tenant_id,campus_id,${payment}::uuid,id,student_id,'PAYMENT',amount_minor,currency,period,${today}::date,${actor}::uuid
          FROM fee_documents d WHERE ${key} AND id=${id}::uuid
          AND ${proof}
          AND (SELECT sum(CASE WHEN l.entry_type='PAYMENT' THEN -l.amount_minor ELSE l.amount_minor END)
            ${effectiveEntries})=d.amount_minor`;
        if (count !== 1) throw conflict();
      }
      await tx.$executeRaw`INSERT INTO fee_settlement_events
        (tenant_id,campus_id,document_id,document_version,payment_id,actor_membership_id,action,reason)
        VALUES (${context.tenantId}::uuid,${context.campusId}::uuid,${id}::uuid,${next},
          ${payment}::uuid,${actor}::uuid,${action},${input.reason ?? null})`;
      const updated = await tx.$executeRaw`UPDATE fee_documents SET status=${status}::fee_document_status,
        version=${next}, updated_at=CURRENT_TIMESTAMP WHERE ${key} AND id=${id}::uuid AND version=${expected}`;
      if (updated !== 1) throw conflict();
      await tx.$executeRaw`INSERT INTO fee_document_audit_events
        (tenant_id,campus_id,document_id,actor_membership_id,action,document_version)
        VALUES (${context.tenantId}::uuid,${context.campusId}::uuid,${id}::uuid,${actor}::uuid,'UPDATED',${next})`;
      return receipt;
    });
  }

  public async revokeFee(context: FeesContext, id: string, value: unknown) {
    assertContext(context, "fees:manage");
    if (!UUID.test(id)) throw invalid();
    const expectedVersion = parseExpectedVersion(value);
    const actorMembershipId = await this.actorMembership(context);

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.$queryRaw<{ id: string; version: number; status: string }[]>`
        UPDATE fee_documents
        SET status = 'REVOKED'::fee_document_status, version = version + 1, updated_at = CURRENT_TIMESTAMP
        WHERE tenant_id = ${context.tenantId}::uuid
          AND campus_id = ${context.campusId}::uuid
          AND id = ${id.toLowerCase()}::uuid
          AND version = ${expectedVersion}
          AND status = 'AVAILABLE'::fee_document_status
        RETURNING id::text AS "id", version AS "version", status::text AS "status"
      `;
      const row = updated[0];
      if (!row) {
        const scoped = await tx.$queryRaw<{ id: string; version: number }[]>`
          SELECT id::text AS "id", version AS "version"
          FROM fee_documents
          WHERE tenant_id = ${context.tenantId}::uuid
            AND campus_id = ${context.campusId}::uuid
            AND id = ${id.toLowerCase()}::uuid
          LIMIT 1
        `;
        if (scoped.length === 0) throw notFound();
        throw conflict();
      }
      await tx.$executeRaw`
        INSERT INTO fee_document_audit_events (
          tenant_id, campus_id, document_id, actor_membership_id, action, document_version
        ) VALUES (
          ${context.tenantId}::uuid, ${context.campusId}::uuid, ${row.id}::uuid,
          ${actorMembershipId}::uuid, 'REVOKED'::fee_document_audit_action, ${row.version}
        )
      `;
      return { id: row.id, version: row.version, status: row.status, synthetic: true as const };
    });
  }

  private async actorMembership(context: FeesContext, db: Prisma.TransactionClient = this.prisma, lock = false): Promise<string> {
    const rows = await db.$queryRaw<{ id: string }[]>`
      SELECT m.id::text AS "id"
      FROM memberships m
      JOIN membership_campuses mc
        ON mc.tenant_id = m.tenant_id AND mc.membership_id = m.id
      WHERE m.tenant_id = ${context.tenantId}::uuid
        AND m.user_id = ${context.actorId}::uuid
        AND m.status = 'ACTIVE'::membership_status
        AND mc.campus_id = ${context.campusId}::uuid
      LIMIT 2 ${lock ? Prisma.sql`FOR SHARE OF m` : Prisma.empty}
    `;
    if (rows.length !== 1) throw forbidden();
    return rows[0]!.id;
  }

  private adminDocument(row: RawDocument) {
    return {
      id: row.id,
      version: row.version,
      documentType: row.documentType,
      title: row.title,
      studentId: row.studentId,
      studentLabel: row.studentLabel,
      period: row.period,
      amountMinor: safeMinor(row.amountMinor),
      status: row.status,
      validFrom: dateOnly(row.validFrom),
      validTo: dateOnly(row.validTo),
      summary: row.summary,
      synthetic: true as const,
    };
  }
}
