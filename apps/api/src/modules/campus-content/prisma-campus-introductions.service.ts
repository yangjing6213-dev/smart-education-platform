import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import { CAMPUS_NAMES, parseCampusServiceInfo } from "@student-care/contracts";
import type { CampusIntroductionCommand, CampusIntroductionState, PublicCampusIntroduction } from "@student-care/contracts";
import type { CampusMediaContext, CampusMediaScope } from "./prisma-campus-media.service.js";

type Tx = Prisma.TransactionClient;
type Draft = { service_info: unknown; version: number; description: string; photo_asset_id: string };
type PublicRow = { service_info: unknown; id: string; name: string; description: string; photo_id: string | null };
function reject(statusCode: number, code: string): never {
  throw Object.assign(new Error(code), { statusCode, code });
}

export function publishedCampusIntroductions(tx: Tx, tenantId: string, campusId?: string) {
  return tx.$queryRaw<PublicRow[]>`SELECT c.id,c.name,p.description,m.id AS photo_id,
    CASE WHEN p.service_info->>'validThrough' >= to_char(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai','YYYY-MM-DD')
         THEN p.service_info END AS service_info
    FROM campuses c JOIN tenants t ON t.id=c.tenant_id AND t.status='ACTIVE'
    JOIN LATERAL (
      SELECT r.action,r.description,r.photo_asset_id,r.service_info FROM campus_introduction_revisions r
      WHERE (r.tenant_id,r.campus_id)=(c.tenant_id,c.id) AND r.action IN ('PUBLISH','UNPUBLISH')
      ORDER BY r.version DESC LIMIT 1
    ) p ON p.action='PUBLISH'
    LEFT JOIN campus_media_assets m ON (m.tenant_id,m.campus_id,m.id)=(c.tenant_id,c.id,p.photo_asset_id)
      AND m.state='AVAILABLE' AND m.public_approved AND m.mime IN ('image/png','image/jpeg','image/webp')
      AND (m.expires_on IS NULL OR m.expires_on>=(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date)
    WHERE c.tenant_id=${tenantId}::uuid AND c.status='ACTIVE'
      AND (${campusId ?? null}::uuid IS NULL OR c.id=${campusId ?? null}::uuid)
    ORDER BY c.name,c.id`;
}

// Only configured Tongxin names may be offered without a published introduction.
// Never expose the internal directory, identifiers, drafts or other tenants' names.
export async function contactCampusNames(tx: Tx, tenantId: string, ownerTenantId?: string) {
  if (tenantId !== ownerTenantId) return [];
  const rows = await tx.campus.findMany({
    where: { tenantId, status: "ACTIVE", tenant: { status: "ACTIVE" }, name: { in: [...CAMPUS_NAMES] } },
    select: { name: true },
  });
  const active = new Set(rows.map(row => row.name));
  return CAMPUS_NAMES.filter(name => active.has(name));
}

export class PrismaCampusIntroductionsService {
  constructor(private readonly db: PrismaClient, private readonly ownerTenantId?: string) {}

  contactNames(scope: CampusMediaScope) {
    return contactCampusNames(this.db, scope.tenantId, this.ownerTenantId);
  }

  private async access(tx: Tx, c: CampusMediaContext, capability: string) {
    if (!c.capabilities.includes(capability)) reject(403, "FORBIDDEN_SCOPE");
    const members = await tx.membershipCampus.findMany({
      where: { tenantId: c.tenantId, campusId: c.campusId, campus: { status: "ACTIVE" },
        membership: { userId: c.actorId, role: "INSTITUTION_ADMIN", status: "ACTIVE",
          user: { status: "ACTIVE" }, tenant: { status: "ACTIVE" } } },
      select: { membershipId: true, campus: { select: { name: true } } },
      take: 2,
    });
    if (members.length !== 1) reject(403, "FORBIDDEN_SCOPE");
    return members[0]!;
  }

  private async current(tx: Tx, c: CampusMediaScope, campusName: string): Promise<CampusIntroductionState> {
    const [draft] = await tx.$queryRaw<Draft[]>`SELECT version,description,photo_asset_id,service_info FROM campus_introduction_revisions
      WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid ORDER BY version DESC LIMIT 1`;
    if (!draft) return { campusId: c.campusId, campusName, introduction: null };
    const [visible] = await tx.$queryRaw<{ action: "PUBLISH" | "UNPUBLISH"; version: number }[]>`SELECT action,version FROM campus_introduction_revisions
      WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND action IN ('PUBLISH','UNPUBLISH')
      ORDER BY version DESC LIMIT 1`;
    const service = parseCampusServiceInfo(draft.service_info);
    return { campusId: c.campusId, campusName, introduction: {
      ...(service ? { service } : {}),
      version: draft.version,
      description: draft.description,
      photoId: draft.photo_asset_id,
      status: visible?.action === "PUBLISH" ? "PUBLISHED" : visible ? "UNPUBLISHED" : "DRAFT",
      publishedVersion: visible?.action === "PUBLISH" ? visible.version : 0,
    } };
  }

  get(c: CampusMediaContext) {
    return this.db.$transaction(async (tx) => {
      const member = await this.access(tx, c, "memberships:manage");
      return this.current(tx, c, member.campus.name);
    }, { isolationLevel: "RepeatableRead" });
  }

  async write(c: CampusMediaContext, command: CampusIntroductionCommand) {
    if (c.campusId !== command.campusId) reject(409, "CAMPUS_CHANGED");
    return this.db.$transaction(async (tx) => {
      const member = await this.access(tx, c, command.action === "SAVE" ? "content:write" : "content:publish");
      const current = (await this.current(tx, c, member.campus.name)).introduction;
      if ((current?.version ?? 0) !== command.version) reject(409, "INTRODUCTION_VERSION_CONFLICT");
      if (command.action !== "SAVE" && !current) reject(404, "INTRODUCTION_NOT_FOUND");
      if (command.action === "UNPUBLISH" && current?.status !== "PUBLISHED") reject(409, "INTRODUCTION_NOT_PUBLISHED");
      if (command.action === "PUBLISH" && current?.publishedVersion === current?.version) reject(409, "INTRODUCTION_ALREADY_PUBLISHED");
      const { description, photoId, service } = command.action === "SAVE" ? command : current!;
      if (command.action === "PUBLISH" && service) {
        const [day] = await tx.$queryRaw<{today: string}[]>`SELECT to_char(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai','YYYY-MM-DD') AS today`;
        if (!day || service.validThrough < day.today) reject(409, "INTRODUCTION_SERVICE_EXPIRED");
      }
      if (command.action !== "UNPUBLISH") {
        const [photo] = await tx.$queryRaw<{ state: string; public_approved: boolean }[]>`SELECT state,public_approved
          FROM campus_media_assets WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${photoId}::uuid
            AND mime IN ('image/png','image/jpeg','image/webp') AND (expires_on IS NULL OR expires_on>=(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date)
          FOR UPDATE`;
        if (!photo || !["PENDING","AVAILABLE"].includes(photo.state) ||
          (command.action === "PUBLISH" && (photo.state !== "AVAILABLE" || !photo.public_approved)))
          reject(409, "INTRODUCTION_PHOTO_UNAVAILABLE");
      }
      await tx.$executeRaw`INSERT INTO campus_introduction_revisions
        (tenant_id,campus_id,version,action,description,photo_asset_id,actor_membership_id,service_info)
        VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${command.version + 1},${command.action},${description},${photoId}::uuid,${member.membershipId}::uuid,${service ? JSON.stringify(service) : null}::jsonb)`;
      return this.current(tx, c, member.campus.name);
    }, { isolationLevel: "Serializable" }).catch((error: unknown) => {
      if (typeof error === "object" && error !== null && "code" in error &&
        (error.code === "P2034" || error.code === "P2002" ||
          (error.code === "P2010" && /23505|40001|40P01/u.test(JSON.stringify(error)))))
        reject(409, "INTRODUCTION_VERSION_CONFLICT");
      throw error;
    });
  }

  async publicList(c: CampusMediaScope, includeService = false): Promise<PublicCampusIntroduction[]> {
    return (await publishedCampusIntroductions(this.db, c.tenantId)).map(({ id, name, description, photo_id, service_info }) => {
      const service = includeService && parseCampusServiceInfo(service_info);
      return { id, name, description, hasPhoto: photo_id !== null, ...(service ? { service } : {}) };
    });
  }
}
