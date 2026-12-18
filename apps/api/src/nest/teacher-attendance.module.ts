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
  type DynamicModule,
} from "@nestjs/common";
import { resolveAuthContext } from "@student-care/auth";
import { resolveWebsiteIdentity } from "@student-care/contracts";
import { containsForgedIdentityClaim } from "../plugins/forged-identity-claims.js";
import { AttendanceProblem, businessDate, reject } from "../modules/teacher-attendance/rules.js";
import type {
  TeacherAttendanceService,
  Operation,
  TeacherAttendanceContext,
} from "../modules/teacher-attendance/service.js";
import {
  TRUSTED_AUTH_PROVIDER,
  type TrustedAuthProvider,
  type ApiAppOptions,
  type ApiHttpRequest,
} from "./api-tokens.js";
const ATTENDANCE = Symbol("TEACHER_ATTENDANCE");
const RAW_AUTH = Symbol("TEACHER_ATTENDANCE_RAW_AUTH");

@Controller()
class TeacherAttendanceController {
  constructor(
    @Inject(TRUSTED_AUTH_PROVIDER) private readonly trusted: TrustedAuthProvider,
    @Inject(RAW_AUTH) private readonly rawAuth: TrustedAuthProvider,
    @Inject(ATTENDANCE) private readonly service: TeacherAttendanceService,
  ) {}
  private async run(
    r: ApiHttpRequest,
    manager: boolean,
    operation: Operation | "listLeaves",
    payload?: unknown,
    id?: string,
  ) {
    try {
      if (
        containsForgedIdentityClaim(r.query, r.headers) ||
        r.headers["x-tenant-id"] !== undefined ||
        r.headers["x-campus-id"] !== undefined
      )
        reject("INVALID_INPUT");
      const allowed = operation === "read" ? (manager ? ["month", "scope"] : ["month"]) : [];
      if (Object.keys(r.query).some((k) => !allowed.includes(k))) reject("INVALID_INPUT");
      const resolved = resolveAuthContext(await this.trusted(r));
      if (!resolved.ok) reject("UNAUTHENTICATED", 401);
      const auth = resolved.context;
      const identity = resolveWebsiteIdentity({ ...auth.identity, memberships: auth.memberships });
      if (identity?.role !== (manager ? "admin" : "staff")) reject("FORBIDDEN_SCOPE", 403);
      const memberships = auth.memberships.filter(
        (m) => m.status === "ACTIVE" && (!manager || m.capabilities.includes("memberships:manage")),
      );
      const tenants = new Set(memberships.map((m) => m.tenant_id)),
        campuses = new Set(memberships.flatMap((m) => m.campus_ids));
      if (tenants.size !== 1 || campuses.size !== 1) reject("FORBIDDEN_SCOPE", 403);
      const scope: TeacherAttendanceContext = {
        tenant: memberships[0]!.tenant_id,
        campus: [...campuses][0]!,
        actor: auth.identity.actor_id,
        manager,
      };
      if (operation === "listLeaves") return { data: await this.service.listLeaves(scope) };
      const month = r.query.month ?? businessDate(new Date()).slice(0, 7);
      if (manager && r.query.scope === "all") {
        const raw = resolveAuthContext(await this.rawAuth(r));
        if (!raw.ok || raw.context.identity.actor_id !== scope.actor)
          reject("FORBIDDEN_SCOPE", 403);
        scope.allowedCampuses = raw.context.memberships
          .filter(
            (m) =>
              m.tenant_id === scope.tenant &&
              m.status === "ACTIVE" &&
              m.capabilities.includes("memberships:manage"),
          )
          .flatMap((m) => m.campus_ids);
      }
      if (
        typeof month !== "string" ||
        !/^20\d\d-(0[1-9]|1[0-2])$/.test(month) ||
        (r.query.scope !== undefined && r.query.scope !== "all")
      )
        reject("INVALID_INPUT");
      const data =
        operation === "read"
          ? await this.service.read(scope, month, r.query.scope === "all")
          : await this.service.write(scope, operation, payload, id);
      return { data };
    } catch (e) {
      const problem =
        e instanceof AttendanceProblem ? e : new AttendanceProblem("UNAVAILABLE", 503);
      throw new HttpException(problem.response(), problem.status);
    }
  }
  @Get("staff/teacher-attendance")
  @Header("Cache-Control", "private, no-store")
  staff(@Req() r: ApiHttpRequest) {
    return this.run(r, false, "read");
  }
  @Get("admin/teacher-attendance")
  @Header("Cache-Control", "private, no-store")
  admin(@Req() r: ApiHttpRequest) {
    return this.run(r, true, "read");
  }
  @Get("staff/teacher-attendance/leaves")
  @Header("Cache-Control", "private, no-store")
  leaves(@Req() r: ApiHttpRequest) {
    return this.run(r, false, "listLeaves");
  }
  @Post("staff/teacher-attendance/leaves")
  leave(@Req() r: ApiHttpRequest, @Body() b: unknown) {
    return this.run(r, false, "leave", b);
  }
  @Get("admin/teacher-attendance/leaves")
  @Header("Cache-Control", "private, no-store")
  pendingLeaves(@Req() r: ApiHttpRequest) {
    return this.run(r, true, "listLeaves");
  }
  @Post("admin/teacher-attendance/leaves/:id/review")
  leaveReview(@Req() r: ApiHttpRequest, @Body() b: unknown, @Param("id") id: string) {
    return this.run(r, true, "leaveReview", b, id);
  }
  @Post("staff/teacher-attendance/punch")
  punch(@Req() r: ApiHttpRequest, @Body() b: unknown) {
    return this.run(r, false, "punch", b);
  }
  @Post("staff/teacher-attendance/corrections")
  correct(@Req() r: ApiHttpRequest, @Body() b: unknown) {
    return this.run(r, false, "correct", b);
  }
  @Post("admin/teacher-attendance/corrections/:id/review")
  review(@Req() r: ApiHttpRequest, @Body() b: unknown, @Param("id") id: string) {
    return this.run(r, true, "review", b, id);
  }
  @Post("admin/teacher-attendance/rules")
  rules(@Req() r: ApiHttpRequest, @Body() b: unknown) {
    return this.run(r, true, "rules", b);
  }
  @Post("admin/teacher-attendance/exceptions")
  exception(@Req() r: ApiHttpRequest, @Body() b: unknown) {
    return this.run(r, true, "exception", b);
  }
  @Post("admin/teacher-attendance/enrollments")
  enroll(@Req() r: ApiHttpRequest, @Body() b: unknown) {
    return this.run(r, true, "enroll", b);
  }
}
@Module({})
export class TeacherAttendanceModule {
  static register(o: ApiAppOptions, raw: TrustedAuthProvider): DynamicModule {
    return {
      module: TeacherAttendanceModule,
      controllers: [TeacherAttendanceController],
      providers: [
        { provide: ATTENDANCE, useValue: o.teacherAttendance },
        { provide: RAW_AUTH, useValue: raw },
        { provide: TRUSTED_AUTH_PROVIDER, useValue: o.getTrustedAuthResult ?? (() => undefined) },
      ],
    };
  }
}
