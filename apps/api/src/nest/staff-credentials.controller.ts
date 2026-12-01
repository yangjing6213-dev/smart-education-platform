import { resolveAuthContext } from "@student-care/auth";
import { parseStaffCredentialCreate, parseStaffCredentialEdit } from "@student-care/contracts";
import { Controller, Get, Post, Param, Body, Inject, Req, Res } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import {
  STAFF_CREDENTIALS_OPERATIONS,
  type StaffCredentialsOperations,
  type StaffCredentialsContext,
} from "../modules/staff-credentials/prisma-staff-credentials.service.js";
import { containsForgedIdentityClaim } from "../plugins/forged-identity-claims.js";
import {
  TRUSTED_AUTH_PROVIDER,
  type ApiHttpRequest,
  type ApiHttpResponse,
  type TrustedAuthProvider,
} from "./api-tokens.js";
@Controller()
export class StaffCredentialsController {
  constructor(
    @Inject(STAFF_CREDENTIALS_OPERATIONS) private readonly service: StaffCredentialsOperations,
    @Inject(TRUSTED_AUTH_PROVIDER) private readonly trusted: TrustedAuthProvider,
  ) {}
  private async context(request: ApiHttpRequest): Promise<StaffCredentialsContext> {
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
      .filter((m) => m.status === "ACTIVE" && m.capabilities.includes("memberships:manage"))
      .flatMap((m) =>
        m.campus_ids.map((campusId) => ({
          tenantId: m.tenant_id,
          campusId,
          actorId: auth.context.identity.actor_id,
          capabilities: m.capabilities,
        })),
      );
    if (scopes.length !== 1) return fail(403, "FORBIDDEN_SCOPE");
    return scopes[0]!;
  }
  private async execute(
    request: ApiHttpRequest,
    response: ApiHttpResponse,
    operation: (c: StaffCredentialsContext) => Promise<unknown>,
    status = 200,
  ) {
    const requestId = randomUUID();
    try {
      const c = await this.context(request);
      return response.status(status).json({ data: await operation(c), request_id: requestId });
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
          "SCOPE_TOO_LARGE",
        ].includes(known.code)
          ? known.code
          : "INTERNAL_ERROR";
      const status =
        known?.statusCode && [400, 401, 403, 404, 409].includes(known.statusCode)
          ? known.statusCode
          : 500;
      return response
        .status(status)
        .json({
          error: {
            code,
            message:
              status === 409
                ? "证照已更新或同类材料已存在，请刷新后编辑现有记录。"
                : "资格材料暂时无法处理，请核对当前校区、人员和日期后重试。",
          },
          request_id: requestId,
        });
    }
  }
  @Get("admin/staff-credentials") list(@Req() req: ApiHttpRequest, @Res() res: ApiHttpResponse) {
    return this.execute(req, res, (c) => this.service.list(c));
  }
  @Post("admin/staff-credentials") create(
    @Req() req: ApiHttpRequest,
    @Res() res: ApiHttpResponse,
    @Body() body: unknown,
  ) {
    return this.execute(
      req,
      res,
      (c) => {
        const input = parseStaffCredentialCreate(body);
        if (!input)
          throw Object.assign(new Error("VALIDATION_FAILED"), {
            statusCode: 400,
            code: "VALIDATION_FAILED",
          });
        return this.service.create(c, input);
      },
      201,
    );
  }
  @Post("admin/staff-credentials/:id/edit") edit(
    @Req() req: ApiHttpRequest,
    @Res() res: ApiHttpResponse,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.execute(req, res, (c) => {
      const input = parseStaffCredentialEdit(body);
      if (
        !input ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(id)
      )
        throw Object.assign(new Error("VALIDATION_FAILED"), {
          statusCode: 400,
          code: "VALIDATION_FAILED",
        });
      return this.service.edit(c, id, input);
    });
  }
}
