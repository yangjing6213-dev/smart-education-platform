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
} from "@nestjs/common";
import { codeImageType } from "./wechat-organization-code.js";
import { APP_INTERCEPTOR } from "@nestjs/core";
import type { ApiHttpRequest, TrustedAuthProvider } from "./api-tokens.js";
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
    @Inject(SETTINGS) private readonly settings: EntryOptions,
  ) {}
  private data<T>(operation: () => Promise<T>) {
    return checked(async () => ({ data: await operation() }));
  }
  private async owner(r: Request) {
    const s = await sessionFor(this.auth, r);
    if (!(await this.db.isOwner(s.actorId)))
      licensingFailure(403, "PLATFORM_OWNER_REQUIRED", "仅平台所有者可访问。");
    return s.actorId;
  }
  private async org(r: Request) {
    const session = await sessionFor(this.auth, r),
      org = await organizationFor(this.db, session, r);
    return { user: session.actorId, org };
  }
  private responseContext(s: Awaited<ReturnType<typeof sessionFor>>) {
    return Promise.all([this.db.isOwner(s.actorId), selection(this.db, s)]).then(
      ([owner, ctx]) => ({ owner, ...ctx }),
    );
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
  ): DynamicModule {
    return {
      module: LicensingModule,
      controllers: [LicensingController],
      providers: [
        { provide: STORE, useValue: db },
        { provide: AUTH, useValue: auth },
        { provide: SETTINGS, useValue: settings },
        { provide: APP_INTERCEPTOR, useValue: new OrganizationInterceptor(db, auth) },
      ],
    };
  }
}
