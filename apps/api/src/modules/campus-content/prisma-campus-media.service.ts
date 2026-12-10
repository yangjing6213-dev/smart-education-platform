import { randomUUID } from "node:crypto";
import {
  campusContentUuid,
  parseCampusMediaUpload,
  parseCampusMediaCommand,
  parseCampusMediaMetadata,
  parseCampusContentLink,
  type CampusContentLinks,
  type CampusLibraryAttachment,
  type CampusMediaRow,
  type CampusMediaReference,
  type CampusMediaMime,
} from "@student-care/contracts";
import type { PrismaClient, Prisma } from "../../generated/prisma/client.js";
import { PrivateCampusMedia, inspectCampusMedia } from "./private-media.js";
import { publishedCampusIntroductions } from "./prisma-campus-introductions.service.js";

export type CampusMediaContext = {
  tenantId: string;
  campusId: string;
  actorId: string;
  capabilities: readonly string[];
};
export type CampusMediaScope = Pick<
  CampusMediaContext,
  "tenantId" | "campusId"
>;
type Database = Prisma.TransactionClient;
type Asset = {
  id: string;
  title: string;
  mime: CampusMediaMime;
  size_bytes: number;
  checksum: string;
  state: "PENDING" | "AVAILABLE" | "ARCHIVED" | "REVOKED" | "DELETED";
  version: number;
  expires_on: Date | null;
  updated_at: Date;
  expired: boolean;
  encrypted_payload?: Buffer;
};
type ReferenceRow = {
  asset_id: string;
  kind: CampusMediaReference["kind"];
  reference_id: string;
  title: string;
  version: number;
  usage: "DRAFT" | "PUBLISHED";
};
const columns =
  "id,title,mime,size_bytes,checksum,state,version,expires_on,updated_at,(expires_on IS NOT NULL AND expires_on<(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date) AS expired";
const MAX_FILES = 200,
  MAX_BYTES = 100 * 1024 * 1024;
function fail(statusCode: number, code: string): never {
  const message =
    statusCode === 403
      ? "当前账号无权管理此校区素材。"
      : statusCode === 404
        ? "素材不存在或暂不可用。"
        : statusCode === 409
          ? "素材、版本或引用已变化，请刷新后核对。"
          : statusCode === 400
            ? "请核对素材内容和填写信息。"
            : "素材服务暂不可用，请稍后重试。";
  throw Object.assign(new Error(message), { statusCode, code });
}
const day = (value: Date | null) =>
  value ? value.toISOString().slice(0, 10) : null;
function referenceMap(rows: ReferenceRow[]) {
  const grouped = new Map<string, Map<string, CampusMediaReference>>();
  for (const row of rows) {
    const items =
        grouped.get(row.asset_id) ?? new Map<string, CampusMediaReference>(),
      key = row.kind + ":" + row.reference_id;
    grouped.set(row.asset_id, items);
    const item = items.get(key) ?? {
      kind: row.kind,
      id: row.reference_id,
      title: row.title,
      version: row.version,
      usage: [],
    };
    if (!item.usage.includes(row.usage)) item.usage.push(row.usage);
    items.set(key, item);
  }
  return new Map([...grouped].map(([id, items]) => [id, [...items.values()]]));
}

export class PrismaCampusMediaService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly encryption: PrivateCampusMedia,
  ) {}
  private async transaction<T>(
    operation: (db: Database) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.prisma.$transaction(operation, {
        isolationLevel: "Serializable",
        timeout: 30000,
      });
    } catch (error) {
      if (typeof error === "object" && error !== null && "statusCode" in error)
        throw error;
      const code =
        typeof error === "object" && error !== null && "code" in error
          ? String(error.code)
          : "";
      if (["P2002", "P2025", "P2034"].includes(code))
        fail(409, "MEDIA_CONFLICT");
      if (
        code === "P2010" &&
        /23505|23514|40001|40P01|55P03/u.test(JSON.stringify(error))
      )
        fail(409, "MEDIA_CONFLICT");
      fail(503, "MEDIA_UNAVAILABLE");
    }
  }
  private async access(
    db: Database,
    c: CampusMediaContext,
    capability: string,
  ): Promise<string> {
    if (
      ![c.tenantId, c.campusId, c.actorId].every(campusContentUuid) ||
      !c.capabilities.includes(capability)
    )
      fail(403, "FORBIDDEN_SCOPE");
    const rows = await db.membershipCampus.findMany({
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
    if (rows.length !== 1) fail(403, "FORBIDDEN_SCOPE");
    return rows[0]!.membershipId;
  }
  private async asset(
    db: Database,
    c: CampusMediaScope,
    id: string,
    lock = false,
    bytes = false,
  ): Promise<Asset> {
    if (!campusContentUuid(id)) fail(400, "INVALID_MEDIA_ID");
    const rows = await db.$queryRawUnsafe<Asset[]>(
      `SELECT ${columns}${bytes ? ",encrypted_payload" : ""} FROM campus_media_assets WHERE tenant_id=$1::uuid AND campus_id=$2::uuid AND id=$3::uuid${lock ? " FOR UPDATE" : ""}`,
      c.tenantId,
      c.campusId,
      id,
    );
    if (rows.length !== 1) fail(404, "MEDIA_NOT_FOUND");
    return rows[0]!;
  }
  private async references(
    db: Database,
    c: CampusMediaScope,
  ): Promise<Map<string, CampusMediaReference[]>> {
    const rows = await db.$queryRaw<
      ReferenceRow[]
    >`SELECT r.asset_id,r.kind,coalesce(r.activity_id,r.teacher_id,r.library_id,r.gallery_id) AS reference_id,coalesce(a.draft_json->>'title',t.name,l.title,CASE WHEN g.id IS NOT NULL THEN '同芯学园动态' END,'未命名内容') AS title,coalesce(a.version,t.version,l.version,g.version) AS version,r.usage
   FROM campus_media_references r
   LEFT JOIN campus_activities a ON a.tenant_id=r.tenant_id AND a.campus_id=r.campus_id AND a.id=r.activity_id
   LEFT JOIN web_teacher_profiles t ON t.tenant_id=r.tenant_id AND t.campus_id=r.campus_id AND t.id=r.teacher_id
   LEFT JOIN staff_library_items l ON l.tenant_id=r.tenant_id AND l.campus_id=r.campus_id AND l.id=r.library_id
   LEFT JOIN campus_home_galleries g ON g.tenant_id=r.tenant_id AND g.campus_id=r.campus_id AND g.id=r.gallery_id
   WHERE r.tenant_id=${c.tenantId}::uuid AND r.campus_id=${c.campusId}::uuid ORDER BY r.asset_id,r.kind,reference_id,r.usage`;
    return referenceMap(rows);
  }
  private view(row: Asset, refs: CampusMediaReference[]): CampusMediaRow {
    const state =
      row.state === "AVAILABLE"
        ? row.expired
          ? "EXPIRED"
          : refs.length
            ? "REFERENCED"
            : "AVAILABLE"
        : row.state === "PENDING" && row.expired
          ? "EXPIRED"
          : row.state;
    return {
      id: row.id,
      title: row.title,
      mime: row.mime,
      sizeBytes: row.size_bytes,
      checksum: row.checksum,
      state,
      version: row.version,
      expiresOn: day(row.expires_on),
      updatedAt: row.updated_at.toISOString(),
      references: refs,
    };
  }
  private async projected(
    db: Database,
    c: CampusMediaScope,
    id: string,
  ): Promise<CampusMediaRow> {
    const row = await this.asset(db, c, id);
    return this.view(row, (await this.references(db, c)).get(row.id) ?? []);
  }
  private version(row: Asset, expected: number) {
    if (row.version !== expected || row.version === 2147483647)
      fail(409, "MEDIA_VERSION_CONFLICT");
  }
  private async event(
    db: Database,
    c: CampusMediaScope,
    member: string,
    row: Pick<Asset, "id" | "version">,
    action: string,
  ) {
    await db.$executeRaw`INSERT INTO campus_content_events(tenant_id,campus_id,id,kind,asset_id,actor_membership_id,record_version,action) VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${randomUUID()}::uuid,'MEDIA',${row.id}::uuid,${member}::uuid,${row.version},${action})`;
  }
  public linkTargets(c:CampusMediaContext):Promise<CampusContentLinks>{
    return this.transaction(async db=>{
      await this.access(db,c,"memberships:manage");
      const teachers=await db.$queryRaw<CampusContentLinks["teachers"]>`SELECT id,name,version,status,photo_asset_id AS "photoAssetId" FROM web_teacher_profiles WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid ORDER BY name,id LIMIT 100`;
      const libraries=await db.$queryRaw<CampusContentLinks["libraries"]>`SELECT l.id,l.title,l.kind,l.version,l.status,ARRAY(SELECT r.asset_id::text FROM campus_media_references r WHERE r.tenant_id=l.tenant_id AND r.campus_id=l.campus_id AND r.library_id=l.id AND r.usage='DRAFT' ORDER BY r.asset_id) AS "assetIds" FROM staff_library_items l WHERE l.tenant_id=${c.tenantId}::uuid AND l.campus_id=${c.campusId}::uuid ORDER BY l.title,l.id LIMIT 1000`;
      return {teachers,libraries};
    });
  }
  public linkTeacher(c:CampusMediaContext,id:string,value:unknown):Promise<{id:string;version:number}>{
    return this.transaction(async db=>{
      const member=await this.access(db,c,"content:write"),input=parseCampusContentLink(value,"teacher");
      if(!campusContentUuid(id)||!input||!("assetId" in input))fail(400,"INVALID_PHOTO_LINK");
      const rows=await db.$queryRaw<{version:number;status:string}[]>`SELECT version,status FROM web_teacher_profiles WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${id}::uuid FOR UPDATE`;
      const row=rows[0];if(!row)fail(404,"TEACHER_NOT_FOUND");
      if(row.version!==input.version)fail(409,"TEACHER_VERSION_CONFLICT");
      if(row.status==="PUBLISHED"&&!c.capabilities.includes("content:publish"))fail(403,"FORBIDDEN_SCOPE");
      if(input.assetId){const asset=await this.asset(db,c,input.assetId,true);if(asset.mime!=="image/png"||!["PENDING","AVAILABLE"].includes(asset.state))fail(409,"PHOTO_UNAVAILABLE");}
      await db.$executeRaw`UPDATE web_teacher_profiles SET photo_asset_id=${input.assetId}::uuid,version=version+1,updated_by=${c.actorId}::uuid,updated_at=clock_timestamp() WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${id}::uuid`;
      await db.$executeRaw`INSERT INTO web_community_events(id,tenant_id,campus_id,record_id,kind,action,version,actor_id) VALUES(${randomUUID()}::uuid,${c.tenantId}::uuid,${c.campusId}::uuid,${id}::uuid,'TEACHER','PHOTO_SAVED',${row.version+1},${c.actorId}::uuid)`;
      if(input.assetId)await this.event(db,c,member,{id:input.assetId,version:(await this.asset(db,c,input.assetId)).version},"REFERENCE_CHANGED");
      return {id,version:row.version+1};
    });
  }
  public linkLibrary(c:CampusMediaContext,id:string,value:unknown):Promise<{id:string;version:number}>{
    return this.transaction(async db=>{
      const member=await this.access(db,c,"library:manage"),input=parseCampusContentLink(value,"library");
      if(!campusContentUuid(id)||!input||!("assetIds" in input))fail(400,"INVALID_ATTACHMENT_LINK");
      const rows=await db.$queryRaw<{version:number;status:string}[]>`SELECT version,status FROM staff_library_items WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${id}::uuid FOR UPDATE`;
      const row=rows[0];if(!row)fail(404,"LIBRARY_NOT_FOUND");
      if(row.version!==input.version)fail(409,"LIBRARY_VERSION_CONFLICT");
      for(const fileId of [...input.assetIds].sort()){const asset=await this.asset(db,c,fileId,true);if(asset.state!=="AVAILABLE"||asset.expired)fail(409,"ATTACHMENT_UNAVAILABLE");}
      await db.$executeRaw`DELETE FROM campus_media_references WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND library_id=${id}::uuid`;
      for(const fileId of input.assetIds){
        for(const usage of row.status==="PUBLISHED"?["DRAFT","PUBLISHED"]:["DRAFT"])
          await db.$executeRaw`INSERT INTO campus_media_references(tenant_id,campus_id,id,asset_id,kind,usage,library_id) VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${randomUUID()}::uuid,${fileId}::uuid,'FAMILY_GUIDE',${usage},${id}::uuid)`;
      }
      await db.$executeRaw`UPDATE staff_library_items SET version=version+1 WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${id}::uuid`;
      await db.$executeRaw`INSERT INTO campus_content_events(tenant_id,campus_id,id,kind,library_id,actor_membership_id,record_version,action) VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${randomUUID()}::uuid,'LIBRARY',${id}::uuid,${member}::uuid,${row.version+1},'ATTACHMENT_LINKED')`;
      return {id,version:row.version+1};
    });
  }
  private async staffLibrary(db:Database,c:CampusMediaContext,id:string):Promise<string>{
    if(![c.tenantId,c.campusId,c.actorId,id].every(campusContentUuid)||!c.capabilities.includes("library:read"))fail(403,"FORBIDDEN_SCOPE");
    const members=await db.membershipCampus.findMany({where:{tenantId:c.tenantId,campusId:c.campusId,campus:{status:"ACTIVE"},membership:{userId:c.actorId,role:"STAFF",status:"ACTIVE",user:{status:"ACTIVE"},tenant:{status:"ACTIVE"}}},select:{membershipId:true},take:2});
    if(members.length!==1)fail(403,"FORBIDDEN_SCOPE");
    const membershipId=members[0]!.membershipId;
    const rows=await db.$queryRaw<{id:string}[]>`SELECT l.id FROM staff_library_items l WHERE l.tenant_id=${c.tenantId}::uuid AND l.campus_id=${c.campusId}::uuid AND l.id=${id}::uuid AND l.status='PUBLISHED' AND l.expires_on>=(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date AND (l.scope='CAMPUS' OR EXISTS(SELECT 1 FROM membership_classes mc WHERE mc.tenant_id=l.tenant_id AND mc.campus_id=l.campus_id AND mc.membership_id=${membershipId}::uuid AND mc.class_ref=l.class_ref)) FOR SHARE`;
    if(rows.length!==1)fail(404,"LIBRARY_NOT_FOUND");
    return membershipId;
  }
  public libraryAttachments(c:CampusMediaContext,id:string):Promise<CampusLibraryAttachment[]>{
    return this.transaction(async db=>{
      await this.staffLibrary(db,c,id);
      return db.$queryRaw<CampusLibraryAttachment[]>`SELECT m.id,m.title,m.mime,m.size_bytes AS "sizeBytes" FROM campus_media_assets m JOIN campus_media_references r ON (r.tenant_id,r.campus_id,r.asset_id)=(m.tenant_id,m.campus_id,m.id) WHERE m.tenant_id=${c.tenantId}::uuid AND m.campus_id=${c.campusId}::uuid AND r.library_id=${id}::uuid AND r.usage='PUBLISHED' AND m.state='AVAILABLE' AND (m.expires_on IS NULL OR m.expires_on>=(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date) ORDER BY m.title,m.id LIMIT 8`;
    });
  }
  public readLibraryAttachment(c:CampusMediaContext,id:string,fileId:string){
    return this.transaction(async db=>{
      const member=await this.staffLibrary(db,c,id);
      if(!campusContentUuid(fileId))fail(404,"MEDIA_NOT_FOUND");
      const refs=await db.$queryRaw<{id:string}[]>`SELECT id FROM campus_media_references WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND library_id=${id}::uuid AND asset_id=${fileId}::uuid AND usage='PUBLISHED'`;
      if(refs.length!==1)fail(404,"MEDIA_NOT_FOUND");
      const row=await this.asset(db,c,fileId,false,true);
      if(row.state!=="AVAILABLE"||row.expired)fail(404,"MEDIA_NOT_FOUND");
      const bytes=this.encryption.open(row.encrypted_payload!,{...c,fileId},row.checksum);
      await this.event(db,c,member,row,"FILE_READ");
      return {bytes,mime:row.mime,title:row.title,checksum:row.checksum};
    });
  }
  public list(c: CampusMediaContext): Promise<CampusMediaRow[]> {
    return this.transaction(async (db) => {
      await this.access(db, c, "memberships:manage");
      const rows = await db.$queryRawUnsafe<Asset[]>(
          `SELECT ${columns} FROM campus_media_assets WHERE tenant_id=$1::uuid AND campus_id=$2::uuid ORDER BY updated_at DESC,id`,
          c.tenantId,
          c.campusId,
        ),
        refs = await this.references(db, c);
      return rows.map((row) => this.view(row, refs.get(row.id) ?? []));
    });
  }
  public upload(
    c: CampusMediaContext,
    value: unknown,
  ): Promise<CampusMediaRow> {
    return this.transaction(async (db) => {
      const member = await this.access(db, c, "content:write"),
        input = parseCampusMediaUpload(value);
      if (!input) fail(400, "INVALID_MEDIA_INPUT");
      const bytes = Buffer.from(input.base64, "base64"),
        verified = inspectCampusMedia(input.mime, bytes);
      await db.$executeRawUnsafe("SET LOCAL lock_timeout='3s'");
      await db.$queryRaw`SELECT 1::int AS locked FROM pg_advisory_xact_lock(hashtext(${c.tenantId}),hashtext(${c.campusId}))`;
      const duplicates = await db.$queryRaw<
        { id: string }[]
      >`SELECT id FROM campus_media_assets WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND (checksum=${verified.checksum} OR id=${input.id}::uuid) LIMIT 1`;
      if (duplicates.length) fail(409, "DUPLICATE_MEDIA");
      const capacity = await db.$queryRaw<
        { files: number; bytes: bigint }[]
      >`SELECT count(*)::int AS files,coalesce(sum(size_bytes),0)::bigint AS bytes FROM campus_media_assets WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid`;
      if (
        capacity[0]!.files >= MAX_FILES ||
        Number(capacity[0]!.bytes) + bytes.length > MAX_BYTES
      )
        fail(409, "MEDIA_CAPACITY_REACHED");
      const encrypted = this.encryption.seal(
        bytes,
        { ...c, fileId: input.id },
        verified.checksum,
      );
      await db.$executeRaw`INSERT INTO campus_media_assets(tenant_id,campus_id,id,title,mime,size_bytes,checksum,encrypted_payload,expires_on,uploaded_by_membership_id) VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${input.id}::uuid,${input.title},${input.mime},${bytes.length},${verified.checksum},${encrypted},${input.expiresOn}::date,${member}::uuid)`;
      await this.event(db, c, member, { id: input.id, version: 1 }, "UPLOADED");
      return this.projected(db, c, input.id);
    });
  }
  public metadata(
    c: CampusMediaContext,
    id: string,
    value: unknown,
  ): Promise<CampusMediaRow> {
    return this.transaction(async (db) => {
      const member = await this.access(db, c, "content:write"),
        input = parseCampusMediaMetadata(value);
      if (!input) fail(400, "INVALID_MEDIA_INPUT");
      const row = await this.asset(db, c, id, true);
      this.version(row, input.version);
      if (row.state === "DELETED") fail(409, "MEDIA_STATE_CONFLICT");
      if (row.title === input.title && day(row.expires_on) === input.expiresOn)
        return this.projected(db, c, id);
      await db.$executeRaw`UPDATE campus_media_assets SET title=${input.title},expires_on=${input.expiresOn}::date,version=version+1,updated_at=clock_timestamp() WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${id}::uuid`;
      await this.event(
        db,
        c,
        member,
        { id, version: row.version + 1 },
        "EDITED",
      );
      return this.projected(db, c, id);
    });
  }
  public command(
    c: CampusMediaContext,
    id: string,
    value: unknown,
  ): Promise<CampusMediaRow> {
    return this.transaction(async (db) => {
      const input = parseCampusMediaCommand(value);
      if (!input) fail(400, "INVALID_MEDIA_INPUT");
      const member = await this.access(
          db,
          c,
          input.action === "APPROVE" ? "content:publish" : "content:write",
        ),
        row = await this.asset(db, c, id, true);
      this.version(row, input.version);
      const transitions = {
        APPROVE: { from: ["PENDING"], to: "AVAILABLE", event: "APPROVED" },
        ARCHIVE: {
          from: ["PENDING", "AVAILABLE", "REVOKED"],
          to: "ARCHIVED",
          event: "ARCHIVED",
        },
        REVOKE: { from: ["AVAILABLE"], to: "REVOKED", event: "REVOKED" },
        SOFT_DELETE: {
          from: ["PENDING", "AVAILABLE", "ARCHIVED", "REVOKED"],
          to: "DELETED",
          event: "SOFT_DELETED",
        },
        RESTORE: {
          from: ["ARCHIVED", "REVOKED", "DELETED"],
          to: "PENDING",
          event: "RESTORED",
        },
      };
      const transition = transitions[input.action];
      if (!transition.from.includes(row.state))
        fail(409, "MEDIA_STATE_CONFLICT");
      if (input.action === "APPROVE" && row.expired) fail(409, "MEDIA_EXPIRED");
      if (["ARCHIVE", "REVOKE", "SOFT_DELETE"].includes(input.action)) {
        const actual = await db.$queryRaw<
          { used: boolean }[]
        >`SELECT (EXISTS(SELECT 1 FROM campus_media_references WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND asset_id=${id}::uuid) OR EXISTS(SELECT 1 FROM web_teacher_profiles WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND photo_asset_id=${id}::uuid)
          OR EXISTS(SELECT 1 FROM meal_plan_photos WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND asset_id=${id}::uuid)) AS used`;
        if (actual[0]?.used) fail(409, "MEDIA_REFERENCED");
      }
      if (input.action === "APPROVE")
        await db.$executeRaw`UPDATE campus_media_assets SET state='AVAILABLE',confirmed_by_membership_id=${member}::uuid,confirmed_at=clock_timestamp(),public_approved=(mime<>'application/pdf'),version=version+1,updated_at=clock_timestamp() WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${id}::uuid`;
      else if (input.action === "RESTORE")
        await db.$executeRaw`UPDATE campus_media_assets SET state='PENDING',confirmed_by_membership_id=null,confirmed_at=null,public_approved=false,version=version+1,updated_at=clock_timestamp() WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${id}::uuid`;
      else
        await db.$executeRaw`UPDATE campus_media_assets SET state=${transition.to},version=version+1,updated_at=clock_timestamp() WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${id}::uuid`;
      await this.event(
        db,
        c,
        member,
        { id, version: row.version + 1 },
        transition.event,
      );
      return this.projected(db, c, id);
    });
  }
  public read(
    c: CampusMediaContext,
    id: string,
  ): Promise<{
    bytes: Buffer;
    mime: CampusMediaMime;
    title: string;
    checksum: string;
  }> {
    return this.transaction(async (db) => {
      const member = await this.access(db, c, "memberships:manage"),
        row = await this.asset(db, c, id, false, true);
      if (row.state === "DELETED") fail(404, "MEDIA_NOT_FOUND");
      const bytes = this.encryption.open(
        row.encrypted_payload!,
        { ...c, fileId: id },
        row.checksum,
      );
      await this.event(db, c, member, row, "FILE_READ");
      return {
        bytes,
        mime: row.mime,
        title: row.title,
        checksum: row.checksum,
      };
    });
  }
  public publicIntroductionPhoto(c: CampusMediaScope, campusId: string) {
    return this.transaction(async (db) => {
      const [published] = await publishedCampusIntroductions(db, c.tenantId, campusId);
      if (!published?.photo_id) fail(404, "MEDIA_NOT_FOUND");
      const scope = { tenantId: c.tenantId, campusId: published.id };
      const row = await this.asset(db, scope, published.photo_id, false, true);
      return {
        bytes: this.encryption.open(row.encrypted_payload!, { ...scope, fileId: row.id }, row.checksum),
        mime: row.mime,
      };
    });
  }

  public publicImage(
    c: CampusMediaScope,
    id: string,
  ): Promise<{
    bytes: Buffer;
    mime: CampusMediaMime;
    title: string;
    checksum: string;
  }> {
    return this.transaction(async (db) => {
      if (![c.tenantId, c.campusId, id].every(campusContentUuid))
        fail(404, "MEDIA_NOT_FOUND");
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
      if (!campus) fail(404, "MEDIA_NOT_FOUND");
      const rows = await db.$queryRaw<
        { id: string }[]
      >`SELECT m.id FROM campus_media_assets m WHERE m.tenant_id=${c.tenantId}::uuid AND m.campus_id=${c.campusId}::uuid AND m.id=${id}::uuid AND m.state='AVAILABLE' AND m.public_approved AND m.mime<>'application/pdf' AND (m.expires_on IS NULL OR m.expires_on>=(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date)
   AND (EXISTS(SELECT 1 FROM campus_media_references r WHERE r.tenant_id=m.tenant_id AND r.campus_id=m.campus_id AND r.asset_id=m.id AND r.usage='PUBLISHED' AND (
    (r.kind='ACTIVITY' AND EXISTS(SELECT 1 FROM campus_activities a WHERE a.tenant_id=r.tenant_id AND a.campus_id=r.campus_id AND a.id=r.activity_id AND a.status='PUBLISHED' AND a.published_json @> ${JSON.stringify({ images: [{ id: id.toLowerCase() }] })}::jsonb))
    OR (r.kind='TEACHER_INTRO' AND m.mime IN ('image/png','image/jpeg','image/webp') AND EXISTS(SELECT 1 FROM web_teacher_profiles t WHERE t.tenant_id=r.tenant_id AND t.campus_id=r.campus_id AND t.id=r.teacher_id AND t.status='PUBLISHED' AND t.photo_asset_id=m.id))
    OR (r.kind='CAROUSEL' AND m.mime IN ('image/png','image/jpeg','image/webp') AND EXISTS(SELECT 1 FROM campus_home_galleries g WHERE g.tenant_id=r.tenant_id AND g.campus_id=r.campus_id AND g.id=r.gallery_id AND g.status='PUBLISHED' AND g.published_json @> ${JSON.stringify([{source:"media",id:id.toLowerCase()}])}::jsonb))))
    OR EXISTS(SELECT 1 FROM meal_plan_photos p JOIN meal_plans mp ON (mp.tenant_id,mp.campus_id,mp.id)=(p.tenant_id,p.campus_id,p.meal_plan_id)
      WHERE (p.tenant_id,p.campus_id,p.asset_id)=(m.tenant_id,m.campus_id,m.id) AND mp.publish_status='PUBLISHED' AND mp.published_at IS NOT NULL))`;
      if (rows.length !== 1) fail(404, "MEDIA_NOT_FOUND");
      const row = await this.asset(db, c, id, false, true);
      return {
        bytes: this.encryption.open(
          row.encrypted_payload!,
          { ...c, fileId: id },
          row.checksum,
        ),
        mime: row.mime,
        title: row.title,
        checksum: row.checksum,
      };
    });
  }
}
