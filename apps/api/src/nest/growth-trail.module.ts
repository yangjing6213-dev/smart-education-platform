import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Module,
  Param,
  Post,
  Req,
  Res,
  type DynamicModule,
} from "@nestjs/common";
import type { ServerResponse } from "node:http";
import { pipeline } from "node:stream/promises";
import { resolveAuthContext } from "@student-care/auth";
import {
  CAMPUS_FILE_PART_BYTES,
  parseTrailCommand,
  resolveWebsiteIdentity,
  trailId,
} from "@student-care/contracts";
import { fail, type TrailContext } from "../modules/growth-trail/access.js";
import type { PrismaGrowthTrail } from "../modules/growth-trail/prisma-growth-trail.service.js";
import { containsForgedIdentityClaim } from "../plugins/forged-identity-claims.js";
import {
  TRUSTED_AUTH_PROVIDER,
  type ApiAppOptions,
  type ApiHttpRequest,
  type TrustedAuthProvider,
} from "./api-tokens.js";
import { restrictCampusAuth } from "./campus-scope.js";
import { binaryBody } from "./campus-content.module.js";

const OPERATIONS = Symbol("GROWTH_TRAIL");
export type GrowthTrailOperations = Pick<PrismaGrowthTrail, "execute" | "part" | "read">;
@Controller("growth-trail")
class TrailController {
  constructor(
    @Inject(OPERATIONS) private readonly service: GrowthTrailOperations,
    @Inject(TRUSTED_AUTH_PROVIDER) private readonly trusted: TrustedAuthProvider,
  ) {}
  private async context(req: ApiHttpRequest, operations = false): Promise<TrailContext> {
    if (
      Object.keys(req.query).length ||
      containsForgedIdentityClaim(req.query, req.headers) ||
      ["x-tenant-id", "x-campus-id", "x-user-id", "x-member-id"].some(
        (key) => req.headers[key] !== undefined,
      )
    )
      fail(400);
    const identityResult = await this.trusted(req);
    const selection = req.headers["x-campus-selection"];
    // The directory normally narrows this already. Never ignore an explicit campus
    // when running without directory services, or fall back to another assignment.
    const auth = resolveAuthContext(
      selection === undefined ? identityResult : restrictCampusAuth(identityResult, selection),
    );
    if (!auth.ok) fail(401);
    const { memberships, identity } = auth.context;
    const role = operations ? "member" : resolveWebsiteIdentity({ ...identity, memberships })?.role;
    if (role !== "member" && role !== "staff" && role !== "parent" && role !== "admin") fail(403);
    const scopes = memberships.filter(
      (m) =>
        m.status === "ACTIVE" &&
        (operations || m.capabilities.includes(
          role === "admin" ? "memberships:manage" : role === "staff" ? "care:write" : "care:read",
        )),
    );
    const selected = scopes[0];
    if (!selected || scopes.length !== 1 || selected.campus_ids.length !== 1) fail(403);
    return {
      actorId: identity.actor_id,
      tenantId: selected.tenant_id,
      campusId: selected.campus_ids[0]!,
      role,
      ...(operations ? {capabilities: selected.capabilities} : {}),
    };
  }

  @Post(":action")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  async command(
    @Req() req: ApiHttpRequest,
    @Param("action") action: string,
    @Body() body: unknown,
  ) {
    const parsed = parseTrailCommand(action, body);
    const ctx = await this.context(req, parsed?.action === "feed" && parsed.body.inbox === "operations");
    if (!parsed) fail(400, "INVALID_TRAIL_INPUT");
    return { data: await this.service.execute(ctx, parsed) };
  }

  @Post("media/:id/parts/:part")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  async part(@Req() req: ApiHttpRequest, @Param("id") id: string, @Param("part") part: string) {
    const ctx = await this.context(req);
    if (ctx.role !== "staff" && ctx.role !== "parent") fail(403);
    if (
      !trailId(id) ||
      !/^(0|[1-9]\d{0,10})$/u.test(part) ||
      req.headers["content-type"] !== "application/octet-stream"
    )
      fail(400);
    const bytes = await binaryBody(req, CAMPUS_FILE_PART_BYTES);
    return { data: await this.service.part(ctx, id, Number(part), bytes) };
  }

  @Get("media/:id")
  async media(@Req() req: ApiHttpRequest, @Param("id") id: string, @Res() res: ServerResponse) {
    const ctx = await this.context(req);
    if (!trailId(id)) fail(404);
    const range = req.headers.range;
    if (Array.isArray(range)) fail(416);
    const { stream, mime, size, start, end } = await this.service.read(ctx, id, range);
    res.statusCode = range ? 206 : 200;
    res.setHeader("Content-Type", mime);
    res.setHeader("Content-Length", end - start + 1);
    res.setHeader("Accept-Ranges", "bytes");
    if (range) res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    try {
      await pipeline(stream, res);
    } catch {
      res.destroy();
    }
  }
}

@Module({})
export class GrowthTrailModule {
  static register(options: ApiAppOptions): DynamicModule {
    if (!options.growthTrailOperations) return { module: GrowthTrailModule };
    return {
      module: GrowthTrailModule,
      controllers: [TrailController],
      providers: [
        { provide: OPERATIONS, useValue: options.growthTrailOperations },
        {
          provide: TRUSTED_AUTH_PROVIDER,
          useValue: options.getTrustedAuthResult ?? (() => undefined),
        },
      ],
    };
  }
}
