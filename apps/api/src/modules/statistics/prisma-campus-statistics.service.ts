import {
  parseStatisticsFilter,
  parseCampusStatistics,
  type CampusStatistics,
  type StatisticsGroup,
  type StatisticsKind,
} from "@student-care/contracts";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import { resolveCampusClassAccess } from "../access/campus-class-access.js";
export const CAMPUS_STATISTICS_OPERATIONS = Symbol("CAMPUS_STATISTICS_OPERATIONS");
export type StatisticsContext = {
  tenantId: string;
  campusId: string;
  actorId: string;
  capabilities: readonly string[];
};
export type CampusStatisticsOperations = Pick<PrismaCampusStatisticsService, "read">;
type Source = {
  id: string;
  version: number;
  date: string;
  classRef: string;
  kind: StatisticsKind;
  status: string;
};
function fail(statusCode: 400 | 403, code: string): never {
  throw Object.assign(new Error(code), { statusCode, code });
}
export class PrismaCampusStatisticsService {
  constructor(private readonly prisma: PrismaClient) {}
  async read(context: StatisticsContext, body: unknown): Promise<CampusStatistics> {
    const filters = parseStatisticsFilter(body);
    if (!filters) fail(400, "VALIDATION_FAILED");
    return this.prisma.$transaction(
      async (db) => {
        await db.$executeRaw`SET TRANSACTION READ ONLY`;
        const member = await resolveCampusClassAccess(db, context);
        if (!member || !member.allClasses || !context.capabilities.includes("memberships:manage"))
          fail(403, "FORBIDDEN_SCOPE");
        const campus = await db.campus.findUnique({
          where: { tenantId_id: { tenantId: context.tenantId, id: context.campusId } },
          select: { name: true },
        });
        if (!campus) fail(403, "FORBIDDEN_SCOPE");
        const classes = (
          await db.$queryRaw<
            { class_ref: string }[]
          >`SELECT class_ref FROM campus_classes WHERE tenant_id=${context.tenantId}::uuid AND campus_id=${context.campusId}::uuid
    UNION SELECT class_ref FROM students WHERE tenant_id=${context.tenantId}::uuid AND campus_id=${context.campusId}::uuid
    UNION SELECT class_ref FROM work_tasks WHERE tenant_id=${context.tenantId}::uuid AND campus_id=${context.campusId}::uuid
    UNION SELECT class_ref FROM attendance_records WHERE tenant_id=${context.tenantId}::uuid AND campus_id=${context.campusId}::uuid
    UNION SELECT class_ref FROM pickup_exceptions WHERE tenant_id=${context.tenantId}::uuid AND campus_id=${context.campusId}::uuid
    ORDER BY class_ref LIMIT 1001`
        ).map((row) => row.class_ref);
        if (classes.length > 1000) fail(400, "FILTER_TOO_LARGE");
        if (filters.classRef && !classes.includes(filters.classRef)) fail(403, "FORBIDDEN_SCOPE");
        const classFilter = filters.classRef
          ? Prisma.sql`AND class_ref=${filters.classRef}`
          : Prisma.empty;
        const rows = await db.$queryRaw<Source[]>`WITH sources AS (
    SELECT id,version,due_date AS business_date,class_ref,'TASK'::text AS kind,status::text FROM work_tasks WHERE tenant_id=${context.tenantId}::uuid AND campus_id=${context.campusId}::uuid
    UNION ALL SELECT id,version,service_date,class_ref,'ATTENDANCE'::text,status::text FROM attendance_records WHERE tenant_id=${context.tenantId}::uuid AND campus_id=${context.campusId}::uuid
    UNION ALL SELECT id,version,date,class_ref,'PICKUP_EXCEPTION'::text,status::text FROM pickup_exceptions WHERE tenant_id=${context.tenantId}::uuid AND campus_id=${context.campusId}::uuid
    UNION ALL SELECT h.id,h.version,(h.updated_at AT TIME ZONE 'Asia/Shanghai')::date,s.class_ref,'HEALTH_INCIDENT'::text,h.status::text FROM health_incidents h JOIN students s ON s.tenant_id=h.tenant_id AND s.campus_id=h.campus_id AND s.id=h.student_id WHERE h.tenant_id=${context.tenantId}::uuid AND h.campus_id=${context.campusId}::uuid
   ) SELECT id,version,to_char(business_date,'YYYY-MM-DD') AS date,class_ref AS "classRef",kind,status FROM sources WHERE business_date BETWEEN ${filters.from}::date AND ${filters.to}::date ${classFilter} ORDER BY business_date,class_ref,kind,status,id LIMIT 10001`;
        if (rows.length > 10000) fail(400, "FILTER_TOO_LARGE");
        const grouped = new Map<string, StatisticsGroup>(),
          totals = { TASK: 0, ATTENDANCE: 0, PICKUP_EXCEPTION: 0, HEALTH_INCIDENT: 0, total: 0 };
        for (const row of rows) {
          const key = JSON.stringify([row.date, row.classRef, row.kind, row.status]);
          const group = grouped.get(key) ?? {
            date: row.date,
            classRef: row.classRef,
            kind: row.kind,
            status: row.status,
            count: 0,
            sources: [],
          };
          group.sources.push({ id: row.id, version: row.version });
          group.count++;
          grouped.set(key, group);
          totals[row.kind]++;
          totals.total++;
        }
        const value = parseCampusStatistics({
          campusName: campus.name,
          filters,
          classes,
          totals,
          groups: [...grouped.values()],
        });
        if (!value) throw new Error("STATISTICS_PROJECTION_INVALID");
        return value;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
}
