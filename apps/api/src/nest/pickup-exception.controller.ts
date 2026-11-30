import { resolveAuthContext } from "@student-care/auth";
import { parsePickupExceptionDecision, parsePickupExceptionInput } from "@student-care/contracts";
import { Body, Controller, Get, Inject, Param, Post, Req, Res } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import {
  PICKUP_EXCEPTION_OPERATIONS,
  type PickupExceptionContext,
  type PickupExceptionOperations,
} from "../modules/pickup/prisma-pickup-exception.service.js";
import { containsForgedIdentityClaim } from "../plugins/forged-identity-claims.js";
import {
  TRUSTED_AUTH_PROVIDER,
  type ApiHttpRequest,
  type ApiHttpResponse,
  type TrustedAuthProvider,
} from "./api-tokens.js";

@Controller()
export class PickupExceptionController {
  constructor(
    @Inject(PICKUP_EXCEPTION_OPERATIONS) private readonly service: PickupExceptionOperations,
    @Inject(TRUSTED_AUTH_PROVIDER) private readonly trusted: TrustedAuthProvider,
  ) {}

  private async context(
    request: ApiHttpRequest,
    manager: boolean,
  ): Promise<PickupExceptionContext> {
    const fail = (statusCode: number, code: string): never => {
      throw Object.assign(new Error(code), { statusCode, code });
    };
    if (containsForgedIdentityClaim(request.query, request.headers))
      return fail(401, "UNAUTHENTICATED");
    if (
      Object.keys(request.query).length ||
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
          member.capabilities.includes(manager ? "attendance:review" : "attendance:write"),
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
    return scopes[0]!;
  }
  private async execute(
    request: ApiHttpRequest,
    response: ApiHttpResponse,
    manager: boolean,
    operation: (context: PickupExceptionContext) => Promise<unknown>,
    status = 200,
  ) {
    const requestId = randomUUID();
    try {
      const context = await this.context(request, manager);
      return response
        .status(status)
        .json({ data: await operation(context), request_id: requestId });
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
      return response
        .status(failureStatus)
        .json({
          error: { code, message: "接送异常暂时无法处理，请刷新后重试。" },
          request_id: requestId,
        });
    }
  }
  @Get("staff/pickup-exceptions")
  listStaff(@Req() request: ApiHttpRequest, @Res() response: ApiHttpResponse) {
    return this.execute(request, response, false, (context) => this.service.list(context));
  }
  @Get("admin/pickup-exceptions")
  listAdmin(@Req() request: ApiHttpRequest, @Res() response: ApiHttpResponse) {
    return this.execute(request, response, true, (context) => this.service.list(context));
  }
  @Post("staff/pickup-exceptions")
  report(@Req() request: ApiHttpRequest, @Res() response: ApiHttpResponse, @Body() body: unknown) {
    return this.execute(
      request,
      response,
      false,
      async (context) => {
        const input = parsePickupExceptionInput(body);
        if (!input)
          throw Object.assign(new Error(), { statusCode: 400, code: "VALIDATION_FAILED" });
        return this.service.report(context, input);
      },
      201,
    );
  }
  @Post("admin/pickup-exceptions/:id/review")
  review(
    @Req() request: ApiHttpRequest,
    @Res() response: ApiHttpResponse,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.execute(request, response, true, async (context) => {
      const input = parsePickupExceptionDecision(body);
      if (
        !input ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(id)
      )
        throw Object.assign(new Error(), { statusCode: 400, code: "VALIDATION_FAILED" });
      return this.service.review(context, id, input);
    });
  }
}
