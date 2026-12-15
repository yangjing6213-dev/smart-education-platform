import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpException,
  Inject,
  Module,
  Post,
  Req,
  type DynamicModule,
} from "@nestjs/common";
import { resolveAuthContext } from "@student-care/auth";
import { resolveWebsiteIdentity } from "@student-care/contracts";
import type { PrismaStaffLearningReviewService } from "../modules/learning/prisma-staff-learning-review.service.js";
import {
  TRUSTED_AUTH_PROVIDER,
  type TrustedAuthProvider,
  type ApiHttpRequest,
  type ApiAppOptions,
  type ParentLearningContext,
} from "./api-tokens.js";
const REVIEW = Symbol("STAFF_LEARNING_REVIEW");
function fail(status: number): never {
  throw new HttpException(
    {
      error: {
        code: status === 409 ? "CONFLICT_STATE" : "LEARNING_REVIEW_FAILED",
        message:
          status === 401
            ? "请重新登录。"
            : status === 403
              ? "仅负责班级的老师可以复核学习摘要。"
              : status === 404
                ? "学生不在负责班级范围。"
                : status === 409
                  ? "来源或发布状态已变化，请刷新后重新核对。"
                  : status === 400
                    ? "请核对日期并明确确认。"
                    : "学习跟进暂不可用，请稍后重试。",
      },
    },
    status,
  );
}
@Controller("staff/learning-review")
class StaffLearningReviewController {
  constructor(
    @Inject(REVIEW) private readonly service: PrismaStaffLearningReviewService,
    @Inject(TRUSTED_AUTH_PROVIDER) private readonly trusted: TrustedAuthProvider,
  ) {}
  private async context(r: ApiHttpRequest) {
    if (
      [
        "x-tenant-id",
        "x-campus-id",
        "x-actor-id",
        "x-user-id",
        "x-member-id",
        "x-role",
        "x-roles",
      ].some((k) => r.headers[k] !== undefined)
    )
      fail(400);
    const a = resolveAuthContext(await this.trusted(r));
    if (!a.ok) fail(401);
    if (
      resolveWebsiteIdentity({ ...a.context.identity, memberships: a.context.memberships })
        ?.role !== "staff"
    )
      fail(403);
    const ms = a.context.memberships.filter(
      (m) =>
        m.status === "ACTIVE" && m.capabilities.includes("care:write") && m.campus_ids.length === 1,
    );
    if (ms.length !== 1) fail(403);
    const m = ms[0]!;
    return {
      tenantId: m.tenant_id,
      campusId: m.campus_ids[0]!,
      actorId: a.context.identity.actor_id,
      capabilities: m.capabilities,
      showContactQueue: r.headers["x-learning-queue"] === "1",
    } satisfies ParentLearningContext & {showContactQueue: boolean};
  }
  private async run(action: () => Promise<unknown>) {
    try {
      return { data: await action() };
    } catch (e) {
      const s = (e as { statusCode?: number }).statusCode;
      fail(s && [400, 403, 404, 409].includes(s) ? s : 503);
    }
  }
  @Get() @Header("Cache-Control", "private, no-store") async list(@Req() r: ApiHttpRequest) {
    const c = await this.context(r);
    if (Object.keys(r.query).length !== 1 || !("date" in r.query)) fail(400);
    return this.run(() => this.service.list(c, r.query.date));
  }
  @Post() @HttpCode(201) async publish(@Req() r: ApiHttpRequest, @Body() b: unknown) {
    const c = await this.context(r);
    if (Object.keys(r.query).length) fail(400);
    return this.run(() => this.service.publish(c, b));
  }
}
@Module({})
export class StaffLearningReviewModule {
  static register(o: ApiAppOptions): DynamicModule {
    return {
      module: StaffLearningReviewModule,
      controllers: [StaffLearningReviewController],
      providers: [
        { provide: REVIEW, useValue: o.staffLearningReview },
        { provide: TRUSTED_AUTH_PROVIDER, useValue: o.getTrustedAuthResult ?? (() => undefined) },
      ],
    };
  }
}
