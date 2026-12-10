import { randomUUID } from "node:crypto";
import { campusContentUuid, parseCampusActivityCommand, parseCampusGalleryDraft, parseCampusGalleryRow, type CampusGalleryDraft, type CampusGalleryPhoto, type CampusGalleryRow, type PublicCampusGallery } from "@student-care/contracts";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import type { CampusMediaContext, CampusMediaScope } from "./prisma-campus-media.service.js";
type Tx = Prisma.TransactionClient;
type Row = { id: string; version: number; status: CampusGalleryRow["status"]; draft_json: unknown; published_json: unknown; published_version: number; updated_at: Date };
function fail(statusCode: number, code: string): never {
  throw Object.assign(new Error(statusCode === 403 ? "当前账号无权管理此校区首页动态。" : statusCode === 409 ? "动态版本或素材已变化，请刷新核对。" : "首页动态暂不可用，请稍后重试。"), { statusCode, code });
}
function view(row: Row): CampusGalleryRow {
  const result = parseCampusGalleryRow({ id: row.id, version: row.version, status: row.status, draft: { ...(row.draft_json as object), version: row.version }, published: row.published_json, publishedVersion: row.published_version, updatedAt: row.updated_at.toISOString() });
  if (!result) fail(503, "GALLERY_UNAVAILABLE");
  return result;
}
async function visibleGallery(
  tx: Tx,
  scope: CampusMediaScope,
  row: Row,
  allowLegacyPresets: boolean,
): Promise<CampusGalleryRow> {
  const result = view(row);
  const photos = [...result.draft.photos, ...(result.published ?? [])];
  const ids = [
    ...new Set(photos.filter((photo) => photo.source === "media").map((photo) => photo.id)),
  ];
  const matching = ids.length
    ? await tx.$queryRaw<{ id: string }[]>`SELECT id FROM campus_media_assets
    WHERE tenant_id=${scope.tenantId}::uuid AND campus_id=${scope.campusId}::uuid
    AND id IN (SELECT value::uuid FROM jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb))`
    : [];
  const owned = new Set(matching.map((asset) => asset.id));
  const visible = (photo: CampusGalleryPhoto) =>
    photo.source === "preset" ? allowLegacyPresets : owned.has(photo.id);
  const published = result.published?.filter(visible) ?? null;
  return {
    ...result,
    draft: { ...result.draft, photos: result.draft.photos.filter(visible) },
    published,
    status: result.status === "PUBLISHED" && !published?.length ? "UNPUBLISHED" : result.status,
  };
}
function checkPresets(photos: CampusGalleryPhoto[], allowed: boolean) {
  if (!allowed && photos.some((photo) => photo.source === "preset")) {
    fail(403, "GALLERY_PRESET_FORBIDDEN");
  }
}
export class PrismaCampusGalleryService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly legacyPublicRef?: string,
    private readonly legacyTenantId?: string,
  ) {}
  private async presetsAllowed(tx: Tx, scope: CampusMediaScope): Promise<boolean> {
    if (!this.legacyPublicRef || (this.legacyTenantId && scope.tenantId !== this.legacyTenantId)) return false;
    const matches = await tx.campus.findMany({
      where: { publicProfileRef: this.legacyPublicRef },
      select: { tenantId: true, status: true, tenant: { select: { status: true } } },
      take: 2,
    });
    if (matches.length !== 1) return false;
    const campus = matches[0];
    return campus?.tenantId === scope.tenantId && campus.status === "ACTIVE" && campus.tenant.status === "ACTIVE";
  }
  private async transaction<T>(run: (tx: Tx) => Promise<T>): Promise<T> {
    try { return await this.prisma.$transaction(run, { isolationLevel: "Serializable", timeout: 30000 }); }
    catch (e) {
      if (typeof e === "object" && e !== null && "statusCode" in e) throw e;
      const code = typeof e === "object" && e !== null && "code" in e ? String(e.code) : "";
      if (["P2002", "P2034"].includes(code) || (code === "P2010" && /23505|23514|40001|40P01|55P03/u.test(JSON.stringify(e)))) fail(409, "GALLERY_CONFLICT");
      fail(503, "GALLERY_UNAVAILABLE");
    }
  }
  private async access(tx: Tx, c: CampusMediaContext, capability: string) {
    if (![c.tenantId, c.campusId, c.actorId].every(campusContentUuid) || !c.capabilities.includes(capability)) fail(403, "FORBIDDEN_SCOPE");
    const found = await tx.membershipCampus.findMany({ where: { tenantId: c.tenantId, campusId: c.campusId, campus: { status: "ACTIVE" }, membership: { userId: c.actorId, role: "INSTITUTION_ADMIN", status: "ACTIVE", user: { status: "ACTIVE" }, tenant: { status: "ACTIVE" } } }, select: { membershipId: true }, take: 2 });
    if (found.length !== 1) fail(403, "FORBIDDEN_SCOPE");
    return found[0]!.membershipId;
  }
  private async find(tx: Tx, c: CampusMediaScope, lock = false) {
    const rows = await tx.$queryRawUnsafe<Row[]>("SELECT id,version,status,draft_json,published_json,published_version,updated_at FROM campus_home_galleries WHERE tenant_id=$1::uuid AND campus_id=$2::uuid" + (lock ? " FOR UPDATE" : ""), c.tenantId, c.campusId);
    return rows[0];
  }
  private async media(tx: Tx, c: CampusMediaScope, photos: CampusGalleryPhoto[], publishing: boolean) {
    const ids = photos.filter(p => p.source === "media").map(p => p.id);
    if (!ids.length) return;
    const rows = await tx.$queryRawUnsafe<{ id: string; mime: string; state: string; public_approved: boolean; expired: boolean }[]>(
      "SELECT id,mime,state,public_approved,(expires_on IS NOT NULL AND expires_on<(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date) AS expired FROM campus_media_assets WHERE tenant_id=$1::uuid AND campus_id=$2::uuid AND id IN (SELECT value::uuid FROM jsonb_array_elements_text($3::jsonb)) ORDER BY id FOR UPDATE",
      c.tenantId, c.campusId, JSON.stringify(ids));
    if (rows.length !== ids.length || rows.some(m => !["image/png","image/jpeg","image/webp"].includes(m.mime) || !["PENDING","AVAILABLE"].includes(m.state) || (publishing && (m.state !== "AVAILABLE" || !m.public_approved || m.expired)))) fail(409, "GALLERY_MEDIA_UNAVAILABLE");
  }
  private async references(tx: Tx, c: CampusMediaScope, id: string, photos: CampusGalleryPhoto[], usage: "DRAFT" | "PUBLISHED") {
    await tx.$executeRaw`DELETE FROM campus_media_references WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND gallery_id=${id}::uuid AND usage=${usage}`;
    for (const photo of photos.filter(p => p.source === "media"))
      await tx.$executeRaw`INSERT INTO campus_media_references(tenant_id,campus_id,id,asset_id,kind,usage,gallery_id) VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${randomUUID()}::uuid,${photo.id}::uuid,'CAROUSEL',${usage},${id}::uuid)`;
  }
  private async event(tx: Tx, c: CampusMediaScope, member: string, id: string, version: number, action: string, photos?: CampusGalleryPhoto[]) {
    await tx.$executeRaw`INSERT INTO campus_content_events(tenant_id,campus_id,id,kind,gallery_id,actor_membership_id,record_version,action,public_snapshot) VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${randomUUID()}::uuid,'CAROUSEL',${id}::uuid,${member}::uuid,${version},${action},${photos ? JSON.stringify({version,photos}) : null}::jsonb)`;
  }
  editor(c: CampusMediaContext): Promise<{ data: CampusGalleryRow | null; allowLegacyPresets: boolean }> {
    return this.transaction(async (tx) => {
      await this.access(tx, c, "memberships:manage");
      const allowLegacyPresets = await this.presetsAllowed(tx, c);
      const row = await this.find(tx, c);
      return { data: row ? await visibleGallery(tx, c, row, allowLegacyPresets) : null, allowLegacyPresets };
    });
  }
  async list(c: CampusMediaContext): Promise<CampusGalleryRow | null> {
    return (await this.editor(c)).data;
  }
  save(c: CampusMediaContext, value: unknown): Promise<CampusGalleryRow> {
    return this.transaction(async tx => {
      const member = await this.access(tx, c, "content:write"), input = parseCampusGalleryDraft(value);
      if (!input) fail(400, "INVALID_GALLERY_INPUT");
      const allowLegacyPresets = await this.presetsAllowed(tx, c);
      checkPresets(input.photos, allowLegacyPresets);
      const row = await this.find(tx, c, true);
      if ((row?.version ?? 0) !== input.version) fail(409, "GALLERY_VERSION_CONFLICT");
      await this.media(tx, c, input.photos, false);
      const version = input.version + 1, id = row?.id ?? randomUUID(), draft: CampusGalleryDraft = { version, photos: input.photos };
      if (!row) await tx.$executeRaw`INSERT INTO campus_home_galleries(tenant_id,campus_id,id,draft_json,updated_by_membership_id) VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${id}::uuid,${JSON.stringify(draft)}::jsonb,${member}::uuid)`;
      else await tx.$executeRaw`UPDATE campus_home_galleries SET draft_json=${JSON.stringify(draft)}::jsonb,version=${version},updated_by_membership_id=${member}::uuid,updated_at=clock_timestamp() WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid`;
      await this.references(tx, c, id, input.photos, "DRAFT"); await this.event(tx, c, member, id, version, row ? "EDITED" : "CREATED");
      return visibleGallery(tx, c, (await this.find(tx, c))!, allowLegacyPresets);
    });
  }
  command(c: CampusMediaContext, value: unknown): Promise<CampusGalleryRow> {
    return this.transaction(async tx => {
      const member = await this.access(tx, c, "content:publish"), input = parseCampusActivityCommand(value), row = await this.find(tx, c, true);
      if (!input) fail(400, "INVALID_GALLERY_INPUT");
      if (!row) fail(404, "GALLERY_NOT_FOUND");
      if (row.version !== input.version) fail(409, "GALLERY_VERSION_CONFLICT");
      const allowLegacyPresets = await this.presetsAllowed(tx, c);
      const version = row.version + 1;
      if (input.action === "UNPUBLISH") {
        if (row.status !== "PUBLISHED") fail(409, "GALLERY_STATE_CONFLICT");
        await tx.$executeRaw`UPDATE campus_home_galleries SET status='UNPUBLISHED',version=${version},updated_by_membership_id=${member}::uuid,updated_at=clock_timestamp() WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid`;
        await this.references(tx, c, row.id, [], "PUBLISHED"); await this.event(tx, c, member, row.id, version, "UNPUBLISHED");
      } else {
        const draft = view(row).draft;
        checkPresets(draft.photos, allowLegacyPresets);
        if (row.status === "PUBLISHED" && row.published_version === row.version) fail(409, "GALLERY_ALREADY_PUBLISHED");
        if (!draft.photos.length) fail(400, "EMPTY_GALLERY");
        await this.media(tx, c, draft.photos, true);
        await tx.$executeRaw`UPDATE campus_home_galleries SET status='PUBLISHED',version=${version},published_version=${version},published_json=${JSON.stringify(draft.photos)}::jsonb,updated_by_membership_id=${member}::uuid,updated_at=clock_timestamp() WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid`;
        await this.references(tx, c, row.id, draft.photos, "PUBLISHED"); await this.event(tx, c, member, row.id, version, "PUBLISHED", draft.photos);
      }
      return visibleGallery(tx, c, (await this.find(tx, c))!, allowLegacyPresets);
    });
  }
  publicList(c: CampusMediaScope): Promise<PublicCampusGallery> {
    return this.transaction(async tx => {
      if (![c.tenantId, c.campusId].every(campusContentUuid)) fail(404, "GALLERY_NOT_FOUND");
      const campus = await tx.campus.findFirst({ where: { tenantId: c.tenantId, id: c.campusId, status: "ACTIVE", publicProfileRef: { not: null }, tenant: {status:"ACTIVE"} }, select: {id:true} });
      if (!campus) fail(404, "GALLERY_NOT_FOUND");
      const allowLegacyPresets = await this.presetsAllowed(tx, c);
      const row = await this.find(tx, c);
      if (!row || row.published_version === 0) {
        // Older clients synthesize the original campus photographs when configured is false.
        return allowLegacyPresets
          ? { configured: false, version: 0, status: null, photos: [] }
          : { configured: true, version: row?.version ?? 1, status: "UNPUBLISHED", photos: [] };
      }
      if (row.status !== "PUBLISHED") return { configured: true, version: row.version, status: "UNPUBLISHED", photos: [] };
      const snapshot = (await visibleGallery(tx, c, row, allowLegacyPresets)).published;
      if (!snapshot?.length) return { configured: true, version: row.version, status: "UNPUBLISHED", photos: [] };
      const missing = await tx.$queryRaw<{id:string}[]>`SELECT r.asset_id AS id FROM campus_media_references r JOIN campus_media_assets m ON (m.tenant_id,m.campus_id,m.id)=(r.tenant_id,r.campus_id,r.asset_id) WHERE r.tenant_id=${c.tenantId}::uuid AND r.campus_id=${c.campusId}::uuid AND r.gallery_id=${row.id}::uuid AND r.usage='PUBLISHED' AND (m.state<>'AVAILABLE' OR NOT m.public_approved OR (m.expires_on IS NOT NULL AND m.expires_on<(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date))`;
      const refs = await tx.$queryRaw<{asset_id:string}[]>`SELECT asset_id FROM campus_media_references WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND gallery_id=${row.id}::uuid AND usage='PUBLISHED'`;
      if (missing.length || snapshot.some(p => p.source === "media" && !refs.some(r => r.asset_id === p.id))) return { configured: true, version: row.version, status: "UNPUBLISHED", photos: [] };
      return { configured: true, version: row.published_version, status: "PUBLISHED", photos: snapshot };
    });
  }
}
