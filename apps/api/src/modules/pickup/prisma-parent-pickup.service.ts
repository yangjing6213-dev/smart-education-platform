import { matchesCampusClass, resolveCampusClassAccess } from "../access/campus-class-access.js";
import { knownDbConflict } from "../transaction-conflict.js";
import { canDepart, hasLeaveConflict, isValidTime, shanghaiParts } from "../attendance/service-day.js";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import { createHash, randomBytes } from "node:crypto";
import type {
  ParentPickupAuthorizationView,
  ParentPickupContext,
  ParentPickupOperations,
  ParentPickupProjection,
} from "../../nest/api-tokens.js";

type Database = PrismaClient | Prisma.TransactionClient;
type PickupInput = {
  readonly bindingId: string;
  readonly type: "REGULAR" | "TEMPORARY";
  readonly startDate: string;
  readonly endDate: string;
  readonly startTime: string;
  readonly endTime: string;
} & (
  | { readonly recipient: "guardian-self" }
  | { readonly recipient: "delegate"; readonly delegateName: string; readonly delegateRelation: string }
);
const guardian = { select: { inviteAuthAccount: { select: { displayName: true } } } } as const;
const relationshipInclude = {
  guardian,
  student: { select: { id: true, displayRef: true, classRef: true } },
} as const;
const authorizationInclude = {
  guardianRelationship: { select: { guardian } },
  student: { select: { displayRef: true, classRef: true } },
} as const;
const credentialInclude = {
  authorization: { include: authorizationInclude },
  issuedBy: { select: { membership: { select: { status: true, userId: true } } } },
} as const;
type RelationshipRow = Prisma.GuardianRelationshipGetPayload<{
  include: typeof relationshipInclude;
}>;
type AuthorizationRow = Prisma.PickupAuthorizationGetPayload<{
  include: typeof authorizationInclude;
}>;
type PickupCredentialRow = Prisma.PickupCredentialGetPayload<{
  include: typeof credentialInclude;
}>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const DATE = /^\d{4}-\d{2}-\d{2}$/u;
function verifiedName(row: Pick<RelationshipRow, "guardian">) {
  return row.guardian.inviteAuthAccount?.displayName.trim() || undefined;
}
const DELEGATE_NAME = /^[\p{Script=Han}A-Za-z][\p{Script=Han}A-Za-z· ]{0,18}[\p{Script=Han}A-Za-z]$/u;
const DELEGATE_RELATION = /^[\p{Script=Han}A-Za-z]{2,10}$/u;

function recipientName(row: AuthorizationRow) {
  if (row.authorizedPartyRef === "GUARDIAN_SELF") return verifiedName(row.guardianRelationship);
  if (
    row.authorizedPartyRef !== "DELEGATE" || row.type !== "TEMPORARY" ||
    !verifiedName(row.guardianRelationship) || dateOnly(row.startDate) !== dateOnly(row.endDate) ||
    row.startTime >= row.endTime || !row.delegateName || !DELEGATE_NAME.test(row.delegateName) ||
    !row.delegateRelation || !DELEGATE_RELATION.test(row.delegateRelation)
  ) return undefined;
  return `临时代接 · ${row.delegateName}（${row.delegateRelation}）`;
}
const CREDENTIAL_TTL_MS = 5 * 60 * 1000;
const CREDENTIAL_TOKEN = /^[A-Za-z0-9_-]{43}$/u;

class ParentPickupFailure extends Error {
  public constructor(
    public readonly code:
      "VALIDATION_FAILED" | "FORBIDDEN_SCOPE" | "NOT_FOUND_SCOPED" | "CONFLICT_STATE" |
      "PICKUP_CREDENTIAL_USED" | "PICKUP_CREDENTIAL_EXPIRED" | "PICKUP_CREDENTIAL_REPLACED" |
      "PICKUP_NOT_ARRIVED" | "PICKUP_ALREADY_DEPARTED" | "PICKUP_ATTENDANCE_PENDING" | "PICKUP_ARRIVAL_TIME",
    public readonly statusCode: 400 | 403 | 404 | 409,
  ) {
    super(code);
  }
}

const invalid = () => new ParentPickupFailure("VALIDATION_FAILED", 400);
const forbidden = () => new ParentPickupFailure("FORBIDDEN_SCOPE", 403);
const notFound = () => new ParentPickupFailure("NOT_FOUND_SCOPED", 404);
const conflict = () => new ParentPickupFailure("CONFLICT_STATE", 409);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function dateOrdinal(value: string): number {
  return Date.parse(`${value}T00:00:00.000Z`);
}

function dateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function expectedVersion(value: unknown): number {
  if (!Number.isSafeInteger(value) || Number(value) < 1) throw invalid();
  return Number(value);
}

function exactBody(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!isRecord(value) || Object.keys(value).some((key) => !keys.includes(key))) throw invalid();
  return value;
}

function pickupCredential(value: unknown): string {
  const input = exactBody(value, ["credential"]);
  if (typeof input.credential !== "string" || !CREDENTIAL_TOKEN.test(input.credential))
    throw invalid();
  return input.credential;
}

function confirmationInput(value: unknown): { readonly credential: string } {
  const input = exactBody(value, ["credential", "checks"]);
  const checks = exactBody(input.checks, ["student", "recipient", "authorization"]);
  // Legacy clients attest all three checks. Both modes revalidate the authorization in the transaction.
  if (checks.student !== true || checks.recipient !== true ||
      (checks.authorization !== true && checks.authorization !== "server"))
    throw invalid();
  return { credential: pickupCredential({ credential: input.credential }) };
}

function credentialDigest(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function relationshipWhere(context: ParentPickupContext) {
  return {
    tenantId: context.tenantId,
    campusId: context.campusId,
    guardianUserId: context.actorId,
    status: "ACTIVE" as const,
    releasedAt: null,
    campus: { is: { status: "ACTIVE", tenant: { is: { status: "ACTIVE" } } } },
    guardian: { is: { status: "ACTIVE" } },
    student: { is: { status: "ACTIVE" } },
    sourceApplication: { is: { status: "APPROVED" as const } },
  };
}

function relationIsCurrent() {
  return {
    status: "ACTIVE" as const,
    releasedAt: null,
    sourceApplication: { is: { status: "APPROVED" as const } },
  };
}

function authorizationWhere(context: ParentPickupContext) {
  return {
    tenantId: context.tenantId,
    campusId: context.campusId,
    guardianUserId: context.actorId,
    guardianRelationship: { is: relationIsCurrent() },
    student: { is: { status: "ACTIVE" } },
  };
}

function validNow(
  row: AuthorizationRow,
  now: Date,
) {
  if (row.status !== "ACTIVE" || !recipientName(row)) return false;
  const current = shanghaiParts(now);
  const startDate = dateOnly(row.startDate);
  const endDate = dateOnly(row.endDate);
  if (current.date < startDate || current.date > endDate) return false;
  if (current.date === startDate && current.time < row.startTime) return false;
  if (current.date === endDate && current.time > row.endTime) return false;
  return true;
}

function authorizationView(row: AuthorizationRow, now: Date): ParentPickupAuthorizationView {
  const recipientKey = row.authorizedPartyRef === "GUARDIAN_SELF" ? "guardian-self"
    : row.authorizedPartyRef === "DELEGATE" ? "delegate"
    : row.authorizedPartyRef === "PICKUP_ALPHA" ? "pickup-alpha" : "pickup-beta";
  return {
    id: row.id,
    version: row.version,
    status: row.status,
    currentlyValid: validNow(row, now),
    bindingId: row.guardianRelationshipId,
    studentId: row.studentId,
    studentLabel: row.student.displayRef,
    classLabel: row.student.classRef,
    recipient: recipientKey,
    recipientLabel: recipientName(row) ?? (recipientKey === "guardian-self" ? "需重新核实监护人"
      : recipientKey === "delegate" ? "临时代接（需重新核实）" : "历史示例（不可使用）"),
    type: row.type,
    startDate: dateOnly(row.startDate),
    endDate: dateOnly(row.endDate),
    startTime: row.startTime,
    endTime: row.endTime,
  };
}

function operationInput(value: unknown, now: Date): PickupInput {
  const data = exactBody(value, [
    "bindingId",
    "recipient",
    "type",
    "startDate",
    "endDate",
    "startTime",
    "endTime",
    ...(isRecord(value) && value.recipient === "delegate" ? ["delegateName", "delegateRelation"] : []),
  ]);
  const bindingId = data.bindingId;
  const type = data.type;
  const startDate = data.startDate;
  const endDate = data.endDate;
  const startTime = data.startTime;
  const endTime = data.endTime;
  if (
    !validUuid(bindingId) ||
    (data.recipient !== "guardian-self" && data.recipient !== "delegate") ||
    (type !== "REGULAR" && type !== "TEMPORARY") ||
    !validDate(startDate) ||
    !validDate(endDate) ||
    endDate < startDate ||
    dateOrdinal(endDate) - dateOrdinal(startDate) > 90 * 86_400_000 ||
    typeof startTime !== "string" ||
    !isValidTime(startTime) ||
    typeof endTime !== "string" ||
    !isValidTime(endTime) ||
    startTime > endTime ||
    (type === "TEMPORARY" && startDate !== endDate)
  )
    throw invalid();
  if (data.recipient === "guardian-self")
    return { bindingId, recipient: data.recipient, type, startDate, endDate, startTime, endTime };
  const current = shanghaiParts(now);
  const delegateName = typeof data.delegateName === "string" ? data.delegateName.trim() : "";
  const delegateRelation = typeof data.delegateRelation === "string" ? data.delegateRelation.trim() : "";
  if (
    type !== "TEMPORARY" || startTime >= endTime || startDate < current.date ||
    (startDate === current.date && endTime < current.time) ||
    dateOrdinal(startDate) - dateOrdinal(current.date) > 90 * 86_400_000 ||
    !DELEGATE_NAME.test(delegateName) || !DELEGATE_RELATION.test(delegateRelation)
  ) throw invalid();
  return {
    bindingId, recipient: data.recipient, type, startDate, endDate, startTime, endTime,
    delegateName, delegateRelation,
  };
}

export class PrismaParentPickupService implements ParentPickupOperations {
  public constructor(
    private readonly prisma: PrismaClient,
    private readonly now: () => Date = () => new Date(),
  ) {}

  public async list(context: ParentPickupContext, includeDelegates = true): Promise<ParentPickupProjection> {
    await this.#membershipId(this.prisma, context);
    const relationships = await this.#activeRelationships(this.prisma, context);
    if (relationships.length === 0) return { bindings: [], authorizations: [], records: [] };
    const relationshipIds = relationships.map(({ id }) => id);
    const recipients = includeDelegates ? {} : { authorizedPartyRef: { not: "DELEGATE" as const } };
    const authorizations = await this.prisma.pickupAuthorization.findMany({
      where: {
        ...authorizationWhere(context),
        ...recipients,
        guardianRelationshipId: { in: relationshipIds },
      },
      include: authorizationInclude,
      orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
    });
    const records = await this.prisma.pickupRecord.findMany({
      where: {
        tenantId: context.tenantId,
        campusId: context.campusId,
        guardianUserId: context.actorId,
        ...recipients,
        guardianRelationshipId: { in: relationshipIds },
        status: "COMPLETED",
      },
      include: { student: { select: { displayRef: true } } },
      orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
      take: 100,
    });
    const now = this.now();
    const views = authorizations.map((row) => authorizationView(row, now));
    const delegates = new Map(views.filter((row) => row.recipient === "delegate")
      .map((row) => [row.id, row.recipientLabel]));
    return {
      bindings: relationships.map((row) => ({
        id: row.id,
        version: row.version,
        studentId: row.student.id,
        studentLabel: row.student.displayRef,
        classLabel: row.student.classRef,
        status: "APPROVED",
        ...(verifiedName(row) ? { recipientLabel: verifiedName(row)! } : {}),
      })),
      authorizations: views,
      records: records.map((row) => ({
        id: row.id,
        date: dateOnly(row.serviceDate),
        time: shanghaiParts(row.occurredAt).time,
        studentId: row.studentId,
        studentLabel: row.student.displayRef,
        recipient: row.authorizedPartyRef === "GUARDIAN_SELF" ? "已核准监护人本人"
          : row.authorizedPartyRef === "DELEGATE" ? delegates.get(row.authorizationId) ?? "临时代接（需重新核实）"
          : "历史示例",
        status: row.status,
      })),
    };
  }

  public async create(
    context: ParentPickupContext,
    value: unknown,
  ): Promise<ParentPickupAuthorizationView> {
    const input = operationInput(value, this.now());
    return this.#transaction(async (database) => {
      const membershipId = await this.#membershipId(database, context);
      const relationship = (await this.#activeRelationships(database, context)).find(
        (row) => row.id === input.bindingId,
      );
      if (!relationship) throw notFound();
      if (!verifiedName(relationship)) throw conflict();
      const row = await database.pickupAuthorization.create({
        data: {
          tenantId: context.tenantId,
          campusId: context.campusId,
          studentId: relationship.student.id,
          guardianRelationshipId: relationship.id,
          guardianUserId: context.actorId,
          authorizedPartyRef: input.recipient === "delegate" ? "DELEGATE" : "GUARDIAN_SELF",
          ...(input.recipient === "delegate"
            ? { delegateName: input.delegateName, delegateRelation: input.delegateRelation }
            : {}),
          type: input.type,
          startDate: new Date(`${input.startDate}T00:00:00.000Z`),
          endDate: new Date(`${input.endDate}T00:00:00.000Z`),
          startTime: input.startTime,
          endTime: input.endTime,
          status: "DRAFT",
          createdByMembershipId: membershipId,
          updatedByMembershipId: membershipId,
        },
        include: authorizationInclude,
      });
      return authorizationView(row, this.now());
    });
  }

  public async activate(context: ParentPickupContext, authorizationId: string, value: unknown) {
    const expected = expectedVersion(exactBody(value, ["version"]).version);
    return this.#transaction(async (database) => {
      const membershipId = await this.#membershipId(database, context);
      const current = await this.#ownedAuthorization(database, context, authorizationId);
      if (current.version !== expected || current.status !== "DRAFT" || !recipientName(current)) throw conflict();
      const clock = shanghaiParts(this.now());
      if (
        dateOnly(current.endDate) < clock.date ||
        (current.authorizedPartyRef === "DELEGATE" && dateOnly(current.endDate) === clock.date && current.endTime < clock.time)
      ) throw conflict();
      const updated = await database.pickupAuthorization.updateMany({
        where: {
          id: authorizationId,
          ...authorizationWhere(context),
          status: "DRAFT",
          version: expected,
        },
        data: {
          status: "ACTIVE",
          version: { increment: 1 },
          updatedByMembershipId: membershipId,
          updatedAt: this.now(),
        },
      });
      if (updated.count !== 1) throw conflict();
      return authorizationView(
        await this.#ownedAuthorization(database, context, authorizationId),
        this.now(),
      );
    });
  }

  public async revoke(context: ParentPickupContext, authorizationId: string, value: unknown) {
    const expected = expectedVersion(exactBody(value, ["version"]).version);
    return this.#transaction(async (database) => {
      const membershipId = await this.#membershipId(database, context);
      const current = await this.#ownedAuthorization(database, context, authorizationId);
      if (current.version !== expected || current.status !== "ACTIVE") throw conflict();
      const updated = await database.pickupAuthorization.updateMany({
        where: {
          id: authorizationId,
          ...authorizationWhere(context),
          status: "ACTIVE",
          version: expected,
        },
        data: {
          status: "REVOKED",
          version: { increment: 1 },
          updatedByMembershipId: membershipId,
          updatedAt: this.now(),
        },
      });
      if (updated.count !== 1) throw conflict();
      await database.pickupCredential.updateMany({
        where: {
          tenantId: context.tenantId,
          campusId: context.campusId,
          authorizationId,
          consumedAt: null,
          invalidatedAt: null,
        },
        data: { invalidatedAt: this.now() },
      });
      return authorizationView(
        await this.#ownedAuthorization(database, context, authorizationId),
        this.now(),
      );
    });
  }

  public async issueSelfCredential(context: ParentPickupContext, value: unknown) {
    const { bindingId } = exactBody(value, ["bindingId"]);
    if (!validUuid(bindingId)) throw invalid();
    return this.#transaction(async (database) => {
      const membershipId = await this.#membershipId(database, context);
      const relationship = await database.guardianRelationship.findFirst({
        where: { ...relationshipWhere(context), id: bindingId },
        include: relationshipInclude,
      });
      if (!relationship) throw notFound();
      if (!verifiedName(relationship)) throw conflict();

      const now = this.now();
      const current = shanghaiParts(now);
      const day = new Date(`${current.date}T00:00:00.000Z`);
      const scope = {
        tenantId: context.tenantId,
        campusId: context.campusId,
        guardianUserId: context.actorId,
        guardianRelationshipId: bindingId,
        studentId: relationship.student.id,
        authorizedPartyRef: "GUARDIAN_SELF",
        type: "TEMPORARY",
        startDate: day,
        endDate: day,
        endTime: "23:59",
        status: "ACTIVE",
      } as const;
      // A refresh rotates only the secret, reusing the approved binding's same-day authorization.
      const authorization = await database.pickupAuthorization.findFirst({
        where: { ...scope, startTime: { lte: current.time } },
        include: authorizationInclude,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      }) ?? await database.pickupAuthorization.create({
        data: {
          ...scope,
          startTime: current.time,
          createdByMembershipId: membershipId,
          updatedByMembershipId: membershipId,
        },
        include: authorizationInclude,
      });
      return this.#issue(database, context, membershipId, authorization, now);
    });
  }

  public async issueCredential(
    context: ParentPickupContext,
    authorizationId: string,
    value: unknown,
  ) {
    const version = expectedVersion(exactBody(value, ["version"]).version);
    return this.#transaction(async (database) => {
      const membershipId = await this.#membershipId(database, context);
      const authorization = await this.#ownedAuthorization(database, context, authorizationId);
      if (authorization.version !== version) throw conflict();
      return this.#issue(database, context, membershipId, authorization, this.now());
    });
  }

  async #issue(
    database: Prisma.TransactionClient,
    context: ParentPickupContext,
    membershipId: string,
    authorization: AuthorizationRow,
    now: Date,
  ) {
    if (!validNow(authorization, now)) throw conflict();
    const { tenantId, campusId } = context;
    // Rotate legacy parent credentials too. Each named delegate remains independent.
    const scope = authorization.authorizedPartyRef === "GUARDIAN_SELF"
      ? {
          authorization: { is: {
            tenantId,
            campusId,
            guardianUserId: context.actorId,
            guardianRelationshipId: authorization.guardianRelationshipId,
            studentId: authorization.studentId,
            authorizedPartyRef: "GUARDIAN_SELF" as const,
          } },
        }
      : { authorizationId: authorization.id };
    await database.pickupCredential.updateMany({
      where: { tenantId, campusId, ...scope, consumedAt: null, invalidatedAt: null },
      data: { invalidatedAt: now },
    });

    const credential = randomBytes(32).toString("base64url");
    const end = Date.parse(dateOnly(authorization.endDate) + "T" + authorization.endTime + ":00+08:00");
    const expiresAt = new Date(Math.min(now.getTime() + CREDENTIAL_TTL_MS, end + 60_000));
    await database.pickupCredential.create({
      data: {
        tenantId,
        campusId,
        authorizationId: authorization.id,
        authorizationVersion: authorization.version,
        credentialHash: credentialDigest(credential),
        issuedByMembershipId: membershipId,
        expiresAt,
      },
    });
    return {
      authorizationId: authorization.id,
      authorizationVersion: authorization.version,
      credential,
      expiresAt: expiresAt.toISOString(),
    };
  }

  public async staffRecords(context: ParentPickupContext) {
    const checkedByMembershipId = await this.#staffMembershipId(this.prisma, context);
    const rows = await this.prisma.pickupRecord.findMany({
      where: {
        tenantId: context.tenantId, campusId: context.campusId, checkedByMembershipId,
        status: "COMPLETED", student: { is: { status: "ACTIVE" } },
      },
      select: {
        occurredAt: true, authorizedPartyRef: true,
        student: { select: { displayRef: true, classRef: true } },
      },
      orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
      take: 20,
    });
    return rows.map(row => ({
      studentLabel: row.student.displayRef,
      classLabel: row.student.classRef,
      occurredAt: row.occurredAt.toISOString(),
      kind: row.authorizedPartyRef === "GUARDIAN_SELF" ? "self" as const
        : row.authorizedPartyRef === "DELEGATE" ? "delegate" as const : "other" as const,
    }));
  }

  public async previewCredential(context: ParentPickupContext, value: unknown) {
    const credential = pickupCredential(value);
    await this.#staffMembershipId(this.prisma, context);
    const candidate = await this.#credentialForStaff(this.prisma, context, credential, this.now());
    return {
      studentLabel: candidate.credential.authorization.student.displayRef,
      classLabel: candidate.credential.authorization.student.classRef,
      recipientLabel: recipientName(candidate.credential.authorization)!,
      expiresAt: candidate.credential.expiresAt.toISOString(),
    };
  }

  public async confirmCredential(context: ParentPickupContext, value: unknown) {
    const { credential } = confirmationInput(value);
    return this.#transaction(async (database) => {
      const checkedByMembershipId = await this.#staffMembershipId(database, context);
      const now = this.now();
      const candidate = await this.#credentialForStaff(database, context, credential, now);
      const { credential: storedCredential, attendance } = candidate;
      const consumed = await database.pickupCredential.updateMany({
        where: {
          id: storedCredential.id,
          tenantId: context.tenantId,
          campusId: context.campusId,
          credentialHash: credentialDigest(credential),
          consumedAt: null,
          invalidatedAt: null,
          expiresAt: { gt: now },
        },
        data: { consumedAt: now },
      });
      if (consumed.count !== 1) throw conflict();

      const currentTime = shanghaiParts(now).time;
      const leaveOverlap = await hasLeaveConflict(database, attendance, attendance.arrivalTime, currentTime);
      const updatedAttendance = await database.attendanceRecord.updateMany({
        where: {
          tenantId: context.tenantId,
          campusId: context.campusId,
          id: attendance.id,
          studentId: attendance.studentId,
          serviceDate: attendance.serviceDate,
          status: "ARRIVED",
          arrivalTime: attendance.arrivalTime,
          version: attendance.version,
          corrections: { none: { status: "PENDING" } },
          pickupRecords: { none: {} },
        },
        data: {
          status: "DEPARTED",
          departureTime: currentTime,
          leaveOverlap,
          version: { increment: 1 },
          updatedByMembershipId: checkedByMembershipId,
          updatedAt: now,
        },
      });
      if (updatedAttendance.count !== 1) throw conflict();

      await database.attendanceRecordRevision.create({
        data: {
          tenantId: context.tenantId,
          campusId: context.campusId,
          attendanceRecordId: attendance.id,
          version: attendance.version + 1,
          status: "DEPARTED",
          arrivalTime: attendance.arrivalTime,
          departureTime: currentTime,
          leaveOverlap,
          corrected: attendance.corrected,
          action: "DEPARTED",
          updatedByMembershipId: checkedByMembershipId,
          updatedAt: now,
        },
      });
      const record = await database.pickupRecord.create({
        data: {
          tenantId: context.tenantId,
          campusId: context.campusId,
          authorizationId: storedCredential.authorization.id,
          authorizationVersion: storedCredential.authorizationVersion,
          guardianRelationshipId: storedCredential.authorization.guardianRelationshipId,
          guardianUserId: storedCredential.authorization.guardianUserId,
          studentId: storedCredential.authorization.studentId,
          attendanceRecordId: attendance.id,
          attendanceVersion: attendance.version + 1,
          authorizedPartyRef: storedCredential.authorization.authorizedPartyRef,
          serviceDate: attendance.serviceDate,
          status: "COMPLETED",
          studentChecked: true,
          recipientChecked: true,
          authorizationChecked: true,
          checkedByMembershipId,
          occurredAt: now,
        },
      });
      return { id: record.id, status: "COMPLETED" as const };
    });
  }

  async #membershipId(database: Database, context: ParentPickupContext): Promise<string> {
    if (
      !validUuid(context.actorId) ||
      !validUuid(context.tenantId) ||
      !validUuid(context.campusId) ||
      !context.capabilities.includes("binding:read") ||
      !context.capabilities.includes("binding:apply")
    )
      throw forbidden();
    const memberships = await database.membershipCampus.findMany({
      where: {
        tenantId: context.tenantId,
        campusId: context.campusId,
        campus: { is: { status: "ACTIVE", tenant: { is: { status: "ACTIVE" } } } },
        membership: {
          is: {
            userId: context.actorId,
            status: "ACTIVE",
            user: { is: { status: "ACTIVE" } },
          },
        },
      },
      select: { membershipId: true },
      take: 2,
    });
    if (memberships.length !== 1) throw forbidden();
    return memberships[0]!.membershipId;
  }

  async #staffMembershipId(database: Database, context: ParentPickupContext): Promise<string> {
    if (
      !validUuid(context.actorId) ||
      !validUuid(context.tenantId) ||
      !validUuid(context.campusId) ||
      !context.capabilities.includes("attendance:write")
    )
      throw forbidden();
    const memberships = await database.membershipCampus.findMany({
      where: {
        tenantId: context.tenantId,
        campusId: context.campusId,
        campus: { is: { status: "ACTIVE", tenant: { is: { status: "ACTIVE" } } } },
        membership: {
          is: {
            userId: context.actorId,
            status: "ACTIVE",
            user: { is: { status: "ACTIVE" } },
          },
        },
      },
      select: { membershipId: true },
      take: 2,
    });
    if (memberships.length !== 1) throw forbidden();
    return memberships[0]!.membershipId;
  }

  async #activeRelationships(
    database: Database,
    context: ParentPickupContext,
  ): Promise<RelationshipRow[]> {
    return database.guardianRelationship.findMany({
      where: relationshipWhere(context),
      include: relationshipInclude,
      orderBy: [{ student: { classRef: "asc" } }, { student: { displayRef: "asc" } }],
    });
  }

  async #ownedAuthorization(
    database: Database,
    context: ParentPickupContext,
    authorizationId: string,
  ): Promise<AuthorizationRow> {
    if (!validUuid(authorizationId)) throw invalid();
    const row = await database.pickupAuthorization.findFirst({
      where: { id: authorizationId, ...authorizationWhere(context) },
      include: authorizationInclude,
    });
    if (!row) throw notFound();
    return row;
  }

  async #credentialForStaff(
    database: Database,
    context: ParentPickupContext,
    credential: string,
    now: Date,
  ): Promise<{
    readonly credential: PickupCredentialRow;
    readonly attendance: Prisma.AttendanceRecordGetPayload<object>;
  }> {
    const stored = await database.pickupCredential.findFirst({
      where: {
        tenantId: context.tenantId,
        campusId: context.campusId,
        credentialHash: credentialDigest(credential),
      },
      include: credentialInclude,
    });
    if (!stored) throw conflict();
    const authorization = stored.authorization;
    const access = await resolveCampusClassAccess(database, context);
    if (!access || !matchesCampusClass(access, authorization.student.classRef)) throw notFound();
    if (stored.consumedAt) throw new ParentPickupFailure("PICKUP_CREDENTIAL_USED", 409);
    if (stored.invalidatedAt) throw new ParentPickupFailure("PICKUP_CREDENTIAL_REPLACED", 409);
    if (stored.expiresAt <= now) throw new ParentPickupFailure("PICKUP_CREDENTIAL_EXPIRED", 409);
    const issuer = stored.issuedBy.membership;
    if (
      issuer.status !== "ACTIVE" || issuer.userId !== authorization.guardianUserId ||
      stored.authorizationVersion !== authorization.version || !validNow(authorization, now)
    )
      throw conflict();

    const relationship = await database.guardianRelationship.findFirst({
      where: {
        tenantId: context.tenantId,
        campusId: context.campusId,
        id: authorization.guardianRelationshipId,
        studentId: authorization.studentId,
        guardianUserId: authorization.guardianUserId,
        ...relationIsCurrent(),
        campus: { is: { status: "ACTIVE", tenant: { is: { status: "ACTIVE" } } } },
        guardian: { is: { status: "ACTIVE" } },
        student: { is: { status: "ACTIVE" } },
      },
      select: { id: true },
    });
    if (!relationship) throw conflict();

    const current = shanghaiParts(now);
    const serviceDate = new Date(`${current.date}T00:00:00.000Z`);
    const attendance = await database.attendanceRecord.findFirst({
      where: {
        tenantId: context.tenantId,
        campusId: context.campusId,
        studentId: authorization.studentId,
        serviceDate,
      },
      include: { corrections: { where: { status: "PENDING" }, select: { id: true }, take: 1 } },
    });
    if (attendance?.status === "DEPARTED") throw new ParentPickupFailure("PICKUP_ALREADY_DEPARTED", 409);
    if (attendance?.corrections.length) throw new ParentPickupFailure("PICKUP_ATTENDANCE_PENDING", 409);
    if (!attendance || attendance.status !== "ARRIVED" || !isValidTime(attendance.arrivalTime))
      throw new ParentPickupFailure("PICKUP_NOT_ARRIVED", 409);
    if (!canDepart(attendance.arrivalTime, current.time)) throw new ParentPickupFailure("PICKUP_ARRIVAL_TIME", 409);
    const pickupRecord = await database.pickupRecord.findFirst({
      where: {
        tenantId: context.tenantId,
        campusId: context.campusId,
        studentId: authorization.studentId,
        serviceDate,
      },
      select: { id: true },
    });
    if (pickupRecord) throw new ParentPickupFailure("PICKUP_ALREADY_DEPARTED", 409);
    return { credential: stored, attendance };
  }

  #transaction<T>(operation: (database: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return this.prisma
      .$transaction(operation, { isolationLevel: "Serializable" })
      .catch((error: unknown) => {
        if (knownDbConflict(error)) throw conflict();
        throw error;
      });
  }
}
