import { createHash } from "node:crypto";
import {
  parseOperationAuditFilter,
  parseOperationAuditPage,
  type OperationAuditFilter,
  type OperationAuditPage,
  type OperationAuditSource,
} from "@student-care/contracts";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import { resolveCampusClassAccess } from "../access/campus-class-access.js";
import type { AuditReadContext } from "./audit.service.js";
export const OPERATION_AUDIT_OPERATIONS = Symbol("OPERATION_AUDIT_OPERATIONS");
export const AUDIT_READ_GUARD = Symbol("AUDIT_READ_GUARD");
export type OperationAuditContext = {
  tenantId: string;
  campusId: string;
  actorId: string;
  capabilities: readonly string[];
};
export type OperationAuditOperations = Pick<PrismaOperationAuditService, "list">;
type Source = {
  source: OperationAuditSource;
  table: string;
  target: string;
  version: string;
  time: string;
  actor: string;
  user?: boolean;
  composite?: boolean;
  missingActorLabel?: string;
};
// Only append-event tables with an explicit historical campus. Tenant-only account events
// and mutable health/notice snapshots are deliberately not attributed to a campus.
const sources: readonly Source[] = [
  {source:"ACCOUNT",table:"campus_account_security_events",target:"subject_id",version:"version",time:"occurred_at",actor:"actor_user_id",user:true,missingActorLabel:"未记录操作者"},
  {source:"ADMIN_OPERATIONS",table:"campus_admin_operation_events",target:"subject_id",version:"version",time:"occurred_at",actor:"actor_membership_id"},
  {
    source: "CONTENT",
    table: "campus_content_events",
    target: "subject_id",
    version: "record_version",
    time: "occurred_at",
    actor: "actor_membership_id",
  },
  {
    source: "DIRECTORY",
    table: "campus_directory_events",
    target: "subject_id",
    version: "record_version",
    time: "occurred_at",
    actor: "actor_id",
    user: true,
  },
  {
    source: "COMMUNITY",
    table: "web_community_events",
    target: "record_id",
    version: "version",
    time: "occurred_at",
    actor: "actor_id",
    user: true,
  },
  {
    source: "PICKUP",
    table: "pickup_exception_events",
    target: "exception_id",
    version: "version",
    time: "occurred_at",
    actor: "actor_membership_id",
  },
  {
    source: "SUPPLY",
    table: "supply_request_events",
    target: "request_id",
    version: "version",
    time: "occurred_at",
    actor: "actor_membership_id",
  },
  {
    source: "CREDENTIAL",
    table: "staff_credential_events",
    target: "credential_id",
    version: "version",
    time: "occurred_at",
    actor: "actor_membership_id",
  },
  {
    source: "MEAL",
    table: "meal_publication_events",
    target: "meal_plan_id",
    version: "resulting_version",
    time: "occurred_at",
    actor: "actor_membership_id",
  },
  {
    source: "BINDING",
    table: "guardian_relationship_audit_events",
    target: "guardian_relationship_id",
    version: "relationship_version",
    time: "occurred_at",
    actor: "actor_membership_id",
  },
  {
    source: "GROWTH",
    table: "care_record_audit_events",
    target: "care_record_id",
    version: "version",
    time: "occurred_at",
    actor: "actor_membership_id",
  },
  {
    source: "DAILY",
    table: "staff_daily_report_audit_events",
    target: "report_id",
    version: "report_version",
    time: "occurred_at",
    actor: "actor_membership_id",
  },
  {
    source: "CLASS_MONTHLY",
    table: "monthly_feedback_events",
    target: "report_id",
    version: "version",
    time: "created_at",
    actor: "actor_membership_id",
    composite: true,
  },
  {
    source: "CHILD_MONTHLY",
    table: "child_monthly_events",
    target: "report_id",
    version: "version",
    time: "created_at",
    actor: "actor_user_id",
    user: true,
    composite: true,
  },
  {
    source: "FEES",
    table: "fee_document_audit_events",
    target: "document_id",
    version: "document_version",
    time: "occurred_at",
    actor: "actor_membership_id",
  },
  {
    source: "TRANSFER",
    table: "student_transfer_audit_events",
    target: "request_id",
    version: "request_version",
    time: "occurred_at",
    actor: "actor_membership_id",
  },
  {
    source: "INSTITUTION",
    table: "institution_content_publication_events",
    target: "content_id",
    version: "resulting_version",
    time: "occurred_at",
    actor: "actor_reference",
    user: true,
  },
];
function fail(statusCode: number, code: string): never {
  throw Object.assign(new Error(code), { statusCode, code });
}
const digest = (v: string) => createHash("sha256").update(v).digest("hex");
type Cursor = { time: string; key: string; context: string };
function readCursor(value: string, context: string): Cursor {
  try {
    const raw = Buffer.from(value, "base64url"),
      p: unknown = JSON.parse(raw.toString("utf8"));
    if (
      raw.toString("base64url") !== value ||
      typeof p !== "object" ||
      p === null ||
      Object.keys(p).sort().join(",") !== "context,key,time"
    )
      throw new Error();
    const c = p as Cursor;
    if (
      c.context !== context ||
      typeof c.key !== "string" ||
      !/^[a-f0-9]{32}$/u.test(c.key) ||
      typeof c.time !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/u.test(c.time) ||
      !Number.isFinite(Date.parse(c.time)) ||
      new Date(c.time).toISOString() !== c.time.slice(0, 23) + "Z"
    )
      throw new Error();
    return c;
  } catch {
    return fail(400, "VALIDATION_FAILED");
  }
}
export class PrismaOperationAuditService {
  constructor(private readonly prisma: PrismaClient) {}
  async canReadLegacy(c: AuditReadContext): Promise<boolean> {
    const access = await resolveCampusClassAccess(this.prisma, { ...c.scope, actorId: c.actorId });
    return !!access?.allClasses && c.capabilities.includes("memberships:manage");
  }
  async list(c: OperationAuditContext, raw: unknown): Promise<OperationAuditPage> {
    const filter = parseOperationAuditFilter(raw);
    if (!filter) fail(400, "VALIDATION_FAILED");
    return this.prisma.$transaction(
      async (db) => {
        await db.$executeRaw`SET TRANSACTION READ ONLY`;
        const access = await resolveCampusClassAccess(db, c);
        if (!access?.allClasses || !c.capabilities.includes("memberships:manage"))
          fail(403, "FORBIDDEN_SCOPE");
        const { from, to, source } = filter,
          filters = { from, to, ...(source ? { source } : {}) };
        const context = digest(JSON.stringify([c.tenantId, c.campusId, from, to, source ?? null]));
        const cursor = filter.cursor ? readCursor(filter.cursor, context) : undefined;
        const parts = sources
          .filter((s) => !source || source === s.source)
          .map((s) => this.query(s, c, filter, cursor));
        type Row = {
          id: string;
          source: OperationAuditSource;
          action: string;
          version: number;
          actorLabel: string;
          actor: string;
          target: string;
          occurredAt: string;
        };
        const rows = await db.$queryRaw<Row[]>(
          Prisma.sql`SELECT * FROM (${Prisma.join(parts, " UNION ALL ")}) collected ORDER BY "occurredAt" COLLATE "C" DESC,id COLLATE "C" DESC LIMIT 51`,
        );
        const records = rows.slice(0, 50).map(({ actor, target, ...r }) => ({
          ...r,
          actorRef: digest(JSON.stringify([c.tenantId, c.campusId, actor])).slice(0, 16),
          objectRef: digest(JSON.stringify([c.tenantId, c.campusId, r.source, target])).slice(
            0,
            16,
          ),
        }));
        const last = records[records.length - 1];
        const page = {
          filters,
          records,
          nextCursor:
            rows.length > 50 && last
              ? Buffer.from(
                  JSON.stringify({ time: last.occurredAt, key: last.id, context }),
                ).toString("base64url")
              : null,
        };
        const result = parseOperationAuditPage(page);
        if (!result) throw new Error("Invalid operation audit projection");
        return result;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
  private query(
    s: Source,
    c: OperationAuditContext,
    f: OperationAuditFilter,
    cursor: Cursor | undefined,
  ) {
    // Every interpolated SQL identifier comes from the fixed source list above, never a request.
    const time = Prisma.raw("e." + s.time),
      target = Prisma.raw("e." + s.target),
      version = Prisma.raw("e." + s.version),
      actor = Prisma.raw("e." + s.actor);
    const rawId = s.composite
      ? Prisma.sql`${target}::text||'/'||${version}::text`
      : Prisma.raw("e.id::text");
    const key = Prisma.sql`md5(e.tenant_id::text||'/'||e.campus_id::text||'/'||${s.source}||'/'||${rawId})`;
    const resolvedActor = s.user
      ? Prisma.sql`coalesce(${actor}::text,'system')`
      : Prisma.sql`coalesce(m.user_id::text,${actor}::text,'system')`;
    const joins = s.user
      ? Prisma.sql`LEFT JOIN invite_auth_accounts a ON a.user_id::text=${actor}::text`
      : Prisma.sql`LEFT JOIN memberships m ON m.tenant_id=e.tenant_id AND m.id=${actor} LEFT JOIN invite_auth_accounts a ON a.user_id=m.user_id`;
    return Prisma.sql`(SELECT ${key} AS id,${s.source}::text AS source,e.action::text AS action,${version} AS version,coalesce(a.display_name,CASE WHEN ${actor} IS NULL THEN ${s.missingActorLabel??'系统'} ELSE '历史账号' END) AS "actorLabel",${resolvedActor} AS actor,${target}::text AS target,to_char(${time} AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "occurredAt" FROM ${Prisma.raw(s.table)} e ${joins} WHERE e.tenant_id=${c.tenantId}::uuid AND e.campus_id=${c.campusId}::uuid AND ${time}>=${f.from + "T00:00:00+08:00"}::timestamptz AND ${time}<${f.to + "T00:00:00+08:00"}::timestamptz+interval '1 day' ${cursor ? Prisma.sql`AND (${time}<${cursor.time}::timestamptz OR (${time}=${cursor.time}::timestamptz AND ${key} COLLATE "C"<${cursor.key} COLLATE "C"))` : Prisma.empty} ORDER BY ${time} DESC,${key} COLLATE "C" DESC LIMIT 51)`;
  }
}
