import { resolveAuthContext } from "@student-care/auth";
import { parseOperationAuditFilter } from "@student-care/contracts";
import { Controller, Get, Inject, Req, Res } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import {
  OPERATION_AUDIT_OPERATIONS,
  type OperationAuditOperations,
} from "../modules/audit/prisma-operation-audit.service.js";
import { containsForgedIdentityClaim } from "../plugins/forged-identity-claims.js";
import {
  TRUSTED_AUTH_PROVIDER,
  type ApiHttpRequest,
  type ApiHttpResponse,
  type TrustedAuthProvider,
} from "./api-tokens.js";
@Controller("admin/operation-audit")
export class OperationAuditController {
  constructor(
    @Inject(OPERATION_AUDIT_OPERATIONS) private readonly service: OperationAuditOperations,
    @Inject(TRUSTED_AUTH_PROVIDER) private readonly trusted: TrustedAuthProvider,
  ) {}
  @Get() async list(@Req() request: ApiHttpRequest, @Res() response: ApiHttpResponse) {
    const requestId = randomUUID();
    const fail = (statusCode: number, code: string): never => {
      throw Object.assign(new Error(code), { statusCode, code });
    };
    try {
      if (containsForgedIdentityClaim(request.query, request.headers)) fail(401, "UNAUTHENTICATED");
      if (
        request.headers["x-tenant-id"] !== undefined ||
        request.headers["x-campus-id"] !== undefined
      )
        fail(400, "VALIDATION_FAILED");
      const auth = resolveAuthContext(await this.trusted(request));
      if (!auth.ok) return fail(401, "UNAUTHENTICATED");
      const filters = parseOperationAuditFilter(request.query);
      if (!filters) fail(400, "VALIDATION_FAILED");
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
      if (scopes.length !== 1) fail(403, "FORBIDDEN_SCOPE");
      return response
        .status(200)
        .json({ data: await this.service.list(scopes[0]!, filters), request_id: requestId });
    } catch (error) {
      const e = error as { statusCode?: number; code?: string } | null,
        status = e?.statusCode && [400, 401, 403].includes(e.statusCode) ? e.statusCode : 500;
      return response
        .status(status)
        .json({
          error: {
            code:
              status === 400
                ? "VALIDATION_FAILED"
                : status === 401
                  ? "UNAUTHENTICATED"
                  : status === 403
                    ? "FORBIDDEN_SCOPE"
                    : "INTERNAL_ERROR",
            message:
              status === 403
                ? "当前账号无权查看所选校区的审计记录。"
                : "审计记录暂时无法读取，请核对校区和日期后重试。",
          },
          request_id: requestId,
        });
    }
  }
}
