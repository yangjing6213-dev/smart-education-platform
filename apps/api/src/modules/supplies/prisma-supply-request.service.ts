import { randomUUID } from "node:crypto";
import {
  SHARED_SUPPLY_LABEL,
  parseSupplyCommand,
  parseSupplyDraft,
  parseSupplyEdit,
  type SupplyProjection,
  type SupplyView,
} from "@student-care/contracts";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import { resolveCampusClassAccess } from "../access/campus-class-access.js";

export const SUPPLY_REQUEST_OPERATIONS = Symbol("SUPPLY_REQUEST_OPERATIONS");
export type SupplyContext = {
  tenantId: string;
  campusId: string;
  actorId: string;
  capabilities: readonly string[];
  detailed?: boolean;
  includeAmount?: boolean;
};
export type SupplyOperations = Pick<
  PrismaSupplyRequestService,
  "list" | "create" | "edit" | "command"
>;
type Database = PrismaClient | Prisma.TransactionClient;
type Row = Omit<SupplyView, "createdAt" | "updatedAt" | "classRef" | "customPurpose"> & {
  classRef: string | null;
  customPurpose: string | null;
  customName: string | null;
  creatorId: string;
  createdAt: Date;
  updatedAt: Date;
};
class SupplyFailure extends Error {
  constructor(
    public readonly statusCode: 400 | 403 | 404 | 409,
    public readonly code: string,
  ) {
    super(code);
  }
}
const invalid = () => new SupplyFailure(400, "VALIDATION_FAILED"),
  forbidden = () => new SupplyFailure(403, "FORBIDDEN_SCOPE"),
  missing = () => new SupplyFailure(404, "NOT_FOUND_SCOPED"),
  conflict = () => new SupplyFailure(409, "CONFLICT_STATE");
const uuid = (v: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(v);
function adapterConflict(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    "cause" in value &&
    typeof value.cause === "object" &&
    value.cause !== null &&
    "kind" in value.cause &&
    ["TransactionWriteConflict", "UniqueConstraintViolation"].includes(String(value.cause.kind))
  );
}
const view = (r: Row, detailed = true, includeAmount = false): SupplyView => ({
  ...(includeAmount ? { purchaseAmountCents: r.purchaseAmountCents ?? null } : {}),
  id: r.id,
  version: r.version,
  classRef: r.classRef ?? SHARED_SUPPLY_LABEL,
  ...(detailed && r.classRef === null ? { campusShared: true } : {}),
  ...(detailed && r.customPurpose ? { customPurpose: r.customPurpose } : {}),
  ...(r.catalog === "CUSTOM" ? { catalog: r.catalog, customName: r.customName! } : { catalog: r.catalog }),
  quantity: r.quantity,
  purpose: r.purpose,
  status: r.status,
  authorLabel: r.authorLabel,
  reviewerLabel: r.reviewerLabel,
  claimerLabel: r.claimerLabel,
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
});
async function access(db: Database, c: SupplyContext) {
  const member = await resolveCampusClassAccess(db, c);
  if (!member || !c.capabilities.includes("supply:read")) throw forbidden();
  const persisted = await db.membership.findUnique({
    where: { tenantId_id: { tenantId: c.tenantId, id: member.membershipId } },
    select: { role: true },
  });
  const canCreate =
    persisted?.role === "STAFF" &&
    ["supply:create", "supply:submit", "supply:claim"].every((k) => c.capabilities.includes(k));
  const canReview =
    persisted?.role === "INSTITUTION_ADMIN" && c.capabilities.includes("supply:review");
  if (!canCreate && !canReview) throw forbidden();
  return { ...member, canCreate, canReview };
}
async function rows(
  db: Database,
  c: SupplyContext,
  where: Prisma.Sql = Prisma.empty,
): Promise<Row[]> {
  return db.$queryRaw<
    Row[]
  >`SELECT r.id,r.version,r.class_ref AS "classRef",r.catalog,r.custom_name AS "customName",r.quantity,r.purchase_amount_cents AS "purchaseAmountCents",r.purpose,r.custom_purpose AS "customPurpose",r.status,
    r.created_by_membership_id AS "creatorId",coalesce(a.display_name,'老师') AS "authorLabel",
    CASE WHEN r.reviewed_by_membership_id IS NULL THEN NULL ELSE coalesce(b.display_name,'管理员') END AS "reviewerLabel",
    CASE WHEN r.claimed_by_membership_id IS NULL THEN NULL ELSE coalesce(d.display_name,'老师') END AS "claimerLabel",
    r.created_at AS "createdAt",r.updated_at AS "updatedAt"
    FROM supply_requests r
    JOIN memberships ma ON ma.tenant_id=r.tenant_id AND ma.id=r.created_by_membership_id
    LEFT JOIN invite_auth_accounts a ON a.user_id=ma.user_id
    LEFT JOIN memberships mb ON mb.tenant_id=r.tenant_id AND mb.id=r.reviewed_by_membership_id
    LEFT JOIN invite_auth_accounts b ON b.user_id=mb.user_id
    LEFT JOIN memberships md ON md.tenant_id=r.tenant_id AND md.id=r.claimed_by_membership_id
    LEFT JOIN invite_auth_accounts d ON d.user_id=md.user_id
    WHERE r.tenant_id=${c.tenantId}::uuid AND r.campus_id=${c.campusId}::uuid ${where}
    ORDER BY r.updated_at DESC,r.id DESC LIMIT 5000`;
}
async function audit(
  db: Prisma.TransactionClient,
  c: SupplyContext,
  actor: string,
  id: string,
  version: number,
  action: string,
) {
  await db.$executeRaw`INSERT INTO supply_request_events(tenant_id,campus_id,request_id,actor_membership_id,version,action) VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${id}::uuid,${actor}::uuid,${version},${action})`;
}
export class PrismaSupplyRequestService {
  constructor(private readonly prisma: PrismaClient) {}
  private async transaction<T>(fn: (db: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    try {
      return await this.prisma.$transaction(fn, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      const directConflict =
        error instanceof Error && error.name === "DriverAdapterError" && adapterConflict(error);
      if (
        directConflict ||
        (error instanceof Prisma.PrismaClientKnownRequestError &&
          (["P2034", "P2002"].includes(error.code) ||
            (error.code === "P2010" &&
              (["40001", "40P01", "23505"].includes(String(error.meta?.code)) ||
                adapterConflict(error.meta?.driverAdapterError)))))
      )
        throw conflict();
      throw error;
    }
  }
  async list(c: SupplyContext): Promise<SupplyProjection> {
    const member = await access(this.prisma, c);
    const classes = member.canCreate
      ? await this.prisma.$queryRaw<
          { class_ref: string }[]
        >`SELECT class_ref FROM campus_classes WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND status='ACTIVE' AND class_ref IN (${Prisma.join(member.classRefs.length ? member.classRefs : [""])}) ORDER BY class_ref`
      : [];
    const filter = member.canReview
      ? Prisma.empty
      : Prisma.sql`AND r.created_by_membership_id=${member.membershipId}::uuid AND (r.class_ref IS NULL OR r.class_ref IN (${Prisma.join(classes.length ? classes.map((x) => x.class_ref) : [""])}))`;
    return {
      records: (await rows(this.prisma, c, filter)).map(row => view(row, c.detailed, c.includeAmount)),
      classes: classes.map((x) => x.class_ref),
      canCreate: member.canCreate,
      canReview: member.canReview,
    };
  }
  async create(c: SupplyContext, body: unknown): Promise<SupplyView> {
    const input = parseSupplyDraft(body);
    if (!input) throw invalid();
    return this.transaction(async (db) => {
      const member = await access(db, c);
      if (!member.canCreate) throw forbidden();
      if (!input.campusShared) {
        if (!member.classRefs.includes(input.classRef)) throw forbidden();
        const classes = await db.$queryRaw<{ class_ref: string }[]>`SELECT class_ref FROM campus_classes
          WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid
          AND class_ref=${input.classRef} AND status='ACTIVE'`;
        if (classes.length !== 1) throw forbidden();
      }
      const id = randomUUID();
      await db.$executeRaw`INSERT INTO supply_requests(tenant_id,campus_id,id,class_ref,catalog,custom_name,quantity,purchase_amount_cents,purpose,custom_purpose,created_by_membership_id) VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${id}::uuid,${input.campusShared ? null : input.classRef},${input.catalog},${input.catalog === "CUSTOM" ? input.customName : null},${input.quantity},${input.purchaseAmountCents ?? null},${input.purpose},${input.customPurpose ?? null},${member.membershipId}::uuid)`;
      await audit(db, c, member.membershipId, id, 1, "CREATED");
      return view((await rows(db, c, Prisma.sql`AND r.id=${id}::uuid`))[0]!, c.detailed, c.includeAmount);
    });
  }
  private async existing(db: Prisma.TransactionClient, c: SupplyContext, id: string) {
    const member = await access(db, c),
      row = (await rows(db, c, Prisma.sql`AND r.id=${id}::uuid`))[0];
    if (
      !row ||
      (!member.canReview &&
        (row.creatorId !== member.membershipId || (row.classRef !== null && !member.classRefs.includes(row.classRef))))
    )
      throw missing();
    if (member.canCreate && row.classRef !== null) {
      const active = await db.$queryRaw<
        { class_ref: string }[]
      >`SELECT class_ref FROM campus_classes WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND class_ref=${row.classRef} AND status='ACTIVE'`;
      if (!active.length) throw forbidden();
    }
    return { member, row };
  }
  async edit(c: SupplyContext, id: string, body: unknown): Promise<SupplyView> {
    const input = parseSupplyEdit(body);
    if (!input || !uuid(id)) throw invalid();
    return this.transaction(async (db) => {
      const { member, row } = await this.existing(db, c, id);
      if (!member.canCreate) throw forbidden();
      if (row.version !== input.version || !["DRAFT", "RETURNED"].includes(row.status))
        throw conflict();
      // Legacy clients only see the parent category. Preserve its detail when unchanged.
      const detail = c.detailed === false && row.purpose === input.purpose
        ? row.customPurpose : input.customPurpose ?? null;
      const count =
        await db.$executeRaw`UPDATE supply_requests SET catalog=${input.catalog},custom_name=${input.catalog === "CUSTOM" ? input.customName : null},quantity=${input.quantity},purchase_amount_cents=${input.purchaseAmountCents === undefined ? row.purchaseAmountCents ?? null : input.purchaseAmountCents},purpose=${input.purpose},custom_purpose=${detail},status='DRAFT',reviewed_by_membership_id=NULL,version=version+1,updated_at=GREATEST(updated_at,clock_timestamp()) WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${id}::uuid AND version=${input.version} AND status=${row.status}`;
      if (count !== 1) throw conflict();
      await audit(db, c, member.membershipId, id, input.version + 1, "EDITED");
      return view((await rows(db, c, Prisma.sql`AND r.id=${id}::uuid`))[0]!, c.detailed, c.includeAmount);
    });
  }
  async command(c: SupplyContext, id: string, body: unknown): Promise<SupplyView> {
    const input = parseSupplyCommand(body);
    if (!input || !uuid(id)) throw invalid();
    return this.transaction(async (db) => {
      const { member, row } = await this.existing(db, c, id),
        review = ["CONFIRM", "RETURN", "OUT_OF_STOCK"].includes(input.action);
      if (review ? !member.canReview : !member.canCreate) throw forbidden();
      if (row.version !== input.version) throw conflict();
      const next =
        review && row.status === "SUBMITTED"
          ? input.action === "CONFIRM"
            ? "READY"
            : input.action === "RETURN"
              ? "RETURNED"
              : "OUT_OF_STOCK"
          : input.action === "SUBMIT" && row.status === "DRAFT"
            ? "SUBMITTED"
            : input.action === "CANCEL" && ["DRAFT", "SUBMITTED", "RETURNED"].includes(row.status)
              ? "CANCELLED"
              : input.action === "CLAIM" && row.status === "READY"
                ? "CLAIMED"
                : null;
      if (!next) throw conflict();
      const reviewer = review
        ? Prisma.sql`reviewed_by_membership_id=${member.membershipId}::uuid,`
        : Prisma.empty;
      const claimer =
        input.action === "CLAIM"
          ? Prisma.sql`claimed_by_membership_id=${member.membershipId}::uuid,`
          : Prisma.empty;
      const count =
        await db.$executeRaw`UPDATE supply_requests SET status=${next},${reviewer}${claimer}version=version+1,updated_at=GREATEST(updated_at,clock_timestamp()) WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${id}::uuid AND version=${input.version} AND status=${row.status}`;
      if (count !== 1) throw conflict();
      await audit(db, c, member.membershipId, id, input.version + 1, input.action);
      return view((await rows(db, c, Prisma.sql`AND r.id=${id}::uuid`))[0]!, c.detailed, c.includeAmount);
    });
  }
}
