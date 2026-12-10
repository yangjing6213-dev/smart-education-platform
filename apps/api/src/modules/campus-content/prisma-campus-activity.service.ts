import { randomUUID } from "node:crypto";
import {
  parseCampusActivityDraft,
  parseCampusActivityCommand,
  parsePublicCampusActivity,
  campusContentUuid,
  type CampusActivityDraft,
  type CampusActivityRow,
  type PublicCampusActivity,
} from "@student-care/contracts";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import type {
  CampusMediaContext,
  CampusMediaScope,
} from "./prisma-campus-media.service.js";
type Database = Prisma.TransactionClient;
type Activity = {
  id: string;
  version: number;
  status: "DRAFT" | "PUBLISHED" | "UNPUBLISHED";
  draft_json: unknown;
  published_json: unknown;
  published_version: number;
  published_at: Date | null;
  updated_at: Date;
};
type Media = {
  id: string;
  mime: string;
  state: string;
  public_approved: boolean;
  expired: boolean;
};
const object = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
function fail(statusCode: number, code: string): never {
  throw Object.assign(
    new Error(
      statusCode === 403
        ? "当前账号无权管理此校区活动。"
        : statusCode === 404
          ? "活动不存在或不在可见范围内。"
          : statusCode === 409
            ? "活动、版本或素材已变化，请刷新后核对。"
            : statusCode === 400
              ? "请核对活动内容。"
              : "活动服务暂不可用，请稍后重试。",
    ),
    { statusCode, code },
  );
}
function draftOf(row: Activity): CampusActivityDraft {
  if (!object(row.draft_json)) fail(503, "ACTIVITY_UNAVAILABLE");
  const draft = parseCampusActivityDraft({
    ...row.draft_json,
    id: row.id,
    version: row.version,
  });
  if (!draft) fail(503, "ACTIVITY_UNAVAILABLE");
  return draft;
}
function publicOf(value: unknown): PublicCampusActivity {
  const result = parsePublicCampusActivity(value);
  if (!result) fail(503, "ACTIVITY_UNAVAILABLE");
  return result;
}
function view(row: Activity): CampusActivityRow {
  return {
    id: row.id,
    version: row.version,
    status: row.status,
    draft: draftOf(row),
    published:
      row.published_json === null ? null : publicOf(row.published_json),
    updatedAt: row.updated_at.toISOString(),
  };
}

export class PrismaCampusActivityService {
  constructor(private readonly prisma: PrismaClient) {}
  private async transaction<T>(
    operation: (db: Database) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.prisma.$transaction(operation, {
        isolationLevel: "Serializable",
        timeout: 30000,
      });
    } catch (error) {
      if (object(error) && "statusCode" in error) throw error;
      const code = object(error) ? String(error.code ?? "") : "";
      if (
        ["P2002", "P2025", "P2034"].includes(code) ||
        (code === "P2010" &&
          /23505|23514|40001|40P01|55P03/u.test(JSON.stringify(error)))
      )
        fail(409, "ACTIVITY_CONFLICT");
      fail(503, "ACTIVITY_UNAVAILABLE");
    }
  }
  private async access(
    db: Database,
    c: CampusMediaContext,
    capability: string,
  ) {
    if (
      ![c.tenantId, c.campusId, c.actorId].every(campusContentUuid) ||
      !c.capabilities.includes(capability)
    )
      fail(403, "FORBIDDEN_SCOPE");
    const members = await db.membershipCampus.findMany({
      where: {
        tenantId: c.tenantId,
        campusId: c.campusId,
        campus: { status: "ACTIVE" },
        membership: {
          userId: c.actorId,
          role: "INSTITUTION_ADMIN",
          status: "ACTIVE",
          user: { status: "ACTIVE" },
          tenant: { status: "ACTIVE" },
        },
      },
      select: { membershipId: true },
      take: 2,
    });
    if (members.length !== 1) fail(403, "FORBIDDEN_SCOPE");
    return members[0]!.membershipId;
  }
  private async find(
    db: Database,
    c: CampusMediaScope,
    id: string,
    lock = false,
  ) {
    const rows = await db.$queryRawUnsafe<Activity[]>(
      `SELECT id,status,version,draft_json,published_json,published_version,published_at,updated_at FROM campus_activities WHERE tenant_id=$1::uuid AND campus_id=$2::uuid AND id=$3::uuid${lock ? " FOR UPDATE" : ""}`,
      c.tenantId,
      c.campusId,
      id,
    );
    return rows[0];
  }
  private async images(
    db: Database,
    c: CampusMediaScope,
    draft: CampusActivityDraft,
    publishing = false,
  ): Promise<Media[]> {
    if (!draft.images.length) return [];
    const rows = await db.$queryRawUnsafe<Media[]>(
      `SELECT id,mime,state,public_approved,(expires_on IS NOT NULL AND expires_on<(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date) AS expired FROM campus_media_assets WHERE tenant_id=$1::uuid AND campus_id=$2::uuid AND id IN (SELECT value::uuid FROM jsonb_array_elements_text($3::jsonb)) ORDER BY id FOR UPDATE`,
      c.tenantId,
      c.campusId,
      JSON.stringify(draft.images.map((image) => image.id)),
    );
    if (
      rows.length !== draft.images.length ||
      rows.filter(row => row.mime === "video/mp4").length > 1 ||
      rows.some(
        (row) =>
          !["image/png", "image/jpeg", "image/webp", "video/mp4"].includes(row.mime) ||
          !["PENDING", "AVAILABLE"].includes(row.state) ||
          (publishing &&
            (row.state !== "AVAILABLE" || !row.public_approved || row.expired)),
      )
    )
      fail(409, "ACTIVITY_MEDIA_UNAVAILABLE");
    return rows;
  }
  private async references(
    db: Database,
    c: CampusMediaScope,
    id: string,
    images: CampusActivityDraft["images"],
    usage: "DRAFT" | "PUBLISHED",
  ) {
    await db.$executeRaw`DELETE FROM campus_media_references WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND activity_id=${id}::uuid AND usage=${usage}`;
    for (const image of images)
      await db.$executeRaw`INSERT INTO campus_media_references(tenant_id,campus_id,id,asset_id,kind,usage,activity_id) VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${randomUUID()}::uuid,${image.id}::uuid,'ACTIVITY',${usage},${id}::uuid)`;
  }
  private async event(
    db: Database,
    c: CampusMediaScope,
    member: string,
    id: string,
    version: number,
    action: string,
    snapshot: PublicCampusActivity | null = null,
  ) {
    await db.$executeRaw`INSERT INTO campus_content_events(tenant_id,campus_id,id,kind,activity_id,actor_membership_id,record_version,action,public_snapshot) VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${randomUUID()}::uuid,'ACTIVITY',${id}::uuid,${member}::uuid,${version},${action},${snapshot ? JSON.stringify(snapshot) : null}::jsonb)`;
  }
  public list(c: CampusMediaContext): Promise<CampusActivityRow[]> {
    return this.transaction(async (db) => {
      await this.access(db, c, "memberships:manage");
      const rows = await db.$queryRaw<
        Activity[]
      >`SELECT id,status,version,draft_json,published_json,published_version,published_at,updated_at FROM campus_activities WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid ORDER BY updated_at DESC,id`;
      return rows.map(view);
    });
  }
  public save(
    c: CampusMediaContext,
    value: unknown,
  ): Promise<CampusActivityRow> {
    return this.transaction(async (db) => {
      const member = await this.access(db, c, "content:write"),
        raw = parseCampusActivityDraft(value);
      if (!raw) fail(400, "INVALID_ACTIVITY_INPUT");
      const input = {
          ...raw,
          id: raw.id.toLowerCase(),
          images: raw.images.map((image) => ({
            ...image,
            id: image.id.toLowerCase(),
          })),
        },
        current = await this.find(db, c, input.id, true);
      if (input.version === 0 && current)
        fail(409, "ACTIVITY_VERSION_CONFLICT");
      if (input.version > 0 && !current) fail(404, "ACTIVITY_NOT_FOUND");
      if (
        current &&
        (current.version !== input.version || current.version === 2147483647)
      )
        fail(409, "ACTIVITY_VERSION_CONFLICT");
      await this.images(db, c, input);
      const version = (current?.version ?? 0) + 1,
        draft = { ...input, version };
      if (!current)
        await db.$executeRaw`INSERT INTO campus_activities(tenant_id,campus_id,id,draft_json,updated_by_membership_id) VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${input.id}::uuid,${JSON.stringify(draft)}::jsonb,${member}::uuid)`;
      else
        await db.$executeRaw`UPDATE campus_activities SET draft_json=${JSON.stringify(draft)}::jsonb,version=${version},updated_by_membership_id=${member}::uuid,updated_at=clock_timestamp() WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${input.id}::uuid`;
      await this.references(db, c, input.id, input.images, "DRAFT");
      await this.event(
        db,
        c,
        member,
        input.id,
        version,
        current ? "EDITED" : "CREATED",
      );
      return view((await this.find(db, c, input.id))!);
    });
  }
  public command(
    c: CampusMediaContext,
    id: string,
    value: unknown,
  ): Promise<CampusActivityRow> {
    return this.transaction(async (db) => {
      const member = await this.access(db, c, "content:publish"),
        input = parseCampusActivityCommand(value);
      if (!input || !campusContentUuid(id)) fail(400, "INVALID_ACTIVITY_INPUT");
      const row = await this.find(db, c, id, true);
      if (!row) fail(404, "ACTIVITY_NOT_FOUND");
      if (row.version !== input.version || row.version === 2147483647)
        fail(409, "ACTIVITY_VERSION_CONFLICT");
      const version = row.version + 1;
      if (input.action === "UNPUBLISH") {
        if (row.status !== "PUBLISHED") fail(409, "ACTIVITY_STATE_CONFLICT");
        await db.$executeRaw`UPDATE campus_activities SET status='UNPUBLISHED',version=${version},updated_by_membership_id=${member}::uuid,updated_at=clock_timestamp() WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${id}::uuid`;
        await this.references(db, c, row.id, [], "PUBLISHED");
        await this.event(db, c, member, row.id, version, "UNPUBLISHED");
      } else {
        if (row.status === "PUBLISHED" && row.published_version === row.version)
          fail(409, "ACTIVITY_ALREADY_PUBLISHED");
        const draft = draftOf(row),
          media = await this.images(db, c, draft, true),
          publishedAt = new Date();
        const snapshot: PublicCampusActivity = {
          id: row.id,
          version,
          title: draft.title,
          summary: draft.summary,
          body: draft.body,
          startDate: draft.startDate,
          endDate: draft.endDate,
          location: draft.location,
          images: draft.images.map((image) => ({
            id: image.id,
            alt: image.alt,
            mime: media.find((file) => file.id === image.id)!
              .mime as PublicCampusActivity["images"][number]["mime"],
          })),
          publishedAt: publishedAt.toISOString(),
        };
        publicOf(snapshot);
        await db.$executeRaw`UPDATE campus_activities SET status='PUBLISHED',version=${version},published_version=${version},published_json=${JSON.stringify(snapshot)}::jsonb,published_at=${publishedAt},updated_by_membership_id=${member}::uuid,updated_at=clock_timestamp() WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${id}::uuid`;
        await this.references(db, c, row.id, draft.images, "PUBLISHED");
        await this.event(db, c, member, row.id, version, "PUBLISHED", snapshot);
      }
      return view((await this.find(db, c, row.id))!);
    });
  }
  public publicList(c: CampusMediaScope): Promise<PublicCampusActivity[]> {
    return this.transaction(async (db) => {
      if (![c.tenantId, c.campusId].every(campusContentUuid))
        fail(404, "ACTIVITY_NOT_FOUND");
      const campus = await db.campus.findFirst({
        where: {
          tenantId: c.tenantId,
          id: c.campusId,
          status: "ACTIVE",
          publicProfileRef: { not: null },
          tenant: { status: "ACTIVE" },
        },
        select: { id: true },
      });
      if (!campus) fail(404, "ACTIVITY_NOT_FOUND");
      const rows = await db.$queryRaw<
        { published_json: unknown }[]
      >`SELECT a.published_json FROM campus_activities a WHERE a.tenant_id=${c.tenantId}::uuid AND a.campus_id=${c.campusId}::uuid AND a.status='PUBLISHED' AND a.published_version>0 AND a.published_json->>'version'=a.published_version::text
   AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(a.published_json->'images') image WHERE NOT EXISTS(
    SELECT 1 FROM campus_media_assets m JOIN campus_media_references r ON r.tenant_id=m.tenant_id AND r.campus_id=m.campus_id AND r.asset_id=m.id AND r.activity_id=a.id AND r.kind='ACTIVITY' AND r.usage='PUBLISHED'
    WHERE m.tenant_id=a.tenant_id AND m.campus_id=a.campus_id AND m.id=(image->>'id')::uuid AND m.state='AVAILABLE' AND m.public_approved AND m.mime=image->>'mime' AND m.mime IN ('image/png','image/jpeg','image/webp','video/mp4') AND (m.expires_on IS NULL OR m.expires_on>=(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date))) ORDER BY a.published_at DESC,a.id`;
      return rows.map((row) => publicOf(row.published_json));
    });
  }
}
