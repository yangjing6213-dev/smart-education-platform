import { resolveAuthContext } from "@student-care/auth";
import { parseStatisticsFilter, statisticsToday } from "@student-care/contracts";
import { Controller, Get, Inject, Req, Res } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import {
  CAMPUS_STATISTICS_OPERATIONS,
  type StatisticsContext,
  type CampusStatisticsOperations,
} from "../modules/statistics/prisma-campus-statistics.service.js";
import { containsForgedIdentityClaim } from "../plugins/forged-identity-claims.js";
import {
  TRUSTED_AUTH_PROVIDER,
  type ApiHttpRequest,
  type ApiHttpResponse,
  type TrustedAuthProvider,
} from "./api-tokens.js";

@Controller()
export class CampusStatisticsController {
  constructor(
    @Inject(CAMPUS_STATISTICS_OPERATIONS) private readonly service: CampusStatisticsOperations,
    @Inject(TRUSTED_AUTH_PROVIDER) private readonly trusted: TrustedAuthProvider,
  ) {}

  private async context(request: ApiHttpRequest): Promise<StatisticsContext> {
    const fail = (statusCode: number, code: string): never => {
      throw Object.assign(new Error(code), { statusCode, code });
    };
    if (containsForgedIdentityClaim(request.query, request.headers))
      return fail(401, "UNAUTHENTICATED");
    if (
      Object.keys(request.query).some((k) => !["from", "to", "classRef"].includes(k)) ||
      request.headers["x-tenant-id"] !== undefined ||
      request.headers["x-campus-id"] !== undefined
    )
      return fail(400, "VALIDATION_FAILED");
    const auth = resolveAuthContext(await this.trusted(request));
    if (!auth.ok) return fail(401, "UNAUTHENTICATED");
    const scopes = auth.context.memberships
      .filter(
        (member) =>
          member.status === "ACTIVE" && member.capabilities.includes("memberships:manage"),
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
    operation: (context: StatisticsContext) => Promise<unknown>,
    status = 200,
  ) {
    const requestId = randomUUID();
    try {
      const context = await this.context(request);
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
          "FILTER_TOO_LARGE",
        ].includes(known.code)
          ? known.code
          : "INTERNAL_ERROR";
      const failureStatus =
        known?.statusCode && [400, 401, 403, 404, 409].includes(known.statusCode)
          ? known.statusCode
          : 500;
      return response.status(failureStatus).json({
        error: {
          code,
          message: "统计暂时无法读取，请确认日期范围，记录过多时缩小日期或选择班级后重试。",
        },
        request_id: requestId,
      });
    }
  }
  @Get("admin/campus-statistics")
  read(@Req() request: ApiHttpRequest, @Res() response: ApiHttpResponse) {
    return this.execute(request, response, async (context) => {
      const q = request.query;
      const input =
        Object.keys(q).length === 0
          ? {
              from: statisticsToday(),
              to: statisticsToday(),
              ...(q.classRef === undefined ? {} : { classRef: q.classRef }),
            }
          : q;
      const filter = parseStatisticsFilter(input);
      if (!filter) throw Object.assign(new Error(), { statusCode: 400, code: "VALIDATION_FAILED" });
      return this.service.read(context, filter);
    });
  }
}
