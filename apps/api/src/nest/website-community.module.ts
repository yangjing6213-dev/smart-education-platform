import {
  Body,
  Controller,
  Get,
  Header,
  HttpException,
  Inject,
  Module,
  Param,
  Post,
  Req,
  Res,
  type DynamicModule,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { resolveAuthContext } from "@student-care/auth";
import {
  communityRecord,
  communityUuid,
  parseTeacherInput,
  parseParentReviewInput,
  parseReviewDecision,
  publicReview,
  publicTeacher,
  resolveWebsiteIdentity,
  type TeacherInput,
  type ParentReviewInput,
  type ReviewDecision,
  type ManagedCommunity,
  type PublicCommunity,
} from "@student-care/contracts";
import { Prisma, type PrismaClient } from "../generated/prisma/client.js";
import {
  PUBLIC_MEAL_SCOPE_PROVIDER,
  TRUSTED_AUTH_PROVIDER,
  type ApiAppOptions,
  type ApiHttpRequest,
  type PublicMealScopeProvider,
  type TrustedAuthProvider,
} from "./api-tokens.js";
import type { MealScope } from "../modules/meals/meal.service.js";
import type {PrismaCampusMediaService} from "../modules/campus-content/prisma-campus-media.service.js";

export interface CommunityContext {
  actorId: string;
  role: "parent" | "admin";
  scopes: MealScope[];
}
export interface WebsiteCommunityOperations {
  list(ctx: CommunityContext): Promise<ManagedCommunity>;
  publicList(scope: MealScope): Promise<PublicCommunity>;
  teacher(ctx: CommunityContext, id: string, campus: string, input: TeacherInput): Promise<void>;
  photo(ctx: CommunityContext, id: string, version: number, photo: Buffer): Promise<void>;
  readPhoto(scopes: MealScope[], id: string, published: boolean, actorId?:string): Promise<Buffer | undefined>;
  review(
    ctx: CommunityContext,
    id: string,
    campus: string,
    input: ParentReviewInput,
  ): Promise<void>;
  decide(ctx: CommunityContext, id: string, input: ReviewDecision): Promise<void>;
  withdraw(ctx: CommunityContext, id: string, version: number): Promise<void>;
}
const OPERATIONS = Symbol("WEBSITE_COMMUNITY");
function reject(status: number, code: string): never {
  throw new HttpException(
    { error: { code, message: "请求未完成，请检查权限或刷新后重试。" } },
    status,
  );
}
function scopeFilter(scopes: MealScope[]) {
  if (!scopes.length) return Prisma.sql`false`;
  return Prisma.sql`(${Prisma.join(
    scopes.map(
      (s) => Prisma.sql`(tenant_id = ${s.tenantId}::uuid AND campus_id = ${s.campusId}::uuid)`,
    ),
    " OR ",
  )})`;
}
function targetScope(ctx: CommunityContext, campus: string) {
  const scope = ctx.scopes.find((s) => s.campusId === campus);
  if (!scope) reject(404, "NOT_FOUND");
  return scope;
}
function validPhoto(b: Buffer): boolean {
  if (
    b.length < 33 ||
    b.length > 3145728 ||
    !b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
    b.toString("ascii", 12, 16) !== "IHDR"
  )
    return false;
  const w = b.readUInt32BE(16),
    h = b.readUInt32BE(20);
  return w > 0 && h > 0 && w <= 6000 && h <= 6000 && w * h <= 16000000;
}
@Controller()
class WebsiteCommunityController {
  constructor(
    @Inject(OPERATIONS) private readonly ops: WebsiteCommunityOperations,
    @Inject(TRUSTED_AUTH_PROVIDER) private readonly trusted: TrustedAuthProvider,
    @Inject(PUBLIC_MEAL_SCOPE_PROVIDER) private readonly publicScope: PublicMealScopeProvider,
  ) {}
  private clean(r: ApiHttpRequest, publicRead = false) {
    if (
      ["x-tenant-id", "x-campus-id", "x-user-id", "x-member-id", "x-actor-id", "x-role"].some(
        (h) => r.headers[h] !== undefined,
      ) ||
      (publicRead
        ? Object.keys(r.query).length !== 1 || !Object.hasOwn(r.query, "public_ref")
        : Object.keys(r.query).length !== 0)
    )
      reject(400, "INVALID_SCOPE");
  }
  private async context(r: ApiHttpRequest, role: "parent" | "admin"): Promise<CommunityContext> {
    this.clean(r);
    const auth = resolveAuthContext(await this.trusted(r));
    if (!auth.ok) reject(401, "UNAUTHENTICATED");
    const identity = resolveWebsiteIdentity({
      ...auth.context.identity,
      memberships: auth.context.memberships,
    });
    if (identity?.role !== role) reject(403, "FORBIDDEN_ROLE");
    const scopes = auth.context.memberships
      .filter(
        (m) =>
          m.status === "ACTIVE" &&
          m.capabilities.includes(role === "admin" ? "memberships:manage" : "binding:read"),
      )
      .flatMap((m) => m.campus_ids.map((campusId) => ({ tenantId: m.tenant_id, campusId })));
    if (!scopes.length) reject(403, "FORBIDDEN_SCOPE");
    return { actorId: auth.context.identity.actor_id, role, scopes };
  }
  private async run<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof HttpException) throw e;
      reject(503, "COMMUNITY_UNAVAILABLE");
    }
  }
  @Get("public/community")
  @Header("Cache-Control", "no-store")
  async publicList(@Req() r: ApiHttpRequest) {
    this.clean(r, true);
    const scope = await this.publicScope(r);
    if (!scope) reject(403, "FORBIDDEN_SCOPE");
    return { data: await this.run(() => this.ops.publicList(scope)) };
  }
  @Get("admin/community")
  @Header("Cache-Control", "private, no-store")
  async adminList(@Req() r: ApiHttpRequest) {
    const ctx = await this.context(r, "admin");
    return { data: await this.run(() => this.ops.list(ctx)) };
  }
  @Get("parent/community")
  @Header("Cache-Control", "private, no-store")
  async parentList(@Req() r: ApiHttpRequest) {
    const ctx = await this.context(r, "parent");
    return { data: await this.run(() => this.ops.list(ctx)) };
  }
  @Post("admin/community/teachers/:id")
  @Header("Cache-Control", "private, no-store")
  async teacher(@Req() r: ApiHttpRequest, @Param("id") id: string, @Body() body: unknown) {
    const ctx = await this.context(r, "admin");
    if (!communityUuid(id) || !communityRecord(body) || !communityUuid(body.campus_id))
      reject(400, "INVALID_TEACHER");
    const { campus_id, ...fields } = body;
    const input = parseTeacherInput(fields);
    if (!input) reject(400, "INVALID_TEACHER");
    await this.run(() => this.ops.teacher(ctx, id, campus_id, input));
    return { data: { saved: true } };
  }
  @Post("parent/community/reviews/:id")
  @Header("Cache-Control", "private, no-store")
  async review(@Req() r: ApiHttpRequest, @Param("id") id: string, @Body() body: unknown) {
    const ctx = await this.context(r, "parent");
    if (!communityUuid(id) || !communityRecord(body) || !communityUuid(body.campus_id))
      reject(400, "INVALID_REVIEW");
    const { campus_id, ...fields } = body;
    const input = parseParentReviewInput(fields);
    if (!input) reject(400, "INVALID_REVIEW");
    await this.run(() => this.ops.review(ctx, id, campus_id, input));
    return { data: { saved: true } };
  }
  @Post("admin/community/reviews/:id")
  @Header("Cache-Control", "private, no-store")
  async decide(@Req() r: ApiHttpRequest, @Param("id") id: string, @Body() body: unknown) {
    const ctx = await this.context(r, "admin"),
      input = parseReviewDecision(body);
    if (!communityUuid(id) || !input) reject(400, "INVALID_REVIEW");
    await this.run(() => this.ops.decide(ctx, id, input));
    return { data: { saved: true } };
  }
  @Post("parent/community/reviews/:id/withdraw")
  @Header("Cache-Control", "private, no-store")
  async withdraw(@Req() r: ApiHttpRequest, @Param("id") id: string, @Body() b: unknown) {
    const ctx = await this.context(r, "parent");
    if (
      !communityUuid(id) ||
      !communityRecord(b) ||
      Object.keys(b).length !== 1 ||
      !Number.isSafeInteger(b.version) ||
      Number(b.version) < 1
    )
      reject(400, "INVALID_REVIEW");
    await this.run(() => this.ops.withdraw(ctx, id, Number(b.version)));
    return { data: { saved: true } };
  }
  @Post("admin/community/teachers/:id/photo")
  @Header("Cache-Control", "private, no-store")
  async photo(@Req() r: ApiHttpRequest, @Param("id") id: string) {
    const ctx = await this.context(r, "admin"),
      v = Number(r.headers["x-record-version"]);
    if (
      !communityUuid(id) ||
      !Number.isSafeInteger(v) ||
      v < 1 ||
      r.headers["content-type"] !== "image/png"
    )
      reject(400, "INVALID_PHOTO");
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of r as unknown as AsyncIterable<Buffer>) {
      size += chunk.length;
      if (size > 3145728) reject(413, "PHOTO_TOO_LARGE");
      chunks.push(chunk);
    }
    const bytes = Buffer.concat(chunks);
    if (!validPhoto(bytes)) reject(400, "INVALID_PHOTO");
    await this.run(() => this.ops.photo(ctx, id, v, bytes));
    return { data: { saved: true } };
  }
  @Get("public/community/teachers/:id/photo")
  async publicPhoto(
    @Req() r: ApiHttpRequest,
    @Param("id") id: string,
    @Res() res: { setHeader(k: string, v: string): void; send(b: Buffer): unknown },
  ) {
    this.clean(r, true);
    if (!communityUuid(id)) reject(404, "NOT_FOUND");
    const scope = await this.publicScope(r);
    if (!scope) reject(403, "FORBIDDEN_SCOPE");
    const b = await this.run(() => this.ops.readPhoto([scope], id, true));
    if (!b) reject(404, "NOT_FOUND");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "image/png");
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.send(b);
  }
  @Get("admin/community/teachers/:id/photo")
  async adminPhoto(
    @Req() r: ApiHttpRequest,
    @Param("id") id: string,
    @Res() res: { setHeader(k: string, v: string): void; send(b: Buffer): unknown },
  ) {
    const ctx = await this.context(r, "admin");
    if (!communityUuid(id)) reject(404, "NOT_FOUND");
    const b = await this.run(() => this.ops.readPhoto(ctx.scopes, id, false,ctx.actorId));
    if (!b) reject(404, "NOT_FOUND");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Content-Type", "image/png");
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.send(b);
  }
}
@Module({})
export class WebsiteCommunityModule {
  static register(o: ApiAppOptions): DynamicModule {
    return {
      module: WebsiteCommunityModule,
      controllers: [WebsiteCommunityController],
      providers: [
        { provide: OPERATIONS, useValue: o.websiteCommunityOperations },
        { provide: TRUSTED_AUTH_PROVIDER, useValue: o.getTrustedAuthResult ?? (() => undefined) },
        {
          provide: PUBLIC_MEAL_SCOPE_PROVIDER,
          useValue: o.getPublicMealScope ?? (() => undefined),
        },
      ],
    };
  }
}
type ReviewRow = {
  id: string;
  campus_id: string;
  body: string;
  rating: number;
  consent: boolean;
  status: "SUBMITTED" | "APPROVED" | "REJECTED" | "WITHDRAWN";
  featured: boolean;
  version: number;
  review_note: string;
  updated_at: Date;
};
type TeacherRow = {
  id: string;
  campus_id: string;
  name: string;
  education: string;
  position: string;
  specialties: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  version: number;
  has_photo: boolean;
};
export class PrismaWebsiteCommunityOperations implements WebsiteCommunityOperations {
  constructor(private readonly prisma: PrismaClient,private readonly campusMedia?:PrismaCampusMediaService) {}
  async list(ctx: CommunityContext): Promise<ManagedCommunity> {
    const where = scopeFilter(ctx.scopes);
    const campuses = await this.prisma.$queryRaw<
      { id: string; name: string }[]
    >`SELECT id,name FROM campuses WHERE ${Prisma.join(
      ctx.scopes.map((s) => Prisma.sql`(tenant_id=${s.tenantId}::uuid AND id=${s.campusId}::uuid)`),
      " OR ",
    )} ORDER BY name LIMIT 100`;
    const teachers =
      ctx.role !== "admin"
        ? []
        : await this.prisma.$queryRaw<
            TeacherRow[]
          >`SELECT id,campus_id,name,education,position,specialties,status,version,(photo IS NOT NULL OR photo_asset_id IS NOT NULL) AS has_photo FROM web_teacher_profiles WHERE ${where} ORDER BY updated_at DESC,id LIMIT 100`;
    const rows = await this.prisma.$queryRaw<
      ReviewRow[]
    >`SELECT id,campus_id,body,rating,consent,status,featured,version,review_note,updated_at FROM web_parent_reviews WHERE ${where} AND ${ctx.role === "admin" ? Prisma.sql`true` : Prisma.sql`author_id=${ctx.actorId}::uuid`} ORDER BY updated_at DESC,id LIMIT 100`;
    return {
      campuses,
      teachers,
      reviews: rows.map((row) => ({ ...row, updated_at: row.updated_at.toISOString() })),
    };
  }
  async publicList(scope: MealScope): Promise<PublicCommunity> {
    const where = scopeFilter([scope]);
    const teachers = await this.prisma.$queryRaw<
      TeacherRow[]
    >`SELECT id,name,education,position,specialties,status,(photo IS NOT NULL OR photo_asset_id IS NOT NULL) AS has_photo FROM web_teacher_profiles WHERE ${where} AND status='PUBLISHED' ORDER BY updated_at,id LIMIT 100`;
    const reviews = await this.prisma.$queryRaw<
      ReviewRow[]
    >`SELECT id,body,rating,consent,status,featured FROM web_parent_reviews WHERE ${where} AND status='APPROVED' AND consent AND featured ORDER BY updated_at DESC,id LIMIT 12`;
    return {
      teachers: teachers.flatMap((r) => {
        const p = publicTeacher({ ...r });
        return p ? [p] : [];
      }),
      reviews: reviews.flatMap((r) => {
        const p = publicReview({ ...r });
        return p ? [p] : [];
      }),
    };
  }
  private async event(
    tx: Prisma.TransactionClient,
    s: MealScope,
    id: string,
    kind: string,
    action: string,
    version: number,
    actor: string,
  ) {
    await tx.$executeRaw`INSERT INTO web_community_events(id,tenant_id,campus_id,record_id,kind,action,version,actor_id)
      VALUES (${randomUUID()}::uuid,${s.tenantId}::uuid,${s.campusId}::uuid,${id}::uuid,${kind},${action},${version},${actor}::uuid)`;
  }
  async teacher(ctx: CommunityContext, id: string, campus: string, i: TeacherInput) {
    const s = targetScope(ctx, campus);
    await this.prisma.$transaction(async (tx) => {
      if (i.version === 0) {
        const [count] = await tx.$queryRaw<
          { n: number }[]
        >`SELECT count(*)::integer n FROM web_teacher_profiles WHERE tenant_id=${s.tenantId}::uuid AND campus_id=${campus}::uuid`;
        if (!count || count.n >= 100) reject(429, "RECORD_LIMIT");
        const n =
          await tx.$executeRaw`INSERT INTO web_teacher_profiles(tenant_id,campus_id,id,name,education,position,specialties,status,updated_by)
          VALUES (${s.tenantId}::uuid,${campus}::uuid,${id}::uuid,${i.name},${i.education},${i.position},${i.specialties},${i.status},${ctx.actorId}::uuid) ON CONFLICT DO NOTHING`;
        if (n !== 1) reject(409, "VERSION_CONFLICT");
      } else {
        const n =
          await tx.$executeRaw`UPDATE web_teacher_profiles SET name=${i.name},education=${i.education},position=${i.position},specialties=${i.specialties},status=${i.status},version=version+1,updated_by=${ctx.actorId}::uuid,updated_at=now()
          WHERE tenant_id=${s.tenantId}::uuid AND campus_id=${campus}::uuid AND id=${id}::uuid AND version=${i.version}`;
        if (n !== 1) reject(409, "VERSION_CONFLICT");
      }
      await this.event(tx, s, id, "TEACHER", "SAVED", i.version + 1, ctx.actorId);
    });
  }
  async photo(ctx: CommunityContext, id: string, v: number, photo: Buffer) {
    if (!validPhoto(photo)) reject(400, "INVALID_PHOTO");
    await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        { tenant_id: string; campus_id: string }[]
      >`UPDATE web_teacher_profiles SET photo=${photo},photo_asset_id=NULL,version=version+1,updated_at=now(),updated_by=${ctx.actorId}::uuid WHERE ${scopeFilter(ctx.scopes)} AND id=${id}::uuid AND version=${v} RETURNING tenant_id,campus_id`;
      const row = rows[0];
      if (!row || rows.length !== 1) reject(409, "VERSION_CONFLICT");
      await this.event(
        tx,
        { tenantId: row.tenant_id, campusId: row.campus_id },
        id,
        "TEACHER",
        "PHOTO_SAVED",
        v + 1,
        ctx.actorId,
      );
    });
  }
  async readPhoto(scopes: MealScope[], id: string, published: boolean,actorId?:string) {
    const rows = await this.prisma.$queryRaw<
      { photo: Uint8Array | null;photo_asset_id:string|null;tenant_id:string;campus_id:string }[]
    >`SELECT photo,photo_asset_id,tenant_id,campus_id FROM web_teacher_profiles WHERE ${scopeFilter(scopes)} AND id=${id}::uuid AND ${published ? Prisma.sql`status='PUBLISHED'` : Prisma.sql`true`} LIMIT 1`;
    const row=rows[0];
    if(row?.photo_asset_id){
      if(!this.campusMedia)return;
      const scope={tenantId:row.tenant_id,campusId:row.campus_id};
      if(published)return (await this.campusMedia.publicImage(scope,row.photo_asset_id)).bytes;
      if(!actorId)return;
      return (await this.campusMedia.read({...scope,actorId,capabilities:["memberships:manage"]},row.photo_asset_id)).bytes;
    }
    return row?.photo ? Buffer.from(row.photo) : undefined;
  }
  async review(ctx: CommunityContext, id: string, campus: string, i: ParentReviewInput) {
    const s = targetScope(ctx, campus);
    await this.prisma.$transaction(async (tx) => {
      let n: number;
      if (i.version === 0) {
        n =
          await tx.$executeRaw`INSERT INTO web_parent_reviews(tenant_id,campus_id,id,author_id,body,rating,consent)
          VALUES(${s.tenantId}::uuid,${campus}::uuid,${id}::uuid,${ctx.actorId}::uuid,${i.body},${i.rating},true) ON CONFLICT DO NOTHING`;
      } else {
        n =
          await tx.$executeRaw`UPDATE web_parent_reviews SET body=${i.body},rating=${i.rating},consent=true,status='SUBMITTED',featured=false,review_note='',reviewed_by=NULL,version=version+1,updated_at=now()
          WHERE tenant_id=${s.tenantId}::uuid AND campus_id=${campus}::uuid AND id=${id}::uuid AND author_id=${ctx.actorId}::uuid AND version=${i.version}`;
      }
      if (n !== 1) reject(409, "VERSION_CONFLICT");
      await this.event(tx, s, id, "REVIEW", "SUBMITTED", i.version + 1, ctx.actorId);
    });
  }
  async decide(ctx: CommunityContext, id: string, i: ReviewDecision) {
    await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        { tenant_id: string; campus_id: string }[]
      >`UPDATE web_parent_reviews SET status=${i.status},featured=${i.featured},review_note=${i.note},reviewed_by=${ctx.actorId}::uuid,version=version+1,updated_at=now()
        WHERE ${scopeFilter(ctx.scopes)} AND id=${id}::uuid AND version=${i.version} AND consent AND status IN ('SUBMITTED','APPROVED','REJECTED') RETURNING tenant_id,campus_id`;
      const row = rows[0];
      if (!row || rows.length !== 1) reject(409, "VERSION_CONFLICT");
      await this.event(
        tx,
        { tenantId: row.tenant_id, campusId: row.campus_id },
        id,
        "REVIEW",
        i.status,
        i.version + 1,
        ctx.actorId,
      );
    });
  }
  async withdraw(ctx: CommunityContext, id: string, v: number) {
    await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        { tenant_id: string; campus_id: string }[]
      >`UPDATE web_parent_reviews SET status='WITHDRAWN',featured=false,consent=false,version=version+1,updated_at=now()
        WHERE ${scopeFilter(ctx.scopes)} AND id=${id}::uuid AND author_id=${ctx.actorId}::uuid AND version=${v} RETURNING tenant_id,campus_id`;
      const row = rows[0];
      if (!row || rows.length !== 1) reject(409, "VERSION_CONFLICT");
      await this.event(
        tx,
        { tenantId: row.tenant_id, campusId: row.campus_id },
        id,
        "REVIEW",
        "WITHDRAWN",
        v + 1,
        ctx.actorId,
      );
    });
  }
}
