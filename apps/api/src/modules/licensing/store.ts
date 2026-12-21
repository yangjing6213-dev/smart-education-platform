import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  ORGANIZATION_LOGO_ASSET_PATH,
  ORGANIZATION_LOGO_MAX_BYTES,
  ORGANIZATION_LOGO_MIME,
  organizationLogoFileMime,
  type OrganizationLogoMime,
} from "@student-care/contracts";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import { createInvitePasswordHash } from "../../nest/invite-auth.service.js";
import { inspectCampusMedia } from "../campus-content/private-media.js";
import {
  LicensingError,
  type EffectiveState,
  type LicenseFeature,
  type LicenseStatus,
  type MemberStatus,
  type OrganizationBrand,
} from "./types.js";

type Tx = Prisma.TransactionClient;
type Reader = Pick<
  Tx,
  | "$queryRaw"
  | "organizationLicense"
  | "tenant"
  | "membership"
  | "organizationAuthorizationEvent"
  | "licensingPlatformOwner"
  | "campus"
>;
type Row = Prisma.OrganizationLicenseGetPayload<{
  include: {
    tenant: {
      select: {
        id: true;
        name: true;
        slug: true;
        status: true;
        campuses: { select: { publicProfileRef: true } };
      };
    };
  };
}>;
type Body = Record<string, unknown>;
type Issued = { id: string; code?: string; token?: string; replayed?: true };
const DAY = 86_400_000;
const ALL_FEATURES: LicenseFeature[] = ["core", "fees", "attendance"];
const PERMITTED_ASSETS = [
  "/icon.png",
  "/assets/welcome-logo.png",
  "/assets/tongxin-logo.png",
  "/assets/admin-brand-logo.png",
  "/assets/childcare-hero.avif",
  "/assets/banner-home.png",
  "/assets/banner-contact.png",
  "/assets/banner-institution.png",
  "/assets/classroom-learning.avif",
  "/assets/playroom-discovery.avif",
];
const details = {
  tenant: {
    select: {
      id: true,
      name: true,
      slug: true,
      status: true,
      campuses: {
        where: { status: "ACTIVE", publicProfileRef: { not: null } },
        orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }],
        take: 1,
        select: { publicProfileRef: true },
      },
    },
  },
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(code: string, status: number, message: string): never {
  throw new LicensingError(code, status, message);
}
function invalid(): never {
  return fail("INVALID_INPUT", 400, "请检查填写的内容。");
}
function forbidden(): never {
  return fail("FORBIDDEN", 403, "当前账号没有这项权限。");
}
function missing(): never {
  return fail("NOT_FOUND", 404, "未找到可访问的记录。");
}
function credentialError(): never {
  return fail("INVALID_CREDENTIAL", 400, "凭证无效、已作废或已过兑换期限。");
}
function invalidState(): never {
  return fail("INVALID_STATE", 409, "机构当前状态不支持这项操作。");
}
function obj(value: unknown): value is Body {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function body(value: unknown, keys: readonly string[]): Body {
  if (!obj(value) || Object.keys(value).some((k) => !keys.includes(k))) return invalid();
  return value;
}
function field(value: unknown, max: number, min = 1): string {
  if (typeof value !== "string") return invalid();
  const text = value.trim();
  if (text.length < min || text.length > max || /\p{Cc}/u.test(text)) return invalid();
  return text;
}
function requestId(b: Body): string {
  const id = field(b.requestId, 100, 8);
  if (!/^[A-Za-z0-9_:-]+$/.test(id) || /TX[IL]-?[a-f0-9]{8}/i.test(id)) return invalid();
  return id;
}
function uuid(value: string): string {
  if (!UUID.test(value)) return missing();
  return value;
}
function digest(s: string): string {
  return createHash("sha256").update(s).digest("hex");
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (obj(value))
    return (
      "{" +
      Object.keys(value)
        .sort()
        .map((k) => JSON.stringify(k) + ":" + canonical(value[k]))
        .join(",") +
      "}"
    );
  return JSON.stringify(value) ?? "null";
}
function json(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}
function features(value: unknown): LicenseFeature[] {
  if (
    !Array.isArray(value) ||
    !value.includes("core") ||
    value.some((item) => !ALL_FEATURES.includes(item)) ||
    new Set(value).size !== value.length
  )
    return invalid();
  return ALL_FEATURES.filter((item) => value.includes(item));
}
function credential(value: unknown, type: "TXL" | "TXI"): string {
  if (typeof value !== "string" || value.length > 80) return credentialError();
  const compact = value.trim().replaceAll("-", "").toUpperCase();
  if (!compact.startsWith(type) || !/^[0-9A-F]{40}$/.test(compact.slice(3)))
    return credentialError();
  return compact;
}
function newSecret(type: "TXL" | "TXI") {
  const hex = randomBytes(20).toString("hex").toUpperCase();
  const plain = type + "-" + hex.match(/.{8}/g)!.join("-");
  return { plain, hash: digest(credential(plain, type)), suffix: hex.slice(-6) };
}
function safeReason(value: unknown) {
  return field(value, 240)
    .replace(/TX[LI](?:-?[a-f0-9]){40}/gi, "[凭证已隐藏]")
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, "[邮箱已隐藏]")
    .replace(/(?<!\d)1[3-9]\d{9}(?!\d)/g, "[号码已隐藏]");
}
function brandData(value: unknown): OrganizationBrand {
  const out: OrganizationBrand = {};
  if (obj(value))
    for (const key of ["name", "logo", "color", "phone", "address", "hero", "shareText"] as const) {
      if (typeof value[key] === "string") out[key] = value[key];
    }
  return out;
}
function publicBrand(value: unknown, available: boolean): OrganizationBrand {
  const brand = brandData(value);
  return available ? brand : brand.phone ? { phone: brand.phone } : {};
}
function dateInput(value: unknown): Date {
  const text = field(value, 40);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(text))
    return invalid();
  const date = new Date(text);
  if (!Number.isFinite(date.getTime())) return invalid();
  return date;
}
async function serverNow(db: Reader): Promise<Date> {
  const [row] = await db.$queryRaw<
    { ms: bigint }[]
  >`SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS ms`;
  return new Date(Number(row!.ms));
}
async function useUtc(tx: Tx) {
  // The PG adapter decodes timestamps in the connection timezone. Scope UTC to this transaction.
  await tx.$queryRaw`SELECT set_config('TimeZone','UTC',true) AS zone`;
}
function state(
  r: { controlState: string; startsAt: Date | null; endsAt: Date | null },
  now: Date,
  tenantState = "ACTIVE",
): EffectiveState {
  if (tenantState !== "ACTIVE" || r.controlState === "REVOKED") return "REVOKED";
  if (r.controlState === "SUSPENDED") return "SUSPENDED";
  if (!r.startsAt || !r.endsAt || r.startsAt > now) return "UNACTIVATED";
  return r.endsAt <= now ? "EXPIRED" : "ACTIVE";
}
function ensureOpen(status: EffectiveState) {
  if (status === "SUSPENDED") fail("ORGANIZATION_SUSPENDED", 403, "机构授权已暂停，请联系产品方。");
  if (status === "REVOKED") fail("ORGANIZATION_REVOKED", 403, "机构授权已撤销，请联系产品方。");
}
async function row(db: Reader, id: string): Promise<Row> {
  const record = await db.organizationLicense.findUnique({
    where: { tenantId: uuid(id) },
    include: details,
  });
  return record ?? missing();
}
function full(r: Row, now: Date, owner = false): LicenseStatus {
  return {
    id: r.tenantId,
    organizationId: r.tenantId,
    slug: r.tenant.slug,
    name: r.tenant.name,
    publicRef: r.tenant.campuses[0]?.publicProfileRef ?? null,
    status: state(r, now, r.tenant.status),
    plan: r.plan,
    features: r.features as LicenseFeature[],
    startsAt: r.startsAt?.toISOString() ?? null,
    endsAt: r.endsAt?.toISOString() ?? null,
    remainingDays: Math.max(0, Math.ceil(((r.endsAt?.getTime() ?? 0) - now.getTime()) / DAY)),
    contact: owner ? r.contact : (process.env.LICENSING_SUPPORT_CONTACT?.trim() ?? ""),
    brand: brandData(r.brand),
    version: r.version,
    generation: r.generation,
  };
}
function snapshot(r: Row, now: Date) {
  const s = full(r, now);
  return {
    status: s.status,
    plan: s.plan,
    features: s.features,
    startsAt: s.startsAt,
    endsAt: s.endsAt,
    generation: s.generation,
    version: s.version,
  };
}
async function lockLicense(tx: Tx, id: string) {
  const rows = await tx.$queryRaw<
    { tenant_id: string }[]
  >`SELECT tenant_id FROM organization_licenses WHERE tenant_id=${uuid(id)}::uuid FOR UPDATE`;
  if (!rows.length) return missing();
}
export async function lockLicenseForBusiness(
  tx: Tx,
  id: string,
  feature: LicenseFeature,
): Promise<void> {
  await useUtc(tx);
  const rows = await tx.$queryRaw<
    { tenant_id: string }[]
  >`SELECT l.tenant_id FROM organization_licenses l JOIN tenants t ON t.id=l.tenant_id
    WHERE l.tenant_id=${uuid(id)}::uuid FOR SHARE OF l,t`;
  if (!rows.length) fail("ORGANIZATION_UNACTIVATED", 403, "机构服务暂不可用，请联系机构管理员。");
  const r = await row(tx, id),
    effective = state(r, await serverNow(tx), r.tenant.status);
  ensureOpen(effective);
  if (effective !== "ACTIVE")
    fail("ORGANIZATION_" + effective, 403, "机构服务暂不可用，请联系机构管理员。");
  if (!r.features.includes(feature)) fail("FEATURE_DISABLED", 403, "当前机构尚未开通此功能。");
}
async function ownerCheck(db: Reader, actor: string) {
  if (!UUID.test(actor)) return false;
  const found = await db.$queryRaw<
    { user_id: string }[]
  >`SELECT p.user_id FROM licensing_platform_owners p JOIN users u ON u.id=p.user_id
    WHERE p.user_id=${actor}::uuid AND u.status='ACTIVE'`;
  return found.length === 1;
}
async function memberRole(db: Reader, actor: string, org: string) {
  if (!UUID.test(actor) || !UUID.test(org)) return forbidden();
  const [member] = await db.$queryRaw<
    { role: string | null }[]
  >`SELECT m.role FROM memberships m JOIN users u ON u.id=m.user_id JOIN tenants t ON t.id=m.tenant_id
    WHERE m.tenant_id=${org}::uuid AND m.user_id=${actor}::uuid AND m.status='ACTIVE' AND u.status='ACTIVE' AND t.status='ACTIVE' FOR SHARE OF m,u,t`;
  if (!member) return forbidden();
  return member.role ?? "MEMBER";
}
type Audit = {
  org: string | null;
  actor: string | null;
  action: string;
  id: string;
  reason?: string;
  before?: unknown;
  after?: unknown;
};
async function audit(tx: Tx, a: Audit) {
  await tx.organizationAuthorizationEvent.create({
    data: {
      id: randomUUID(),
      tenantId: a.org,
      actorId: a.actor,
      action: a.action,
      result: "SUCCESS",
      requestId: a.id,
      ...(a.reason ? { reason: a.reason } : {}),
      ...(a.before ? { beforeState: json(a.before) } : {}),
      ...(a.after ? { afterState: json(a.after) } : {}),
    },
  });
}
type Command = {
  actor: string | null;
  org: string | null;
  action: string;
  id: string;
  input: Body;
  access: "owner" | "admin" | "invite";
  anonymousKey?: string;
  secret?: boolean;
};
export class LicensingStore {
  constructor(private readonly db: PrismaClient) {}
  private read<T>(run: (tx: Tx) => Promise<T>): Promise<T> {
    return this.db.$transaction(async (tx) => {
      await useUtc(tx);
      return run(tx);
    });
  }

  isOwner(actor: string) {
    return ownerCheck(this.db, actor);
  }
  async listMemberships(actor: string) {
    if (!UUID.test(actor)) return [];
    const members = await this.db.membership.findMany({
      where: {
        userId: actor,
        status: "ACTIVE",
        user: { status: "ACTIVE" },
        tenant: { status: "ACTIVE" },
      },
      include: details,
      orderBy: { tenant: { name: "asc" } },
    });
    return members.map((m) => ({
      id: m.tenantId,
      name: m.tenant.name,
      slug: m.tenant.slug,
      role: m.role ?? "MEMBER",
      publicRef: m.tenant.campuses[0]?.publicProfileRef ?? null,
    }));
  }
  async getSelection(actor: string, sessionHash: string): Promise<string | null> {
    if (!UUID.test(actor) || !/^[0-9a-f]{64}$/.test(sessionHash))
      return fail("SESSION_INVALID", 401, "登录状态已失效，请重新登录。");
    const [r] = await this.db.$queryRaw<
      { id: string | null }[]
    >`SELECT s.selected_tenant_id AS id FROM invite_auth_sessions s JOIN users u ON u.id=s.user_id
      WHERE s.user_id=${actor}::uuid AND s.token_hash=${sessionHash} AND s.expires_at>clock_timestamp() AND u.status='ACTIVE'`;
    if (!r) return fail("SESSION_INVALID", 401, "登录状态已失效，请重新登录。");
    return r.id;
  }
  async select(actor: string, sessionHash: string, org: string) {
    if (!/^[0-9a-f]{64}$/.test(sessionHash)) return forbidden();
    return this.db.$transaction(async (tx) => {
      await memberRole(tx, actor, org);
      // A membership change invalidates logins for that organization only.
      // Check its revision under the membership lock, without audit-table access.
      const stale = await tx.$queryRaw<{ found: number }[]>`
        SELECT 1 AS found
        FROM invite_auth_sessions s JOIN memberships m ON m.user_id=s.user_id
        WHERE s.user_id=${actor}::uuid AND s.token_hash=${sessionHash}
          AND m.tenant_id=${org}::uuid AND m.version>1 AND m.updated_at>=s.created_at
        LIMIT 1`;
      if (stale.length)
        return fail("ORGANIZATION_RELOGIN_REQUIRED", 409, "此机构的账号权限已变更，切换前请重新登录。");
      const n =
        await tx.$executeRaw`UPDATE invite_auth_sessions SET selected_tenant_id=${org}::uuid WHERE user_id=${actor}::uuid AND token_hash=${sessionHash} AND expires_at>clock_timestamp()`;
      if (n !== 1) return forbidden();
      return { selectedId: org };
    });
  }
  async effect(org: string) {
    return this.read(async (tx) => {
      const r = await row(tx, org);
      return {
        status: state(r, await serverNow(tx), r.tenant.status),
        features: r.features as LicenseFeature[],
        endsAt: r.endsAt?.toISOString() ?? null,
      };
    });
  }
  private async publicView(org: string, ref?: string) {
    return this.read(async (tx) => {
      const r = await row(tx, org);
      const available = state(r, await serverNow(tx), r.tenant.status) === "ACTIVE";
      return {
        id: org,
        slug: r.tenant.slug,
        name: r.tenant.name,
        publicRef: ref ?? r.tenant.campuses[0]?.publicProfileRef ?? null,
        available,
        brand: publicBrand(r.brand, available),
      };
    });
  }
  async publicBySlug(slug: string) {
    if (typeof slug !== "string" || slug.length > 128) return missing();
    const [r] = await this.db.$queryRaw<
      { id: string }[]
    >`SELECT id FROM tenants WHERE lower(slug)=lower(${slug})`;
    if (!r) return missing();
    return this.publicView(r.id);
  }
  async publicLogo(slug: string, file: string) {
    const mime = organizationLogoFileMime(file);
    if (!mime || !/^[a-z0-9][a-z0-9-]{0,62}$/u.test(slug)) return missing();
    return this.read(async (tx) => {
      const tenant = await tx.tenant.findFirst({
        where: { slug: { equals: slug, mode: "insensitive" } },
        select: { id: true },
      });
      if (!tenant) return missing();
      const r = await row(tx, tenant.id);
      if (state(r, await serverNow(tx), r.tenant.status) !== "ACTIVE" ||
          !obj(r.brand) || r.brand.logo !== ORGANIZATION_LOGO_ASSET_PATH + slug + "/" + file) return missing();
      const encoded = r.brand.logoBase64;
      if (typeof encoded !== "string" || encoded.length > Math.ceil(ORGANIZATION_LOGO_MAX_BYTES / 3) * 4)
        return missing();
      const bytes = Buffer.from(encoded, "base64");
      if (!bytes.length || bytes.length > ORGANIZATION_LOGO_MAX_BYTES ||
          createHash("sha256").update(bytes).digest("hex") !== file.slice(0, 64)) return missing();
      return { mime, bytes };
    });
  }
  async publicByRef(ref: string) {
    if (!/^[A-Za-z0-9._~-]{1,128}$/.test(ref)) return missing();
    const rows = await this.db.campus.findMany({
      where: { publicProfileRef: ref },
      select: { tenantId: true, status: true },
      take: 2,
    });
    if (rows.length !== 1 || rows[0]!.status !== "ACTIVE") return missing();
    return this.publicView(rows[0]!.tenantId, ref);
  }
  async status(actor: string, org: string): Promise<LicenseStatus | MemberStatus> {
    return this.read(async (tx) => {
      const role = await memberRole(tx, actor, org),
        r = await row(tx, org),
        s = full(r, await serverNow(tx));
      if (role === "INSTITUTION_ADMIN") return s;
      return {
        organizationId: org,
        name: s.name,
        status: s.status === "ACTIVE" ? "ACTIVE" : "UNAVAILABLE",
        brand: publicBrand(r.brand, s.status === "ACTIVE"),
        ...(role === "STAFF" ? { attendanceEnabled: s.status === "ACTIVE" && s.features.includes("attendance") } : {}),
      };
    });
  }
  async ownerList(actor: string, q = "") {
    return this.read(async (tx) => {
      if (!(await ownerCheck(tx, actor))) return forbidden();
      const search = field(q, 120, 0);
      const rows = await tx.organizationLicense.findMany({
        where: search
          ? {
              tenant: {
                OR: [
                  { name: { contains: search, mode: "insensitive" } },
                  { slug: { contains: search, mode: "insensitive" } },
                ],
              },
            }
          : {},
        include: details,
        orderBy: { tenant: { name: "asc" } },
      });
      const now = await serverNow(tx);
      return rows.map((r) => {
        const s = full(r, now, true);
        return {
          id: s.id,
          slug: s.slug,
          name: s.name,
          publicRef: s.publicRef,
          status: s.status,
          endsAt: s.endsAt,
          contact: s.contact,
        };
      });
    });
  }
  async ownerDetail(actor: string, org: string) {
    return this.read(async (tx) => {
      if (!(await ownerCheck(tx, actor))) return forbidden();
      const status = full(await row(tx, org), await serverNow(tx), true);
      const canIssueInitialInvite =
        status.status !== "SUSPENDED" &&
        status.status !== "REVOKED" &&
        !(await tx.membership.count({
          where: {
            tenantId: org,
            role: "INSTITUTION_ADMIN",
            status: "ACTIVE",
            user: { status: "ACTIVE" },
          },
        }));
      return { ...status, canIssueInitialInvite };
    });
  }
  private async command<T>(c: Command, run: (tx: Tx) => Promise<T>): Promise<T> {
    const scopeHash = digest(canonical([c.actor ?? c.anonymousKey, c.org]));
    const fingerprint = digest(canonical([c.action, c.input]));
    try {
      return await this.db.$transaction(
        async (tx) => {
          await useUtc(tx);
          if (c.access === "owner") {
            if (!c.actor) return forbidden();
            await tx.$queryRaw`SELECT pg_advisory_xact_lock_shared(hashtextextended(${"licensing-owner:" + c.actor},0))::text AS lock`;
            if (!(await ownerCheck(tx, c.actor))) return forbidden();
          }
          await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${scopeHash + ":" + c.id},0))::text AS lock`;
          if (c.access === "admin") {
            if (!c.org || !c.actor || !UUID.test(c.actor)) return forbidden();
            // Business transactions lock the license first, then the affected membership.
            // Filter by the current admin before waiting, then recheck its role under a shared row lock.
            const eligible = await tx.$queryRaw<
              { tenant_id: string }[]
            >`SELECT l.tenant_id FROM organization_licenses l
              WHERE l.tenant_id=${c.org}::uuid AND EXISTS (
                SELECT 1 FROM memberships m JOIN users u ON u.id=m.user_id JOIN tenants t ON t.id=m.tenant_id
                WHERE m.tenant_id=l.tenant_id AND m.user_id=${c.actor}::uuid AND m.status='ACTIVE'
                  AND m.role='INSTITUTION_ADMIN' AND u.status='ACTIVE' AND t.status='ACTIVE'
              ) FOR UPDATE OF l`;
            if (!eligible.length || (await memberRole(tx, c.actor, c.org)) !== "INSTITUTION_ADMIN")
              return forbidden();
          }
          const key = { scopeHash_requestId: { scopeHash, requestId: c.id } };
          const old = await tx.licensingRequestReceipt.findUnique({ where: key });
          if (old) {
            if (old.fingerprint !== fingerprint)
              return fail("REQUEST_CONFLICT", 409, "请求标识已用于其他内容，请重新提交。");
            return old.response as T;
          }
          const result = await run(tx);
          const saved = c.secret ? { id: (result as Issued).id, replayed: true } : result;
          await tx.licensingRequestReceipt.create({
            data: { scopeHash, requestId: c.id, fingerprint, response: json(saved) },
          });
          return result;
        },
        { maxWait: 10000, timeout: 20000 },
      );
    } catch (e) {
      if (e instanceof LicensingError) {
        // This INSERT runs after rollback, so validated business failures remain auditable.
        await this.db
          .$executeRaw`INSERT INTO organization_authorization_events(id,tenant_id,actor_id,action,result,request_id,reason)
          VALUES (${randomUUID()}::uuid,(SELECT t.id FROM tenants t WHERE t.id=${c.org}::uuid
            AND (${c.access === "invite"} OR EXISTS(SELECT 1 FROM licensing_platform_owners p WHERE p.user_id=${c.actor}::uuid)
            OR EXISTS(SELECT 1 FROM memberships m WHERE m.tenant_id=t.id AND m.user_id=${c.actor}::uuid AND m.status='ACTIVE'))),
            ${c.actor}::uuid,${c.action},'DENIED',${c.id},${e.code})`;
      }
      throw e;
    }
  }
  async createOrganization(actor: string, input: unknown) {
    const b = body(input, ["requestId", "name", "slug", "contact"]),
      id = requestId(b),
      name = field(b.name, 100),
      slug = field(b.slug, 32, 2),
      contact = field(b.contact ?? "", 120, 0);
    if (!/^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(slug)) return invalid();
    return this.command(
      { actor, org: null, action: "CREATE_ORGANIZATION", id, input: b, access: "owner" },
      async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"licensing-slug:" + slug},0))::text AS lock`;
        const duplicate = await tx.$queryRaw<
          { id: string }[]
        >`SELECT id FROM tenants WHERE lower(slug)=${slug}`;
        if (duplicate.length) return fail("SLUG_TAKEN", 409, "机构入口名称已被使用。");
        const org = randomUUID(),
          publicRef = "org-" + randomUUID();
        await tx.tenant.create({ data: { id: org, name, slug, status: "ACTIVE" } });
        await tx.campus.create({
          data: {
            id: randomUUID(),
            tenantId: org,
            name: name + "主校区",
            status: "ACTIVE",
            publicProfileRef: publicRef,
          },
        });
        await tx.organizationLicense.create({ data: { tenantId: org, contact } });
        await audit(tx, { actor, org, id, action: "CREATE_ORGANIZATION" });
        return { id: org, name, slug, publicRef };
      },
    );
  }
  async issueCode(actor: string, org: string, input: unknown): Promise<Issued> {
    const b = body(input, ["kind", "days", "redeemBy", "features", "requestId"]),
      id = requestId(b);
    uuid(org);
    const kind = b.kind,
      days = b.days,
      redeemBy = dateInput(b.redeemBy);
    if (
      (kind !== "ACTIVATE" && kind !== "RENEW") ||
      typeof days !== "number" ||
      !Number.isSafeInteger(days) ||
      days < 1 ||
      days > 36500
    )
      return invalid();
    const selected = features(b.features ?? ALL_FEATURES);
    return this.command(
      { actor, org, action: "ISSUE_CODE", id, input: b, access: "owner", secret: true },
      async (tx) => {
        await lockLicense(tx, org);
        const r = await row(tx, org),
          now = await serverNow(tx),
          s = state(r, now, r.tenant.status);
        ensureOpen(s);
        if (redeemBy <= now) return invalid();
        if (
          kind === "ACTIVATE"
            ? s !== "UNACTIVATED" || r.startsAt !== null
            : !(s === "ACTIVE" || s === "EXPIRED")
        )
          return invalidState();
        const secret = newSecret("TXL"),
          codeId = randomUUID();
        const config = kind === "ACTIVATE" ? selected : r.features;
        await tx.organizationLicenseCode.create({
          data: {
            id: codeId,
            tenantId: org,
            digest: secret.hash,
            suffix: secret.suffix,
            generation: r.generation,
            kind,
            days,
            redeemBy,
            features: config,
            createdBy: actor,
            createdAt: now,
          },
        });
        await audit(tx, {
          org,
          actor,
          id,
          action: "ISSUE_CODE",
          after: { id: codeId, kind, days, redeemBy, features: config, suffix: secret.suffix },
        });
        return { id: codeId, code: secret.plain };
      },
    );
  }
  async listCodes(actor: string, org: string) {
    return this.read(async (tx) => {
      if (!(await ownerCheck(tx, actor))) return forbidden();
      const now = await serverNow(tx);
      const values = await tx.organizationLicenseCode.findMany({
        where: { tenantId: uuid(org) },
        select: {
          id: true,
          tenantId: true,
          suffix: true,
          state: true,
          kind: true,
          days: true,
          redeemBy: true,
          features: true,
          createdAt: true,
          createdBy: true,
          redeemedAt: true,
        },
        orderBy: { createdAt: "desc" },
      });
      return values.map((v) => ({
        id: v.id,
        organizationId: v.tenantId,
        suffix: v.suffix,
        status: v.state === "UNUSED" && v.redeemBy <= now ? "EXPIRED" : v.state,
        kind: v.kind,
        days: v.days,
        redeemBy: v.redeemBy.toISOString(),
        features: v.features,
        createdAt: v.createdAt.toISOString(),
        createdBy: v.createdBy,
        redeemedAt: v.redeemedAt?.toISOString() ?? null,
      }));
    });
  }
  async voidCode(actor: string, org: string, codeId: string, input: unknown) {
    const b = body(input, ["requestId"]),
      id = requestId(b);
    uuid(org);
    uuid(codeId);
    return this.command(
      { actor, org, action: "VOID_CODE", id, input: { ...b, codeId }, access: "owner" },
      async (tx) => {
        await lockLicense(tx, org);
        const code = await tx.organizationLicenseCode.findFirst({
          where: { id: codeId, tenantId: org },
        });
        if (!code) return missing();
        if (code.state !== "UNUSED") return invalidState();
        await tx.organizationLicenseCode.updateMany({
          where: { tenantId: org, id: codeId, state: "UNUSED" },
          data: { state: "VOID" },
        });
        await audit(tx, {
          org,
          actor,
          id,
          action: "VOID_CODE",
          after: { id: codeId, suffix: code.suffix, status: "VOID" },
        });
        return { id: codeId, status: "VOID" };
      },
    );
  }
  async redeem(actor: string, org: string, input: unknown): Promise<LicenseStatus> {
    const b = body(input, ["requestId", "code"]),
      id = requestId(b);
    uuid(org);
    return this.command(
      {
        actor,
        org,
        action: "REDEEM",
        id,
        input: {
          ...b,
          code: typeof b.code === "string" ? b.code.trim().replaceAll("-", "").toUpperCase() : "",
        },
        access: "admin",
      },
      async (tx) => {
        const r = await row(tx, org),
          now = await serverNow(tx),
          s = state(r, now, r.tenant.status);
        ensureOpen(s);
        const attempts = await tx.organizationAuthorizationEvent.count({
          where: {
            tenantId: org,
            actorId: actor,
            action: "REDEEM",
            result: "DENIED",
            reason: "INVALID_CREDENTIAL",
            createdAt: { gt: new Date(now.getTime() - 15 * 60_000) },
          },
        });
        if (attempts >= 10) return fail("RATE_LIMITED", 429, "尝试次数过多，请稍后再试。");
        const code = await tx.organizationLicenseCode.findFirst({
          where: { tenantId: org, digest: digest(credential(b.code, "TXL")) },
        });
        if (!code || code.generation !== r.generation || code.state === "VOID")
          return credentialError();
        if (code.state === "REDEEMED") return fail("CODE_USED", 409, "该授权码已经兑换。");
        if (code.redeemBy <= now) return credentialError();
        if (
          code.kind === "ACTIVATE"
            ? s !== "UNACTIVATED" || r.startsAt !== null
            : !(s === "ACTIVE" || s === "EXPIRED")
        )
          return invalidState();
        const end = new Date(
          Math.max(now.getTime(), code.kind === "RENEW" ? (r.endsAt?.getTime() ?? 0) : 0) +
            code.days * DAY,
        );
        const next = await tx.organizationLicense.update({
          where: { tenantId: org },
          data: {
            startsAt: code.kind === "ACTIVATE" ? now : r.startsAt,
            endsAt: end,
            features: code.kind === "ACTIVATE" ? code.features : r.features,
            version: { increment: 1 },
            updatedAt: now,
          },
          include: details,
        });
        const used = await tx.organizationLicenseCode.updateMany({
          where: { tenantId: org, id: code.id, state: "UNUSED" },
          data: { state: "REDEEMED", redeemedAt: now, redeemedBy: actor },
        });
        if (used.count !== 1) return fail("CODE_USED", 409, "该授权码已经兑换。");
        await audit(tx, {
          org,
          actor,
          id,
          action: code.kind === "ACTIVATE" ? "ACTIVATE" : "RENEW",
          before: snapshot(r, now),
          after: { ...snapshot(next, now), suffix: code.suffix },
        });
        return full(next, now);
      },
    );
  }
  async manage(actor: string, org: string, input: unknown) {
    const b = body(input, ["requestId", "action", "reason", "features"]),
      id = requestId(b),
      action = b.action,
      reason = safeReason(b.reason);
    if (
      action !== "SUSPEND" &&
      action !== "RESUME" &&
      action !== "REVOKE" &&
      action !== "REAUTHORIZE" &&
      action !== "CONFIGURE"
    )
      return invalid();
    const config = action === "CONFIGURE" ? features(b.features) : undefined;
    if (action !== "CONFIGURE" && b.features !== undefined) return invalid();
    uuid(org);
    return this.command({ actor, org, action, id, input: b, access: "owner" }, async (tx) => {
      await lockLicense(tx, org);
      const r = await row(tx, org),
        now = await serverNow(tx),
        s = state(r, now, r.tenant.status);
      const data: Prisma.OrganizationLicenseUpdateInput = {
        version: { increment: 1 },
        updatedAt: now,
      };
      switch (action) {
        case "SUSPEND":
          if (s === "SUSPENDED" || s === "REVOKED") return invalidState();
          data.controlState = "SUSPENDED";
          break;
        case "RESUME":
          if (s !== "SUSPENDED") return invalidState();
          data.controlState = "OPEN";
          break;
        case "REVOKE":
          if (s === "REVOKED") return invalidState();
          data.controlState = "REVOKED";
          break;
        case "REAUTHORIZE":
          if (s !== "REVOKED") return invalidState();
          data.controlState = "OPEN";
          data.generation = { increment: 1 };
          data.startsAt = null;
          data.endsAt = null;
          data.features = [];
          await tx.organizationLicenseCode.updateMany({
            where: { tenantId: org, state: "UNUSED" },
            data: { state: "VOID" },
          });
          await tx.organizationAdminInvitation.updateMany({
            where: { tenantId: org, state: "UNUSED" },
            data: { state: "VOID" },
          });
          break;
        case "CONFIGURE":
          if (!r.startsAt || s === "REVOKED") return invalidState();
          data.features = config!;
          break;
      }
      const next = await tx.organizationLicense.update({
        where: { tenantId: org },
        data,
        include: details,
      });
      await audit(tx, {
        org,
        actor,
        id,
        action,
        reason,
        before: snapshot(r, now),
        after: snapshot(next, now),
      });
      return full(next, now, true);
    });
  }
  async issueInvite(actor: string, org: string, input: unknown): Promise<Issued> {
    const b = body(input, ["requestId", "expiresAt"]),
      id = requestId(b);
    const expiresAt = b.expiresAt === undefined ? null : dateInput(b.expiresAt);
    uuid(org);
    return this.command(
      { actor, org, action: "ISSUE_INVITE", id, input: b, access: "owner", secret: true },
      async (tx) => {
        await lockLicense(tx, org);
        const r = await row(tx, org),
          now = await serverNow(tx);
        ensureOpen(state(r, now, r.tenant.status));
        const deadline = expiresAt ?? new Date(now.getTime() + 2 * DAY);
        if (deadline <= now || deadline.getTime() > now.getTime() + 7 * DAY) return invalid();
        if (
          await tx.membership.count({
            where: {
              tenantId: org,
              role: "INSTITUTION_ADMIN",
              status: "ACTIVE",
              user: { status: "ACTIVE" },
            },
          })
        )
          return invalidState();
        const secret = newSecret("TXI"),
          inviteId = randomUUID();
        await tx.organizationAdminInvitation.create({
          data: {
            id: inviteId,
            tenantId: org,
            digest: secret.hash,
            suffix: secret.suffix,
            expiresAt: deadline,
            createdBy: actor,
            createdAt: now,
          },
        });
        await audit(tx, {
          org,
          actor,
          id,
          action: "ISSUE_INVITE",
          after: {
            id: inviteId,
            suffix: secret.suffix,
            expiresAt: deadline,
            role: "INSTITUTION_ADMIN",
          },
        });
        return { id: inviteId, token: secret.plain };
      },
    );
  }
  async listInvites(actor: string, org: string) {
    return this.read(async (tx) => {
      if (!(await ownerCheck(tx, actor))) return forbidden();
      const now = await serverNow(tx);
      const values = await tx.organizationAdminInvitation.findMany({
        where: { tenantId: uuid(org) },
        select: {
          id: true,
          tenantId: true,
          suffix: true,
          state: true,
          role: true,
          expiresAt: true,
          createdAt: true,
          createdBy: true,
          usedAt: true,
        },
        orderBy: { createdAt: "desc" },
      });
      return values.map((v) => ({
        id: v.id,
        organizationId: v.tenantId,
        suffix: v.suffix,
        status: v.state === "UNUSED" && v.expiresAt <= now ? "EXPIRED" : v.state,
        role: v.role,
        expiresAt: v.expiresAt.toISOString(),
        createdAt: v.createdAt.toISOString(),
        createdBy: v.createdBy,
        usedAt: v.usedAt?.toISOString() ?? null,
      }));
    });
  }
  async voidInvite(actor: string, org: string, inviteId: string, input: unknown) {
    const b = body(input, ["requestId"]),
      id = requestId(b);
    uuid(org);
    uuid(inviteId);
    return this.command(
      { actor, org, action: "VOID_INVITE", id, input: { ...b, inviteId }, access: "owner" },
      async (tx) => {
        await lockLicense(tx, org);
        const invite = await tx.organizationAdminInvitation.findFirst({
          where: { id: inviteId, tenantId: org },
        });
        if (!invite) return missing();
        if (invite.state !== "UNUSED") return invalidState();
        await tx.organizationAdminInvitation.updateMany({
          where: { tenantId: org, id: inviteId, state: "UNUSED" },
          data: { state: "VOID" },
        });
        await audit(tx, {
          org,
          actor,
          id,
          action: "VOID_INVITE",
          after: { id: inviteId, status: "VOID" },
        });
        return { id: inviteId, status: "VOID" };
      },
    );
  }
  async acceptInvite(
    actor: string | null,
    input: unknown,
  ): Promise<{ organizationId: string; userId: string }> {
    const b = body(
        input,
        actor
          ? ["requestId", "token"]
          : ["requestId", "token", "username", "password", "displayName"],
      ),
      id = requestId(b);
    // The digest lookup reveals no organization to the caller. All acceptance checks run again under its lock.
    const normalized =
      typeof b.token === "string" ? b.token.trim().replaceAll("-", "").toUpperCase() : "";
    const hash = digest(normalized);
    const hint = await this.db.organizationAdminInvitation.findUnique({
      where: { digest: hash },
      select: { tenantId: true },
    });
    const org = hint?.tenantId ?? null;
    return this.command(
      {
        actor,
        org,
        action: "ACCEPT_INVITE",
        id,
        input: { ...b, token: normalized },
        access: "invite",
        anonymousKey: "registration:" + hash,
      },
      async (tx) => {
        credential(b.token, "TXI");
        if (!org) return credentialError();
        await lockLicense(tx, org);
        const r = await row(tx, org),
          now = await serverNow(tx);
        const invite = await tx.organizationAdminInvitation.findFirst({
          where: { tenantId: org, digest: hash },
        });
        if (!invite || invite.state === "VOID") return credentialError();
        if (invite.state === "ACCEPTED") return fail("INVITE_USED", 409, "邀请已经使用。");
        if (invite.expiresAt <= now) return credentialError();
        ensureOpen(state(r, now, r.tenant.status));
        if (
          await tx.membership.count({
            where: {
              tenantId: org,
              status: "ACTIVE",
              role: "INSTITUTION_ADMIN",
              user: { status: "ACTIVE" },
            },
          })
        )
          return invalidState();
        let userId = actor;
        if (userId) {
          if (!UUID.test(userId)) return forbidden();
          const [existing] = await tx.$queryRaw<
            { id: string }[]
          >`SELECT id FROM users WHERE id=${userId}::uuid AND status='ACTIVE' FOR SHARE`;
          if (!existing) return forbidden();
        } else {
          const username = field(b.username, 256, 6),
            displayName = field(b.displayName, 80);
          if (
            typeof b.password !== "string" ||
            b.password.length < 8 ||
            b.password.length > 256 ||
            !/[a-z]/i.test(b.password) ||
            !/[0-9]/.test(b.password)
          )
            return invalid();
          const normalizedUsername = username.toLowerCase();
          if (
            await tx.inviteAuthAccount.findFirst({
              where: { normalizedUsername },
              select: { userId: true },
            })
          )
            return fail("ACCOUNT_UNAVAILABLE", 409, "该账号需先登录，或使用其他账号注册。");
          const passwordHash = await createInvitePasswordHash(b.password);
          userId = randomUUID();
          try {
            await tx.user.create({
              data: {
                id: userId,
                status: "ACTIVE",
                inviteAuthAccount: {
                  create: { username, normalizedUsername, displayName, passwordHash },
                },
              },
            });
          } catch (e) {
            if (obj(e) && e.code === "P2002")
              return fail("ACCOUNT_UNAVAILABLE", 409, "该账号需先登录，或使用其他账号注册。");
            throw e;
          }
        }
        const prior = await tx.membership.findMany({
          where: { tenantId: org, userId },
          select: { id: true, status: true },
        });
        const member = prior.find((m) => m.status === "ACTIVE");
        if (!member && prior.length) return forbidden();
        const campuses = await tx.campus.findMany({
          where: { tenantId: org, status: "ACTIVE" },
          select: { id: true },
        });
        if (!campuses.length) return invalidState();
        const membershipId = member?.id ?? randomUUID();
        if (member) {
          const changed = await tx.$executeRaw`UPDATE memberships
            SET role = 'INSTITUTION_ADMIN', version = version + 1, updated_at = clock_timestamp()
            WHERE tenant_id = ${org}::uuid AND id = ${membershipId}::uuid AND status = 'ACTIVE'`;
          if (changed !== 1) return forbidden();
        } else
          await tx.membership.create({
            data: {
              id: membershipId,
              tenantId: org,
              userId,
              status: "ACTIVE",
              role: "INSTITUTION_ADMIN",
            },
          });
        await tx.membershipCampus.createMany({
          data: campuses.map((c) => ({ tenantId: org, membershipId, campusId: c.id })),
          skipDuplicates: true,
        });
        await tx.organizationAdminInvitation.updateMany({
          where: { id: invite.id, tenantId: org, state: "UNUSED" },
          data: { state: "ACCEPTED", usedAt: now, usedBy: userId },
        });
        await tx.organizationAdminInvitation.updateMany({
          where: { tenantId: org, state: "UNUSED" },
          data: { state: "VOID" },
        });
        await audit(tx, {
          org,
          actor: userId,
          id,
          action: "ACCEPT_INVITE",
          after: { role: "INSTITUTION_ADMIN", suffix: invite.suffix },
        });
        return { organizationId: org, userId };
      },
    );
  }
  async brand(
    actor: string,
    org: string,
    input: unknown,
    upload?: { mime: OrganizationLogoMime; bytes: Buffer },
  ): Promise<OrganizationBrand> {
    const b = body(input, [
      "name",
      "logo",
      "color",
      "phone",
      "address",
      "hero",
      "shareText",
      "requestId",
    ]);
    const id = b.requestId === undefined ? randomUUID() : requestId(b);
    if (!upload && !Object.keys(b).some((key) => key !== "requestId")) return invalid();
    let uploadedFile: string | undefined;
    if (upload) {
      if ("logo" in b) return invalid();
      if (upload.bytes.length > ORGANIZATION_LOGO_MAX_BYTES)
        return fail("LOGO_TOO_LARGE", 413, "Logo 文件不能超过 512 KB。");
      const extension = Object.entries(ORGANIZATION_LOGO_MIME).find(([, mime]) => mime === upload.mime)?.[0];
      if (!extension) return invalid();
      try {
        uploadedFile = inspectCampusMedia(upload.mime, upload.bytes).checksum + "." + extension;
      } catch {
        return fail("INVALID_LOGO", 400, "图片无法读取，请选择有效的 PNG、JPG 或 WebP 文件。");
      }
    }
    const patch: OrganizationBrand = {};
    const limits = {
      name: 100,
      logo: 240,
      color: 7,
      phone: 40,
      address: 200,
      hero: 240,
      shareText: 200,
    };
    for (const key of Object.keys(limits) as (keyof OrganizationBrand)[]) {
      if (!(key in b)) continue;
      const value = field(b[key], limits[key], 0);
      if (key === "color" && value && !/^#[0-9a-f]{6}$/i.test(value)) return invalid();
      if (key === "phone" && value && !/^[+\d() -]+$/.test(value)) return invalid();
      if ((key === "logo" || key === "hero") && value) {
        const approved = (process.env.LICENSING_PUBLIC_BRAND_ASSETS ?? "")
          .split(",")
          .map((v) => v.trim())
          .filter(Boolean);
        if (
          !/^\/assets\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:png|jpg|jpeg|webp|avif)$/i.test(
            value,
          ) &&
          value !== "/icon.png"
        )
          return invalid();
        const managedLogo = key === "logo" && value.startsWith(ORGANIZATION_LOGO_ASSET_PATH);
        if (!managedLogo && ![...PERMITTED_ASSETS, ...approved].includes(value)) return invalid();
      }
      patch[key] = value;
    }
    return this.command(
      { actor, org: uuid(org), id, action: "BRAND", input: uploadedFile ? { ...b, uploadedFile } : b, access: "admin" },
      async (tx) => {
        const r = await row(tx, org),
          now = await serverNow(tx),
          s = state(r, now, r.tenant.status);
        ensureOpen(s);
        if (s !== "ACTIVE")
          return fail("ORGANIZATION_" + s, 403, "机构服务暂不可用，请联系机构管理员。");
        const current = brandData(r.brand);
        const previousImage = obj(r.brand) && typeof r.brand.logoBase64 === "string" ? r.brand.logoBase64 : undefined;
        if (patch.logo?.startsWith(ORGANIZATION_LOGO_ASSET_PATH) &&
            (patch.logo !== current.logo || !previousImage)) return invalid();
        if (upload && uploadedFile) {
          const slug = r.tenant.slug.toLowerCase();
          if (!/^[a-z0-9][a-z0-9-]{0,62}$/u.test(slug)) return invalid();
          patch.logo = ORGANIZATION_LOGO_ASSET_PATH + slug + "/" + uploadedFile;
        }
        const brand = { ...current, ...patch };
        for (const key of Object.keys(brand) as (keyof OrganizationBrand)[])
          if (!brand[key]) delete brand[key];
        const logoBase64 = upload ? upload.bytes.toString("base64") : brand.logo === current.logo ? previousImage : undefined;
        await tx.organizationLicense.update({
          where: { tenantId: org },
          data: { brand: json(logoBase64 ? { ...brand, logoBase64 } : brand), updatedAt: now },
        });
        await audit(tx, { org, actor, id, action: "BRAND", after: { fields: Object.keys(patch) } });
        return brand;
      },
    );
  }
  private async events(db: Reader, org: string, owner: boolean) {
    const visible = [
      "ACTIVATE",
      "RENEW",
      "SUSPEND",
      "RESUME",
      "REVOKE",
      "REAUTHORIZE",
      "CONFIGURE",
      "INITIAL_GRANT",
    ];
    const logs = await db.organizationAuthorizationEvent.findMany({
      where: {
        tenantId: uuid(org),
        ...(owner ? {} : { result: "SUCCESS", action: { in: visible } }),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    return logs.map((e) => ({
      id: e.id,
      action: e.action,
      result: e.result,
      createdAt: e.createdAt.toISOString(),
      actorId: e.actorId,
      requestId: e.requestId,
      reason: owner ? e.reason : null,
      before: e.beforeState,
      after: e.afterState,
    }));
  }
  async ownerHistory(actor: string, org: string) {
    return this.read(async (tx) => {
      if (!(await ownerCheck(tx, actor))) return forbidden();
      return this.events(tx, org, true);
    });
  }
  async history(actor: string, org: string) {
    return this.read(async (tx) => {
      if ((await memberRole(tx, actor, org)) !== "INSTITUTION_ADMIN") return forbidden();
      return this.events(tx, org, false);
    });
  }
}
