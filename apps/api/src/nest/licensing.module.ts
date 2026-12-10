import {
  Body,
  Controller,
  type DynamicModule,
  Get,
  Header,
  HttpCode,
  Inject,
  Module,
  Param,
  Post,
  Query,
  Req,
  StreamableFile,
} from "@nestjs/common";
import { ORGANIZATION_LOGO_MAX_BYTES, isOrganizationLogoMime } from "@student-care/contracts";
import { codeImageType } from "./wechat-organization-code.js";
import { APP_INTERCEPTOR } from "@nestjs/core";
import type { ApiHttpRequest, InviteAuthOperations, TrustedAuthProvider } from "./api-tokens.js";
import { loginInput } from "./invite-auth.service.js";
import { containsForgedIdentityClaim } from "../plugins/forged-identity-claims.js";
import type { LicensingOperations } from "../modules/licensing/types.js";
import {
  checked,
  licensingFailure,
  organizationFor,
  OrganizationInterceptor,
  selection,
  sessionFor,
} from "./licensing-guard.js";

const STORE = Symbol("licensing store"),
  AUTH = Symbol("licensing identity"),
  PLATFORM_AUTH = Symbol("platform owner identity"),
  SETTINGS = Symbol("licensing entries");
export type EntryOptions = {
  legacyPublicRef?: string;
  // The adapter must return bytes from the authorized WeChat unlimited-code API. A normal QR is not a substitute.
  wechatCode?: (entry: { scene: string; page: string }) => Promise<Buffer>;
};
type Request = ApiHttpRequest & { socket?: { remoteAddress?: string } };
const noStore = "private, no-store";
class AttemptWindow {
  private readonly entries = new Map<string, { count: number; until: number }>();
  take(key: string, limit: number) {
    const now = Date.now(),
      prior = this.entries.get(key);
    if (prior && prior.until > now) {
      if (prior.count >= limit)
        licensingFailure(429, "TOO_MANY_ATTEMPTS", "操作过于频繁，请稍后重试。");
      prior.count++;
      return;
    }
    if (this.entries.size >= 4096) {
      for (const [id, v] of this.entries) if (v.until <= now) this.entries.delete(id);
      if (this.entries.size >= 4096)
        licensingFailure(429, "TOO_MANY_ATTEMPTS", "操作过于频繁，请稍后重试。");
    }
    this.entries.set(key, { count: 1, until: now + 60000 });
  }
}
@Controller("licensing")
class LicensingController {
  private readonly limits = new AttemptWindow();
  constructor(
    @Inject(STORE) private readonly db: LicensingOperations,
    @Inject(AUTH) private readonly auth: TrustedAuthProvider,
    @Inject(PLATFORM_AUTH) private readonly platformAuth: InviteAuthOperations | null,
    @Inject(SETTINGS) private readonly settings: EntryOptions,
  ) {}
  private data<T>(operation: () => Promise<T>) {
    return checked(async () => ({ data: await operation() }));
  }
  private async owner(r: Request) {
    const s = await sessionFor(
      (request) => this.platformAuth?.getTrustedPlatformOwnerAuthResult?.(request),
      r,
    );
    if (!(await this.db.isOwner(s.actorId)))
      licensingFailure(403, "PLATFORM_OWNER_REQUIRED", "仅平台所有者可访问。");
    return s.actorId;
  }
  private async org(r: Request) {
    const session = await sessionFor(this.auth, r),
      org = await organizationFor(this.db, session, r);
    return { user: session.actorId, org };
  }
  private async responseContext(s: Awaited<ReturnType<typeof sessionFor>>) {
    return { owner: false, ...(await selection(this.db, s)) };
  }
  @Get("context")
  @Header("Cache-Control", noStore)
  context(@Req() r: Request) {
    return this.data(async () => this.responseContext(await sessionFor(this.auth, r)));
  }
  @Post("select")
  @HttpCode(200)
  select(@Req() r: Request, @Body() b: unknown) {
    return this.data(async () => {
      const s = await sessionFor(this.auth, r);
      if (
        !b ||
        typeof b !== "object" ||
        Object.keys(b).length !== 1 ||
        !("organizationId" in b) ||
        typeof b.organizationId !== "string"
      )
        licensingFailure(400, "INVALID_ORGANIZATION", "请选择有效机构。");
      await this.db.select(s.actorId, s.hash, b.organizationId);
      return this.responseContext(s);
    });
  }
  @Get("public/:slug") publicOrg(@Param("slug") slug: string) {
    return this.data(() => this.db.publicBySlug(slug));
  }
  @Get("public-logo/:slug/:file")
  @Header("Cache-Control", noStore)
  @Header("X-Content-Type-Options", "nosniff")
  publicLogo(@Param("slug") slug: string, @Param("file") file: string) {
    return checked(async () => {
      const { mime, bytes } = await this.db.publicLogo(slug, file);
      return new StreamableFile(bytes, { type: mime, length: bytes.length });
    });
  }
  @Get("public-ref/:ref") publicRef(@Param("ref") ref: string) {
    return this.data(() => this.db.publicByRef(ref));
  }
  @Get("public-entry") defaultPublic() {
    return this.data(async () => {
      if (!this.settings.legacyPublicRef)
        licensingFailure(404, "PUBLIC_ENTRY_UNCONFIGURED", "请从机构专属入口进入。");
      return this.db.publicByRef(this.settings.legacyPublicRef);
    });
  }
  @Post("invites/accept")
  @HttpCode(200)
  accept(@Req() r: Request, @Body() b: unknown) {
    return this.data(async () => {
      const s = r.headers.authorization !== undefined ? await sessionFor(this.auth, r) : null;
      this.limits.take("invite:" + (s?.actorId ?? r.socket?.remoteAddress ?? "local"), 12);
      return this.db.acceptInvite(s?.actorId ?? null, b);
    });
  }
  @Get("status") status(@Req() r: Request) {
    return this.data(async () => {
      const { user, org } = await this.org(r);
      return this.db.status(user, org.id);
    });
  }
  @Get("history") history(@Req() r: Request) {
    return this.data(async () => {
      const { user, org } = await this.org(r);
      return this.db.history(user, org.id);
    });
  }
  @Post("redeem")
  @HttpCode(200)
  redeem(@Req() r: Request, @Body() b: unknown) {
    return this.data(async () => {
      const { user, org } = await this.org(r);
      this.limits.take("redeem:" + user, 12);
      return this.db.redeem(user, org.id, b);
    });
  }
  @Post("brand")
  @HttpCode(200)
  brand(@Req() r: Request, @Body() b: unknown) {
    return this.data(async () => {
      const { user, org } = await this.org(r);
      return this.db.brand(user, org.id, b);
    });
  }
  @Post("brand/logo")
  @HttpCode(200)
  uploadLogo(@Req() r: Request) {
    return this.data(async () => {
      const { user, org } = await this.org(r);
      if (org.role !== "INSTITUTION_ADMIN")
        licensingFailure(403, "FORBIDDEN", "当前账号没有上传 Logo 的权限。");
      const mime = r.headers["content-type"], requestId = r.headers["x-brand-request-id"];
      if (!isOrganizationLogoMime(mime) || typeof requestId !== "string")
        licensingFailure(400, "INVALID_LOGO", "请选择有效的 PNG、JPG 或 WebP 文件。");
      this.limits.take("brand-logo:" + user, 8);
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of r as unknown as AsyncIterable<Buffer>) {
        size += chunk.length;
        if (size > ORGANIZATION_LOGO_MAX_BYTES)
          licensingFailure(413, "LOGO_TOO_LARGE", "Logo 文件不能超过 512 KB。");
        chunks.push(chunk);
      }
      return this.db.brand(user, org.id, { requestId }, { mime, bytes: Buffer.concat(chunks) });
    });
  }
  @Post("owner/login")
  @HttpCode(200)
  @Header("Cache-Control", noStore)
  ownerLogin(@Req() request: Request, @Body() body: unknown) {
    return this.data(async () => {
      const input = loginInput(body);
      if (!input || input.username.length > 128 || input.password.length > 1024)
        licensingFailure(400, "INVALID_INPUT", "请填写有效的账号和密码。");
      if (containsForgedIdentityClaim(request.query, request.headers))
        licensingFailure(401, "UNAUTHENTICATED", "请使用平台所有者账号登录。");
      this.limits.take("owner-login:" + (request.socket?.remoteAddress ?? "local"), 16);
      this.limits.take("owner-account:" + input.username.trim().toLowerCase(), 8);
      const auth = this.platformAuth;
      if (!auth?.loginPlatformOwner)
        licensingFailure(503, "SERVICE_UNAVAILABLE", "平台登录暂不可用，请稍后重试。");
      const result = await auth.loginPlatformOwner(input.username, input.password, (actor) => this.db.isOwner(actor));
      if (!result.ok) {
        if (result.reason === "AUTH_NOT_CONFIGURED")
          licensingFailure(503, "SERVICE_UNAVAILABLE", "平台登录暂不可用，请稍后重试。");
        licensingFailure(401, "UNAUTHENTICATED", "账号或密码不正确，请核对后重试。");
      }
      return { access_token: result.access_token, expires_at: result.expires_at };
    });
  }

  @Get("owner/context")
  ownerContext(@Req() request: Request) {
    return this.data(async () => {
      await this.owner(request);
      return { owner: true };
    });
  }

  @Post("owner/logout")
  @HttpCode(200)
  ownerLogout(@Req() request: Request) {
    return this.data(async () => {
      await this.platformAuth?.logoutPlatformOwner?.(request);
      return { logged_out: true };
    });
  }

  @Get("owner/organizations") list(@Req() r: Request, @Query("q") q?: string) {
    return this.data(async () => this.db.ownerList(await this.owner(r), q));
  }
  @Post("owner/organizations") create(@Req() r: Request, @Body() b: unknown) {
    return this.data(async () => this.db.createOrganization(await this.owner(r), b));
  }
  @Get("owner/organizations/:id") detail(@Req() r: Request, @Param("id") id: string) {
    return this.data(async () => this.db.ownerDetail(await this.owner(r), id));
  }
  @Get("owner/organizations/:id/invites") invites(@Req() r: Request, @Param("id") id: string) {
    return this.data(async () => this.db.listInvites(await this.owner(r), id));
  }
  @Post("owner/organizations/:id/invites") invite(
    @Req() r: Request,
    @Param("id") id: string,
    @Body() b: unknown,
  ) {
    return this.data(async () => this.db.issueInvite(await this.owner(r), id, b));
  }
  @Post("owner/organizations/:id/invites/:item/void")
  @HttpCode(200)
  voidInvite(
    @Req() r: Request,
    @Param("id") id: string,
    @Param("item") item: string,
    @Body() b: unknown,
  ) {
    return this.data(async () => this.db.voidInvite(await this.owner(r), id, item, b));
  }
  @Get("owner/organizations/:id/codes") codes(@Req() r: Request, @Param("id") id: string) {
    return this.data(async () => this.db.listCodes(await this.owner(r), id));
  }
  @Post("owner/organizations/:id/codes")
  @Header("Cache-Control", noStore)
  issue(@Req() r: Request, @Param("id") id: string, @Body() b: unknown) {
    return this.data(async () => this.db.issueCode(await this.owner(r), id, b));
  }
  @Post("owner/organizations/:id/codes/:item/void")
  @HttpCode(200)
  voidCode(
    @Req() r: Request,
    @Param("id") id: string,
    @Param("item") item: string,
    @Body() b: unknown,
  ) {
    return this.data(async () => this.db.voidCode(await this.owner(r), id, item, b));
  }
  @Post("owner/organizations/:id/state")
  @HttpCode(200)
  state(@Req() r: Request, @Param("id") id: string, @Body() b: unknown) {
    return this.data(async () => this.db.manage(await this.owner(r), id, b));
  }
  @Get("owner/organizations/:id/history") ownerHistory(@Req() r: Request, @Param("id") id: string) {
    return this.data(async () => this.db.ownerHistory(await this.owner(r), id));
  }

  private async entry(r: Request, id?: string, generate = false) {
    let slug: string;
    if (id !== undefined) {
      slug = (await this.db.ownerDetail(await this.owner(r), id)).slug;
    } else {
      const { org } = await this.org(r);
      if (org.role !== "INSTITUTION_ADMIN")
        licensingFailure(403, "FORBIDDEN_SCOPE", "仅机构管理员可访问。");
      slug = org.slug;
    }
    if (!/^[a-z0-9-]{2,32}$/.test(slug))
      licensingFailure(422, "INVALID_SCENE", "机构入口参数不符合微信要求。");
    const page = "pages/visitor/home/index";
    if (!generate)
      return {
        page,
        scene: slug,
        path: "/" + page + "?slug=" + slug,
        officialCodeAvailable: !!this.settings.wechatCode,
      };
    if (!this.settings.wechatCode)
      licensingFailure(503, "WECHAT_CODE_UNAVAILABLE", "正式小程序码服务尚未配置。");
    const image = await this.settings.wechatCode({ page, scene: slug });
    const mimeType = codeImageType(image);
    if (!mimeType) licensingFailure(503, "WECHAT_CODE_UNAVAILABLE", "微信未返回有效的小程序码。");
    return { mimeType, imageBase64: image.toString("base64") };
  }
  @Get("entry-code") orgEntry(@Req() r: Request) {
    return this.data(() => this.entry(r));
  }
  @Post("entry-code") @HttpCode(200) makeOrgEntry(@Req() r: Request) {
    return this.data(() => this.entry(r, undefined, true));
  }
  @Get("owner/organizations/:id/entry-code") ownerEntry(
    @Req() r: Request,
    @Param("id") id: string,
  ) {
    return this.data(() => this.entry(r, id));
  }
  @Post("owner/organizations/:id/entry-code") @HttpCode(200) makeOwnerEntry(
    @Req() r: Request,
    @Param("id") id: string,
  ) {
    return this.data(() => this.entry(r, id, true));
  }
}

@Module({})
export class LicensingModule {
  static register(
    db: LicensingOperations,
    auth: TrustedAuthProvider,
    settings: EntryOptions = {},
    platformAuth: InviteAuthOperations | null = null,
  ): DynamicModule {
    return {
      module: LicensingModule,
      controllers: [LicensingController],
      providers: [
        { provide: STORE, useValue: db },
        { provide: AUTH, useValue: auth },
        { provide: PLATFORM_AUTH, useValue: platformAuth },
        { provide: SETTINGS, useValue: settings },
        { provide: APP_INTERCEPTOR, useValue: new OrganizationInterceptor(db, auth) },
      ],
    };
  }
}
