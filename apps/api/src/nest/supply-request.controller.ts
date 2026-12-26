import { resolveAuthContext } from "@student-care/auth";
import { SUPPLY_AMOUNT_FORMAT, SUPPLY_DETAIL_FORMAT, parseSupplyDraft, parseSupplyEdit, parseSupplyCommand } from "@student-care/contracts";
import { Body, Controller, Get, Inject, Param, Post, Req, Res } from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import {
  SUPPLY_REQUEST_OPERATIONS,
  type SupplyContext,
  type SupplyOperations,
} from "../modules/supplies/prisma-supply-request.service.js";
import { containsForgedIdentityClaim } from "../plugins/forged-identity-claims.js";
import {
  TRUSTED_AUTH_PROVIDER,
  type ApiHttpRequest,
  type ApiHttpResponse,
  type TrustedAuthProvider,
} from "./api-tokens.js";

@Controller()
export class SupplyRequestController {
  constructor(
    @Inject(SUPPLY_REQUEST_OPERATIONS) private readonly service: SupplyOperations,
    @Inject(TRUSTED_AUTH_PROVIDER) private readonly trusted: TrustedAuthProvider,
  ) {}

  private async context(request: ApiHttpRequest, manager: boolean): Promise<SupplyContext> {
    const fail = (statusCode: number, code: string): never => {
      throw Object.assign(new Error(code), { statusCode, code });
    };
    if (containsForgedIdentityClaim(request.query, request.headers))
      return fail(401, "UNAUTHENTICATED");
    const includeAmount = request.query.format === SUPPLY_AMOUNT_FORMAT;
    const detailed = includeAmount || request.query.format === SUPPLY_DETAIL_FORMAT;
    if (
      Object.keys(request.query).length !== (detailed ? 1 : 0) ||
      request.headers["x-tenant-id"] !== undefined ||
      request.headers["x-campus-id"] !== undefined
    )
      return fail(400, "VALIDATION_FAILED");
    const auth = resolveAuthContext(await this.trusted(request));
    if (!auth.ok) return fail(401, "UNAUTHENTICATED");
    const scopes = auth.context.memberships
      .filter(
        (member) =>
          member.status === "ACTIVE" &&
          member.capabilities.includes("supply:read") &&
          member.capabilities.includes(manager ? "supply:review" : "supply:create"),
      )
      .flatMap((member) =>
        member.campus_ids.map((campusId) => ({
          tenantId: member.tenant_id,
          campusId,
          actorId: auth.context.identity.actor_id,
          capabilities: member.capabilities,
        })),
      );
    if (scopes.length !== 1) return fail(403, "FORBIDDEN_SCOPE");
    return { ...scopes[0]!, detailed, includeAmount };
  }
  private async execute(
    request: ApiHttpRequest,
    response: ApiHttpResponse,
    manager: boolean,
    operation: (context: SupplyContext) => Promise<unknown>,
    status = 200,
  ) {
    const requestId = randomUUID();
    try {
      const context = await this.context(request, manager);
      const data = await operation(context);
      const preferenceKey = context.detailed && !manager && data && typeof data === "object" && "records" in data
        ? createHash("sha256").update(JSON.stringify([context.tenantId, context.campusId, context.actorId])).digest("hex")
        : undefined;
      return response.status(status).json({ data, request_id: requestId, preferenceKey });
    } catch (error) {
      const known = error as { statusCode?: number; code?: string } | null;
      const code =
        known?.code &&
        [
          "VALIDATION_FAILED",
          "UNAUTHENTICATED",
          "FORBIDDEN_SCOPE",
          "NOT_FOUND_SCOPED",
          "CONFLICT_STATE",
        ].includes(known.code)
          ? known.code
          : "INTERNAL_ERROR";
      const failureStatus =
        known?.statusCode && [400, 401, 403, 404, 409].includes(known.statusCode)
          ? known.statusCode
          : 500;
      return response.status(failureStatus).json({
        error: { code, message: "物资申请暂时无法处理，请刷新后重试。" },
        request_id: requestId,
      });
    }
  }
  @Get("staff/supply-requests")
  listStaff(@Req() r: ApiHttpRequest, @Res() s: ApiHttpResponse) {
    return this.execute(r, s, false, (c) => this.service.list(c));
  }
  @Get("admin/supply-requests")
  listAdmin(@Req() r: ApiHttpRequest, @Res() s: ApiHttpResponse) {
    return this.execute(r, s, true, (c) => this.service.list(c));
  }
  @Post("staff/supply-requests")
  create(@Req() r: ApiHttpRequest, @Res() s: ApiHttpResponse, @Body() body: unknown) {
    return this.execute(
      r,
      s,
      false,
      async (c) => {
        const input = parseSupplyDraft(body);
        if (!input || (!c.includeAmount && input.purchaseAmountCents !== undefined) || (!c.detailed && (input.campusShared || input.customPurpose)))
          throw Object.assign(new Error(), { statusCode: 400, code: "VALIDATION_FAILED" });
        return this.service.create(c, input);
      },
      201,
    );
  }
  @Post("staff/supply-requests/:id/edit")
  edit(
    @Req() r: ApiHttpRequest,
    @Res() s: ApiHttpResponse,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.execute(r, s, false, async (c) => {
      const input = parseSupplyEdit(body);
      if (!input || (!c.includeAmount && input.purchaseAmountCents !== undefined) || (!c.detailed && input.customPurpose)) throw Object.assign(new Error(), { statusCode: 400, code: "VALIDATION_FAILED" });
      return this.service.edit(c, id, input);
    });
  }
  private mutate(r: ApiHttpRequest, s: ApiHttpResponse, id: string, body: unknown, admin: boolean) {
    return this.execute(r, s, admin, async (c) => {
      const input = parseSupplyCommand(body);
      if (
        !input ||
        (admin
          ? !["CONFIRM", "RETURN", "OUT_OF_STOCK"].includes(input.action)
          : !["SUBMIT", "CANCEL", "CLAIM"].includes(input.action))
      )
        throw Object.assign(new Error(), { statusCode: 400, code: "VALIDATION_FAILED" });
      return this.service.command(c, id, input);
    });
  }
  @Post("staff/supply-requests/:id/command")
  command(
    @Req() r: ApiHttpRequest,
    @Res() s: ApiHttpResponse,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.mutate(r, s, id, body, false);
  }
  @Post("admin/supply-requests/:id/review")
  review(
    @Req() r: ApiHttpRequest,
    @Res() s: ApiHttpResponse,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.mutate(r, s, id, body, true);
  }
}
