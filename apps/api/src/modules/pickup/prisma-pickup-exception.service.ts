import {
  parsePickupExceptionDecision,
  parsePickupExceptionInput,
  type PickupExceptionProjection,
  type PickupExceptionView,
} from "@student-care/contracts";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import { campusClassWhere, resolveCampusClassAccess } from "../access/campus-class-access.js";

export const PICKUP_EXCEPTION_OPERATIONS = Symbol("PICKUP_EXCEPTION_OPERATIONS");
export type PickupExceptionContext = {
  tenantId: string;
  campusId: string;
  actorId: string;
  capabilities: readonly string[];
};
export type PickupExceptionOperations = Pick<
  PrismaPickupExceptionService,
  "list" | "report" | "review"
>;
type Database = PrismaClient | Prisma.TransactionClient;
const include = { student: { select: { displayRef: true } } } as const;
type Row = Prisma.PickupExceptionGetPayload<{ include: typeof include }>;
class IncidentFailure extends Error {
  constructor(
    public readonly statusCode: 400 | 403 | 404 | 409,
    public readonly code: string,
  ) {
    super(code);
  }
}
const invalid = () => new IncidentFailure(400, "VALIDATION_FAILED");
const forbidden = () => new IncidentFailure(403, "FORBIDDEN_SCOPE");
const missing = () => new IncidentFailure(404, "NOT_FOUND_SCOPED");
const conflict = () => new IncidentFailure(409, "CONFLICT_STATE");
const view = (row: Row): PickupExceptionView => ({
  id: row.id,
  studentId: row.studentId,
  studentLabel: row.student.displayRef,
  classRef: row.classRef,
  date: row.date.toISOString().slice(0, 10),
  category: row.category,
  status: row.status,
  version: row.version,
  outcome: row.outcome,
  createdAt: row.createdAt.toISOString(),
  reviewedAt: row.reviewedAt?.toISOString() ?? null,
});

async function access(db: Database, context: PickupExceptionContext) {
  const member = await resolveCampusClassAccess(db, context);
  if (!member) throw forbidden();
  const persisted = await db.membership.findUnique({
    where: { tenantId_id: { tenantId: context.tenantId, id: member.membershipId } },
    select: { role: true },
  });
  const canReport =
    persisted?.role === "STAFF" && context.capabilities.includes("attendance:write");
  const canReview =
    persisted?.role === "INSTITUTION_ADMIN" && context.capabilities.includes("attendance:review");
  if (!canReport && !canReview) throw forbidden();
  return { ...member, canReport, canReview };
}
async function audit(
  db: Prisma.TransactionClient,
  context: PickupExceptionContext,
  membershipId: string,
  row: Row,
  action: "REPORTED" | "FOLLOWED" | "RESOLVED",
) {
  await db.$executeRaw`INSERT INTO pickup_exception_events (tenant_id,campus_id,exception_id,actor_membership_id,version,action)
    VALUES (${context.tenantId}::uuid,${context.campusId}::uuid,${row.id}::uuid,${membershipId}::uuid,${row.version},${action})`;
}

export class PrismaPickupExceptionService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async list(context: PickupExceptionContext): Promise<PickupExceptionProjection> {
    const actor = await access(this.prisma, context);
    const scope = { tenantId: context.tenantId, campusId: context.campusId };
    const classFilter = campusClassWhere(actor);
    const [rows, students] = await Promise.all([
      this.prisma.pickupException.findMany({
        where: {
          ...scope,
          ...classFilter,
          ...(actor.canReview ? {} : { student: { status: "ACTIVE", ...classFilter } }),
        },
        include,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      }),
      actor.canReport
        ? this.prisma.student.findMany({
            where: { ...scope, ...classFilter, status: "ACTIVE" },
            select: { id: true, displayRef: true, classRef: true },
            orderBy: { id: "asc" },
          })
        : [],
    ]);
    return {
      records: rows.map(view),
      candidates: students.map((row) => ({
        id: row.id,
        label: row.displayRef,
        classRef: row.classRef,
      })),
      canReport: actor.canReport,
      canReview: actor.canReview,
    };
  }

  private async transaction<T>(
    operation: (database: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.prisma.$transaction(operation, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      const adapterConflict =
        error instanceof Error &&
        error.name === "DriverAdapterError" &&
        typeof error.cause === "object" &&
        error.cause !== null &&
        "kind" in error.cause &&
        error.cause.kind === "TransactionWriteConflict";
      if (
        adapterConflict ||
        (error instanceof Prisma.PrismaClientKnownRequestError &&
          ["P2034", "P2002"].includes(error.code))
      )
        throw conflict();
      throw error;
    }
  }

  async report(context: PickupExceptionContext, body: unknown): Promise<PickupExceptionView> {
    const input = parsePickupExceptionInput(body);
    if (
      !input ||
      input.date > new Date(this.now().getTime() + 8 * 60 * 60_000).toISOString().slice(0, 10)
    )
      throw invalid();
    return this.transaction(async (db) => {
      const actor = await access(db, context);
      if (!actor.canReport) throw forbidden();
      const scope = { tenantId: context.tenantId, campusId: context.campusId };
      const student = await db.student.findFirst({
        where: { ...scope, ...campusClassWhere(actor), id: input.studentId, status: "ACTIVE" },
      });
      if (!student) throw missing();
      const date = new Date(input.date + "T00:00:00.000Z");
      if (
        await db.pickupException.findFirst({
          where: {
            ...scope,
            studentId: student.id,
            date,
            category: input.category,
            status: { in: ["OPEN", "FOLLOWING"] },
          },
          select: { id: true },
        })
      )
        throw conflict();
      const row = await db.pickupException.create({
        data: {
          ...scope,
          studentId: student.id,
          classRef: student.classRef,
          date,
          category: input.category,
          createdByMembershipId: actor.membershipId,
          createdAt: this.now(),
        },
        include,
      });
      await audit(db, context, actor.membershipId, row, "REPORTED");
      return view(row);
    });
  }

  async review(
    context: PickupExceptionContext,
    id: string,
    body: unknown,
  ): Promise<PickupExceptionView> {
    const input = parsePickupExceptionDecision(body);
    if (
      !input ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(id)
    )
      throw invalid();
    return this.transaction(async (db) => {
      const actor = await access(db, context);
      if (!actor.canReview) throw forbidden();
      const scope = { tenantId: context.tenantId, campusId: context.campusId };
      const row = await db.pickupException.findFirst({ where: { ...scope, id }, include });
      if (!row) throw missing();
      if (
        row.version !== input.version ||
        row.status === "RESOLVED" ||
        (input.action === "FOLLOW" && row.status !== "OPEN")
      )
        throw conflict();
      const changed = await db.pickupException.updateMany({
        where: { ...scope, id, version: input.version, status: row.status },
        data: {
          status: input.action === "FOLLOW" ? "FOLLOWING" : "RESOLVED",
          version: { increment: 1 },
          outcome: input.outcome,
          reviewedByMembershipId: actor.membershipId,
          reviewedAt: this.now(),
        },
      });
      if (changed.count !== 1) throw conflict();
      const updated = await db.pickupException.findUniqueOrThrow({
        where: { tenantId_campusId_id: { ...scope, id } },
        include,
      });
      await audit(
        db,
        context,
        actor.membershipId,
        updated,
        input.action === "FOLLOW" ? "FOLLOWED" : "RESOLVED",
      );
      return view(updated);
    });
  }
}
