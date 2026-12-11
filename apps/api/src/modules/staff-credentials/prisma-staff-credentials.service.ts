import { STAFF_CREDENTIAL_IMAGE_BYTES } from "@student-care/contracts";
import { readOnlyBusinessSnapshot } from "../../nest/licensed-database.js";
import { randomUUID } from "node:crypto";
import {
  parseStaffCredentialCreate,
  parseStaffCredentialEdit,
  parseStaffCredentialProjection,
  credentialExpiry,
  type StaffCredentialProjection,
  type StaffCredentialRow,
  type StaffCredentialRevision,
} from "@student-care/contracts";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import { resolveCampusClassAccess } from "../access/campus-class-access.js";
import { inspectCampusMedia, type PrivateCampusMedia } from "../campus-content/private-media.js";
export const STAFF_CREDENTIALS_OPERATIONS = Symbol("STAFF_CREDENTIALS_OPERATIONS");
export type StaffCredentialsContext = {
  tenantId: string;
  campusId: string;
  actorId: string;
  capabilities: readonly string[];
};
export type StaffCredentialsOperations = Pick<
  PrismaStaffCredentialsService,
  "list" | "create" | "edit"
> & Partial<Pick<PrismaStaffCredentialsService, "savePhoto" | "readPhoto" | "voidCredential">>;
export { STAFF_CREDENTIAL_IMAGE_BYTES };
export const STAFF_CREDENTIAL_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
type CredentialPhoto = { mime: string; bytes: Buffer };
type Db = Prisma.TransactionClient;
type Row = Omit<StaffCredentialRow, "history" | "expiryStatus" | "updatedAt"> & { updatedAt: Date };
type Revision = Omit<StaffCredentialRevision, "updatedAt"> & {
  credentialId: string;
  updatedAt: Date;
};
function fail(statusCode: 400 | 403 | 404 | 409 | 503, code: string): never {
  throw Object.assign(new Error(code), { statusCode, code });
}
function adapterConflict(v: unknown): boolean {
  return (
    typeof v === "object" &&
    v !== null &&
    "cause" in v &&
    typeof v.cause === "object" &&
    v.cause !== null &&
    "kind" in v.cause &&
    ["TransactionWriteConflict", "UniqueConstraintViolation"].includes(String(v.cause.kind))
  );
}
const uuid = (v: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(v);
async function access(db: Db, c: StaffCredentialsContext) {
  const m = await resolveCampusClassAccess(db, c);
  if (!m?.allClasses || !c.capabilities.includes("memberships:manage"))
    fail(403, "FORBIDDEN_SCOPE");
  return m.membershipId;
}
async function subject(db: Db, c: StaffCredentialsContext, id: string) {
  const s = await db.membershipCampus.findFirst({
    where: {
      tenantId: c.tenantId,
      campusId: c.campusId,
      membershipId: id,
      membership: {
        status: "ACTIVE",
        role: { in: ["STAFF", "INSTITUTION_ADMIN"] },
        user: { status: "ACTIVE" },
      },
    },
    select: { membershipId: true },
  });
  if (!s) fail(403, "FORBIDDEN_SCOPE");
}
async function recordEvent(
  db: Db,
  c: StaffCredentialsContext,
  id: string,
  actor: string,
  action: string,
) {
  await db.$executeRaw`INSERT INTO staff_credential_events(tenant_id,campus_id,credential_id,actor_membership_id,version,action,issue_date,expiry_date,responsible_role,updated_at) SELECT tenant_id,campus_id,id,${actor}::uuid,version,${action},issue_date,expiry_date,responsible_role,updated_at FROM staff_credentials WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${id}::uuid`;
}
export class PrismaStaffCredentialsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly now: () => number = Date.now,
    private readonly photos?: PrivateCampusMedia,
  ) {}
  private async write<T>(fn: (db: Db) => Promise<T>) {
    try {
      return await this.prisma.$transaction(fn, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (
        (error instanceof Error && error.name === "DriverAdapterError" && adapterConflict(error)) ||
        (error instanceof Prisma.PrismaClientKnownRequestError &&
          (["P2034", "P2002"].includes(error.code) ||
            (error.code === "P2010" &&
              (["40001", "40P01", "23505"].includes(String(error.meta?.code)) ||
                adapterConflict(error.meta?.driverAdapterError)))))
      )
        fail(409, "CONFLICT_STATE");
      throw error;
    }
  }
  private async projection(db: Db, c: StaffCredentialsContext): Promise<StaffCredentialProjection> {
    const asOf = new Date(this.now() + 8 * 3600000).toISOString().slice(0, 10);
    const staff = await db.$queryRaw<
      StaffCredentialProjection["staff"]
    >`SELECT m.id,coalesce(a.display_name,'老师') AS label,CASE WHEN m.status='ACTIVE' AND u.status='ACTIVE' AND m.role IN ('STAFF','INSTITUTION_ADMIN') THEN 'ACTIVE' ELSE 'INACTIVE' END AS status FROM membership_campuses mc JOIN memberships m ON m.tenant_id=mc.tenant_id AND m.id=mc.membership_id JOIN users u ON u.id=m.user_id LEFT JOIN invite_auth_accounts a ON a.user_id=u.id WHERE mc.tenant_id=${c.tenantId}::uuid AND mc.campus_id=${c.campusId}::uuid AND (m.role IN ('STAFF','INSTITUTION_ADMIN') OR EXISTS(SELECT 1 FROM staff_credentials k WHERE k.tenant_id=mc.tenant_id AND k.campus_id=mc.campus_id AND k.staff_membership_id=m.id)) ORDER BY label,m.id LIMIT 1001`;
    const rows = await db.$queryRaw<
      Row[]
    >`SELECT k.id,k.version,k.staff_membership_id AS "staffId",coalesce(a.display_name,'老师') AS "staffLabel",k.category,to_char(k.issue_date,'YYYY-MM-DD') AS "issueDate",to_char(k.expiry_date,'YYYY-MM-DD') AS "expiryDate",k.responsible_role AS "responsibleRole",k.updated_at AS "updatedAt" FROM staff_credentials k JOIN memberships m ON m.tenant_id=k.tenant_id AND m.id=k.staff_membership_id LEFT JOIN invite_auth_accounts a ON a.user_id=m.user_id WHERE k.tenant_id=${c.tenantId}::uuid AND k.campus_id=${c.campusId}::uuid AND k.voided_at IS NULL ORDER BY k.updated_at DESC,k.id LIMIT 1001`;
    const events = await db.$queryRaw<
      Revision[]
    >`SELECT e.credential_id AS "credentialId",e.version,e.action,to_char(e.issue_date,'YYYY-MM-DD') AS "issueDate",to_char(e.expiry_date,'YYYY-MM-DD') AS "expiryDate",e.responsible_role AS "responsibleRole",e.updated_at AS "updatedAt",coalesce(a.display_name,'管理员') AS "byLabel" FROM staff_credential_events e JOIN memberships m ON m.tenant_id=e.tenant_id AND m.id=e.actor_membership_id LEFT JOIN invite_auth_accounts a ON a.user_id=m.user_id WHERE e.tenant_id=${c.tenantId}::uuid AND e.campus_id=${c.campusId}::uuid AND EXISTS (SELECT FROM staff_credentials k
        WHERE (k.tenant_id,k.campus_id,k.id)=(e.tenant_id,e.campus_id,e.credential_id) AND k.voided_at IS NULL) ORDER BY e.credential_id,e.version LIMIT 10001`;
    if (staff.length > 1000 || rows.length > 1000 || events.length > 10000)
      fail(400, "SCOPE_TOO_LARGE");
    const histories = new Map<string, StaffCredentialRevision[]>();
    for (const e of events) {
      const { credentialId, updatedAt, ...rest } = e;
      const history = histories.get(credentialId) ?? [];
      history.push({ ...rest, updatedAt: updatedAt.toISOString() });
      histories.set(credentialId, history);
    }
    const result = parseStaffCredentialProjection({
      asOf,
      staff,
      records: rows.map((r) => ({
        ...r,
        updatedAt: r.updatedAt.toISOString(),
        expiryStatus: credentialExpiry(r.expiryDate, asOf),
        history: histories.get(r.id) ?? [],
      })),
    });
    if (!result) throw new Error("STAFF_CREDENTIAL_PROJECTION_INVALID");
    return result;
  }
  private async putPhoto(db: Db, c: StaffCredentialsContext, id: string, actor: string, version: number, { mime, bytes }: CredentialPhoto) {
    const crypto = this.photos;
    if (!crypto) fail(503, "PHOTOS_UNAVAILABLE");
    if (!(STAFF_CREDENTIAL_IMAGE_TYPES as readonly string[]).includes(mime) || bytes.byteLength > STAFF_CREDENTIAL_IMAGE_BYTES)
      fail(400, "VALIDATION_FAILED");
    let checksum: string;
    try { checksum = inspectCampusMedia(mime, bytes, STAFF_CREDENTIAL_IMAGE_BYTES).checksum; }
    catch { fail(400, "VALIDATION_FAILED"); }
    const fileId = randomUUID();
    const encrypted = crypto.seal(bytes, { ...c, fileId }, checksum);
    await db.$executeRaw`INSERT INTO staff_credential_photos
      (tenant_id,campus_id,credential_id,file_id,mime,size_bytes,checksum,encrypted_payload,credential_version,updated_by_membership_id)
      VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${id}::uuid,${fileId}::uuid,${mime},${bytes.byteLength},${checksum},${encrypted},${version},${actor}::uuid)
      ON CONFLICT(tenant_id,campus_id,credential_id) DO UPDATE SET file_id=EXCLUDED.file_id,mime=EXCLUDED.mime,
        size_bytes=EXCLUDED.size_bytes,checksum=EXCLUDED.checksum,encrypted_payload=EXCLUDED.encrypted_payload,
        credential_version=EXCLUDED.credential_version,updated_by_membership_id=EXCLUDED.updated_by_membership_id,updated_at=now()`;
  }

  async savePhoto(c: StaffCredentialsContext, id: string, version: number, mime: string, bytes: Buffer) {
    if (!uuid(id) || !Number.isSafeInteger(version) || version < 1 || version >= 2147483647)
      fail(400, "VALIDATION_FAILED");
    return this.write(async (db) => {
      const actor = await access(db, c);
      const [row] = await db.$queryRaw<{ staff_id: string; version: number }[]>`SELECT staff_membership_id AS staff_id,version
        FROM staff_credentials WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${id}::uuid AND voided_at IS NULL FOR UPDATE`;
      if (!row) fail(404, "NOT_FOUND_SCOPED");
      if (row.version !== version) fail(409, "CONFLICT_STATE");
      await subject(db, c, row.staff_id);
      await this.putPhoto(db, c, id, actor, version + 1, { mime, bytes });
      await db.$executeRaw`UPDATE staff_credentials SET version=version+1,updated_by_membership_id=${actor}::uuid,updated_at=now()
        WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${id}::uuid`;
      await recordEvent(db, c, id, actor, "UPDATED");
      return this.projection(db, c);
    });
  }

  async readPhoto(c: StaffCredentialsContext, id: string) {
    const crypto = this.photos;
    if (!crypto) fail(503, "PHOTOS_UNAVAILABLE");
    if (!uuid(id)) fail(400, "VALIDATION_FAILED");
    return this.prisma.$transaction(async (db) => {
      await access(db, c);
      const [photo] = await db.$queryRaw<{ file_id: string; mime: string; checksum: string; encrypted_payload: Uint8Array }[]>`SELECT file_id,mime,checksum,encrypted_payload
        FROM staff_credential_photos photo WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND credential_id=${id}::uuid
          AND EXISTS(SELECT FROM staff_credentials k WHERE (k.tenant_id,k.campus_id,k.id)=(photo.tenant_id,photo.campus_id,photo.credential_id) AND k.voided_at IS NULL)`;
      if (!photo) fail(404, "NOT_FOUND_SCOPED");
      return { mime: photo.mime, bytes: crypto.open(photo.encrypted_payload, { ...c, fileId: photo.file_id }, photo.checksum) };
    }, { isolationLevel: "RepeatableRead" });
  }

  async list(c: StaffCredentialsContext): Promise<StaffCredentialProjection> {
    return readOnlyBusinessSnapshot(this.prisma,
      async (db) => {
        await access(db, c);
        return this.projection(db, c);
      },
    );
  }
  async create(c: StaffCredentialsContext, raw: unknown, photo?: CredentialPhoto): Promise<StaffCredentialProjection> {
    const input = parseStaffCredentialCreate(raw);
    if (!input) fail(400, "VALIDATION_FAILED");
    return this.write(async (db) => {
      const actor = await access(db, c);
      await subject(db, c, input.staffId);
      const id = randomUUID();
      await db.$executeRaw`INSERT INTO staff_credentials(tenant_id,campus_id,id,staff_membership_id,category,issue_date,expiry_date,responsible_role,created_by_membership_id,updated_by_membership_id) VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${id}::uuid,${input.staffId}::uuid,${input.category},${input.issueDate}::date,${input.expiryDate}::date,${input.responsibleRole},${actor}::uuid,${actor}::uuid)`;
      await recordEvent(db, c, id, actor, "CREATED");
      if (photo) {
        await this.putPhoto(db, c, id, actor, 2, photo);
        await db.$executeRaw`UPDATE staff_credentials SET version=2 WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${id}::uuid`;
        await recordEvent(db, c, id, actor, "UPDATED");
      }
      return this.projection(db, c);
    });
  }
  async voidCredential(c: StaffCredentialsContext, id: string, version: number) {
    if (!uuid(id) || !Number.isSafeInteger(version) || version < 1 || version >= 2147483647)
      fail(400, "VALIDATION_FAILED");
    return this.write(async db => {
      const actor = await access(db, c);
      const changed = await db.$executeRaw`UPDATE public.staff_credentials SET voided_at=now(),version=version+1,
        updated_at=now(),updated_by_membership_id=${actor}::uuid
        WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${id}::uuid
          AND voided_at IS NULL AND version=${version}`;
      if (changed !== 1) fail(409, "CONFLICT_STATE");
      await recordEvent(db, c, id, actor, "VOIDED");
      return this.projection(db, c);
    });
  }
  async edit(
    c: StaffCredentialsContext,
    id: string,
    raw: unknown,
  ): Promise<StaffCredentialProjection> {
    const input = parseStaffCredentialEdit(raw);
    if (!input || !uuid(id)) fail(400, "VALIDATION_FAILED");
    return this.write(async (db) => {
      const actor = await access(db, c);
      const rows = await db.$queryRaw<
        { staffId: string; version: number }[]
      >`SELECT staff_membership_id AS "staffId",version FROM staff_credentials WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${id}::uuid AND voided_at IS NULL`;
      if (!rows.length) fail(404, "NOT_FOUND_SCOPED");
      const row = rows[0]!;
      await subject(db, c, row.staffId);
      if (row.version !== input.version) fail(409, "CONFLICT_STATE");
      const count =
        await db.$executeRaw`UPDATE staff_credentials SET issue_date=${input.issueDate}::date,expiry_date=${input.expiryDate}::date,responsible_role=${input.responsibleRole},version=version+1,updated_by_membership_id=${actor}::uuid,updated_at=now() WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${id}::uuid AND version=${input.version}`;
      if (count !== 1) fail(409, "CONFLICT_STATE");
      await recordEvent(db, c, id, actor, "UPDATED");
      return this.projection(db, c);
    });
  }
}
