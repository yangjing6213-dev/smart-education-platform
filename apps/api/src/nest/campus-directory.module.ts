import { isStaffStartDate } from "@student-care/contracts";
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
import { parseCampusPointCommand, type CampusPointCommand, type CampusPointState } from "@student-care/contracts";
import {
  directoryObject,
  directoryUuid,
  parseDirectoryStudentInput,
  parseDirectoryStaffInput,
  directoryPhone,
  isDirectoryContact,
  type DirectoryContact,
  parseGuardianLink,
  resolveWebsiteIdentity,
  type CampusChoice,
  type DirectoryPayload,
  type DirectoryClassList,
  type DirectoryStudentInput,
  type DirectoryStaffInput,
} from "@student-care/contracts";
import {
  TRUSTED_AUTH_PROVIDER,
  INVITE_AUTH_SERVICE,
  type InviteAuthOperations,
  type ApiAppOptions,
  type ApiHttpRequest,
  type TrustedAuthProvider,
} from "./api-tokens.js";
export interface DirectoryScope {
  tenantId: string;
  campusId: string;
}
export interface DirectoryContext extends DirectoryScope {
  actorId: string;
  role: "admin" | "staff" | "parent";
}
export interface CampusDirectoryOperations {
  campuses(scopes: DirectoryScope[]): Promise<CampusChoice[]>;
  list(ctx: DirectoryContext): Promise<DirectoryPayload>;
  points?(ctx: DirectoryContext, command?: CampusPointCommand): Promise<CampusPointState>;
  campusCreation?(ctx: DirectoryContext): Promise<{ campus_id: string }>;
  createCampus?(ctx: DirectoryContext, name: string): Promise<{ campus_id: string; name: string }>;
  createClass(ctx: DirectoryContext, name: string, teachers?: readonly string[]): Promise<void>;
  classList(ctx: DirectoryContext): Promise<DirectoryClassList>;
  archiveClass?(ctx: DirectoryContext, ref: string, version: number): Promise<void>;
  renameClass(
    ctx: DirectoryContext,
    ref: string,
    input: { name: string; version: number; teachers?: readonly string[]; assignmentRevision?: string },
  ): Promise<void>;
  requestTransfer(
    ctx: DirectoryContext,
    id: string,
    destination: string,
  ): Promise<{ request_id: string; status: "PENDING" }>;
  removeStudent?(ctx: DirectoryContext, id: string, version: number): Promise<void>;
  student(ctx: DirectoryContext, id: string, input: DirectoryStudentInput): Promise<void>;
  staff(ctx: DirectoryContext, id: string, input: DirectoryStaffInput): Promise<void>;
  contact(ctx: DirectoryContext, phone: string, version: number, emergency?: DirectoryContact): Promise<void>;
}
function invalidDirectoryLabel(text: string) {
  return /[<>]/u.test(text) || [...text].some(character => character.charCodeAt(0) < 32);
}
function classTeacherRefs(input: unknown): string[] | undefined {
  if (input === undefined) return;
  if (!Array.isArray(input) || input.length > 200 || !input.every(directoryUuid) || new Set(input).size !== input.length) {
    directoryReject(400, "INVALID_TEACHERS");
  }
  return input;
}
const OPS = Symbol("CAMPUS_DIRECTORY"),
  RAW = Symbol("CAMPUS_RAW_AUTH");
export function directoryReject(status: number, code: string): never {
  throw new HttpException(
    {
      error: {
        code,
        message:
          code === "GUARDIAN_REVIEW_REQUIRED" ? "请使用新版网页或新版小程序重新核对家长与学生资料。" :
          code === "CLASS_IN_USE" ? "班级仍有关联的在园学生、退园档案或负责人，请先核对名单。" :
          code === "STUDENT_IN_USE"
            ? "学生仍有有效绑定或待处理业务，请先核对并处理。"
            : status === 409
              ? "资料已变化，请刷新后重试。"
              : status === 403
                ? "当前账号无权访问此校区或班级。"
                : status === 404
                  ? "资料不存在或不在当前范围内。"
                  : "请求未完成，请核对填写内容。",
      },
    },
    status,
  );
}
@Controller()
class CampusDirectoryController {
  constructor(
    @Inject(OPS) private readonly ops: CampusDirectoryOperations,
    @Inject(TRUSTED_AUTH_PROVIDER) private readonly auth: TrustedAuthProvider,
    @Inject(RAW) private readonly raw: TrustedAuthProvider,
    @Inject(INVITE_AUTH_SERVICE) private readonly accounts: InviteAuthOperations | undefined,
  ) {}
  private clean(r: ApiHttpRequest) {
    if (
      Object.keys(r.query).length ||
      ["x-tenant-id", "x-campus-id", "x-user-id", "x-member-id", "x-actor-id", "x-role"].some(
        (h) => r.headers[h] !== undefined,
      )
    )
      directoryReject(400, "INVALID_SCOPE");
  }
  private async context(r: ApiHttpRequest, role: string): Promise<DirectoryContext> {
    this.clean(r);
    const auth = resolveAuthContext(await this.auth(r));
    if (!auth.ok) directoryReject(401, "UNAUTHENTICATED");
    const identity = resolveWebsiteIdentity({
      ...auth.context.identity,
      memberships: auth.context.memberships,
    });
    if (identity?.role !== role) directoryReject(403, "FORBIDDEN_ROLE");
    const required =
      role === "admin" ? "memberships:manage" : role === "staff" ? "care:write" : "binding:read";
    const m = auth.context.memberships.find(
      (m) =>
        m.status === "ACTIVE" && m.campus_ids.length === 1 && m.capabilities.includes(required),
    );
    if (!m) directoryReject(403, "FORBIDDEN_SCOPE");
    return {
      tenantId: m.tenant_id,
      campusId: m.campus_ids[0]!,
      actorId: auth.context.identity.actor_id,
      role: identity.role,
    };
  }
  private async run<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof HttpException) throw e;
      const adapterConflict = (error: unknown) =>
        directoryObject(error) && directoryObject(error.cause) &&
        ["TransactionWriteConflict", "UniqueConstraintViolation"].includes(String(error.cause.kind));
      if (
        directoryObject(e) &&
        (e.code === "P2034" ||
          e.code === "P2002" ||
          (e.name === "DriverAdapterError" && adapterConflict(e)) ||
          (e.code === "P2010" && directoryObject(e.meta) &&
            (["23505", "40001", "40P01"].includes(String(e.meta.code)) ||
             adapterConflict(e.meta.driverAdapterError))))
      )
        directoryReject(409, "VERSION_CONFLICT");
      directoryReject(503, "DIRECTORY_UNAVAILABLE");
    }
  }
  @Get("admin/directory/points")
  @Header("Cache-Control", "private, no-store")
  async points(@Req() r: ApiHttpRequest) {
    const c = await this.context(r, "admin");
    if (!this.ops.points) directoryReject(404, "POINTS_UNAVAILABLE");
    return { data: await this.run(() => this.ops.points!(c)) };
  }

  @Post("admin/directory/points")
  @Header("Cache-Control", "private, no-store")
  async changePoints(@Req() r: ApiHttpRequest, @Body() value: unknown) {
    const c = await this.context(r, "admin");
    if (!this.ops.points) directoryReject(404, "POINTS_UNAVAILABLE");
    const command = parseCampusPointCommand(value);
    if (!command) directoryReject(400, "INVALID_POINT_COMMAND");
    return { data: await this.run(() => this.ops.points!(c, command)) };
  }

  @Get("admin/directory/campuses")
  @Header("Cache-Control", "private, no-store")
  async campusCreation(@Req() r: ApiHttpRequest) {
    const c = await this.context(r, "admin");
    if (!this.ops.campusCreation) directoryReject(403, "CAMPUS_CREATION_FORBIDDEN");
    return { data: await this.run(() => this.ops.campusCreation!(c)) };
  }

  @Post("admin/directory/campuses")
  @Header("Cache-Control", "private, no-store")
  async createCampus(@Req() r: ApiHttpRequest, @Body() value: unknown) {
    const c = await this.context(r, "admin");
    if (!this.ops.createCampus) directoryReject(403, "CAMPUS_CREATION_FORBIDDEN");
    if (!directoryObject(value) || Object.keys(value).length !== 2 ||
      !directoryUuid(value.campus_id) || typeof value.name !== "string" ||
      !value.name || value.name !== value.name.trim() || value.name.length > 80 ||
      invalidDirectoryLabel(value.name) || value.name.includes("\u007f")) directoryReject(400, "INVALID_INPUT");
    if (value.campus_id !== c.campusId) directoryReject(409, "CAMPUS_CHANGED");
    return { data: { saved: true, ...await this.run(() => this.ops.createCampus!(c, (value.name as string).normalize("NFC"))) } };
  }

  @Get("identity/campuses")
  @Header("Cache-Control", "private, no-store")
  async campuses(@Req() r: ApiHttpRequest) {
    this.clean(r);
    const auth = resolveAuthContext(await this.raw(r));
    if (!auth.ok) directoryReject(401, "UNAUTHENTICATED");
    const scopes = auth.context.memberships
      .filter((m) => m.status === "ACTIVE")
      .flatMap((m) => m.campus_ids.map((campusId) => ({ tenantId: m.tenant_id, campusId })));
    const choices = await this.run(() => this.ops.campuses(scopes));
    const requested = r.headers["x-campus-selection"],
      selected = requested === undefined ? choices[0]?.id : requested;
    if (typeof selected !== "string" || !choices.some((c) => c.id === selected))
      directoryReject(403, "FORBIDDEN_SCOPE");
    return { data: { campuses: choices, selected_id: selected } };
  }
  @Get("admin/directory")
  @Header("Cache-Control", "private, no-store")
  async admin(@Req() r: ApiHttpRequest) {
    const c = await this.context(r, "admin");
    return { data: await this.run(() => this.ops.list(c)) };
  }
  @Get("staff/directory")
  @Header("Cache-Control", "private, no-store")
  async teacher(@Req() r: ApiHttpRequest) {
    const c = await this.context(r, "staff");
    return { data: await this.run(() => this.ops.list(c)) };
  }
  @Get("parent/directory")
  @Header("Cache-Control", "private, no-store")
  async parent(@Req() r: ApiHttpRequest) {
    const c = await this.context(r, "parent");
    return { data: await this.run(() => this.ops.list(c)) };
  }

  @Post("admin/directory/accounts")
  @Header("Cache-Control", "private, no-store")
  async createAccount(@Req() r: ApiHttpRequest, @Body() v: unknown) {
    const c = await this.context(r, "admin");
    if (!this.accounts) directoryReject(503, "ACCOUNT_UNAVAILABLE");
    if (
      !directoryObject(v) ||
      Object.keys(v).some(
        (k) =>
          ![
            "username",
            "display_name",
            "password",
            "role",
            "campus_id",
            "class_refs",
            "guardian",
            "staff_start_date",
          ].includes(k),
      ) ||
      typeof v.username !== "string" ||
      typeof v.display_name !== "string" ||
      typeof v.password !== "string" ||
      !["GUARDIAN", "STAFF", "INSTITUTION_ADMIN"].includes(String(v.role)) ||
      v.campus_id !== c.campusId ||
      (v.class_refs !== undefined &&
        (!Array.isArray(v.class_refs) ||
          v.class_refs.length > 30 ||
          !v.class_refs.every(
            (s) => typeof s === "string" && s.trim() === s && s.length > 0 && s.length <= 80,
          ))) ||
      (v.staff_start_date !== undefined && (v.role !== "STAFF" || !isStaffStartDate(v.staff_start_date)))
    )
      directoryReject(400, "INVALID_INPUT");
    if ((v.role === "GUARDIAN" || v.guardian !== undefined) && !parseGuardianLink(v.guardian, v))
      directoryReject(409, "GUARDIAN_REVIEW_REQUIRED");
    const result = await this.accounts.createManagedAccount({
      scope: {
        actor_id: c.actorId,
        tenant_id: c.tenantId,
        campus_ids: [c.campusId],
        capabilities: ["memberships:manage"],
      },
      username: v.username as string,
      display_name: v.display_name as string,
      password: v.password as string,
      role: v.role as "GUARDIAN" | "STAFF" | "INSTITUTION_ADMIN",
      campus_id: c.campusId,
      class_refs: Array.isArray(v.class_refs) ? (v.class_refs as string[]) : undefined,
      guardian: v.guardian === undefined ? undefined : parseGuardianLink(v.guardian, v),
      staff_start_date: isStaffStartDate(v.staff_start_date) ? v.staff_start_date : undefined,
    });
    if (!result.result.ok)
      directoryReject(
        result.result.reason === "USERNAME_TAKEN"
          ? 409
          : result.result.reason === "FORBIDDEN_SCOPE"
            ? 403
            : 400,
        "ACCOUNT_CREATE_FAILED",
      );
    return { data: { saved: true } };
  }
  @Get("admin/directory/classes")
  @Header("Cache-Control", "private, no-store")
  async classes(@Req() r: ApiHttpRequest) {
    const c = await this.context(r, "admin");
    return { data: await this.run(() => this.ops.classList(c)) };
  }
  @Post("admin/directory/classes/rename")
  @Header("Cache-Control", "private, no-store")
  async rename(@Req() r: ApiHttpRequest, @Body() v: unknown) {
    const c = await this.context(r, "admin");
    if (
      !directoryObject(v) ||
      !Object.keys(v).every((key) => ["class_ref", "name", "version", "teacher_actor_ids", "assignment_revision"].includes(key)) ||
      ![v.name, v.class_ref].every(
        (n) =>
          typeof n === "string" &&
          n === n.trim() &&
          n.length > 0 &&
          n.length <= 80 &&
          ![...n].some((ch) => ch.charCodeAt(0) < 32 || ch === "<" || ch === ">"),
      ) ||
      !Number.isSafeInteger(v.version) ||
      Number(v.version) < 1 ||
      Number(v.version) >= 2147483647
    )
      directoryReject(400, "INVALID_INPUT");
    const teachers = classTeacherRefs(v.teacher_actor_ids);
    const assignmentRevision = v.assignment_revision;
    if (teachers !== undefined && (typeof assignmentRevision !== "string" || !/^[a-f0-9]{64}$/.test(assignmentRevision))) {
      directoryReject(400, "INVALID_ASSIGNMENT_REVISION");
    }
    await this.run(() =>
      this.ops.renameClass(c, v.class_ref as string, {
        name: v.name as string,
        version: v.version as number,
        ...(teachers === undefined ? {} : { teachers, assignmentRevision: assignmentRevision as string }),
      }),
    );
    return { data: { saved: true } };
  }
  @Post("admin/directory/classes/archive")
  @Header("Cache-Control", "private, no-store")
  async archive(@Req() r: ApiHttpRequest, @Body() value: unknown) {
    const c = await this.context(r, "admin");
    if (!directoryObject(value) || Object.keys(value).length !== 3 ||
      !directoryUuid(value.campus_id) || typeof value.class_ref !== "string" ||
      value.class_ref.trim() !== value.class_ref || !value.class_ref || value.class_ref.length > 80 ||
      invalidDirectoryLabel(value.class_ref) ||
      !Number.isSafeInteger(value.version) || Number(value.version) < 1 || Number(value.version) >= 2147483647)
      directoryReject(400, "INVALID_INPUT");
    if (value.campus_id !== c.campusId) directoryReject(409, "CAMPUS_CHANGED");
    const archive = this.ops.archiveClass;
    if (!archive) directoryReject(503, "DIRECTORY_UNAVAILABLE");
    await this.run(() => archive.call(this.ops, c, value.class_ref as string, Number(value.version)));
    return { data: { saved: true } };
  }
  @Post("admin/directory/students/:id/transfer")
  @Header("Cache-Control", "private, no-store")
  async adminTransfer(@Req() r: ApiHttpRequest, @Param("id") id: string, @Body() v: unknown) {
    return this.transfer(r, id, v, "admin");
  }
  @Post("staff/directory/students/:id/transfer")
  @Header("Cache-Control", "private, no-store")
  async staffTransfer(@Req() r: ApiHttpRequest, @Param("id") id: string, @Body() v: unknown) {
    return this.transfer(r, id, v, "staff");
  }
  private async transfer(r: ApiHttpRequest, id: string, v: unknown, role: string) {
    const c = await this.context(r, role);
    if (
      !directoryUuid(id) ||
      !directoryObject(v) ||
      Object.keys(v).join(",") !== "destination_class_ref" ||
      typeof v.destination_class_ref !== "string" ||
      v.destination_class_ref.trim() !== v.destination_class_ref ||
      !v.destination_class_ref ||
      v.destination_class_ref.length > 80
    )
      directoryReject(400, "INVALID_INPUT");
    const receipt = await this.run(() =>
      this.ops.requestTransfer(c, id, v.destination_class_ref as string),
    );
    return { data: { saved: true, ...receipt } };
  }
  @Post("admin/directory/classes")
  @Header("Cache-Control", "private, no-store")
  async createClass(@Req() r: ApiHttpRequest, @Body() v: unknown) {
    const c = await this.context(r, "admin");
    if (
      !directoryObject(v) ||
      !Object.keys(v).every((key) => ["name", "teacher_actor_ids", "campus_id"].includes(key)) ||
      typeof v.name !== "string" ||
      v.name !== v.name.trim() ||
      !v.name ||
      v.name.length > 80 ||
      [...v.name].some((c) => c.charCodeAt(0) < 32 || c === "<" || c === ">")
    )
      directoryReject(400, "INVALID_INPUT");
    if (v.campus_id !== undefined && v.campus_id !== c.campusId) directoryReject(409, "CAMPUS_CHANGED");
    const teachers = classTeacherRefs(v.teacher_actor_ids);
    await this.run(() => this.ops.createClass(c, v.name as string, teachers));
    return { data: { saved: true } };
  }
  @Post("admin/directory/students/:id")
  @Header("Cache-Control", "private, no-store")
  async adminStudent(@Req() r: ApiHttpRequest, @Param("id") id: string, @Body() v: unknown) {
    return this.saveStudent(r, id, v, "admin");
  }
  @Post("staff/directory/students/:id")
  @Header("Cache-Control", "private, no-store")
  async teacherStudent(@Req() r: ApiHttpRequest, @Param("id") id: string, @Body() v: unknown) {
    return this.saveStudent(r, id, v, "staff");
  }
  @Post("admin/directory/students/:id/remove")
  @Header("Cache-Control", "private, no-store")
  async adminRemoveStudent(@Req() r: ApiHttpRequest, @Param("id") id: string, @Body() v: unknown) {
    return this.removeStudent(r, id, v, "admin");
  }
  @Post("staff/directory/students/:id/remove")
  @Header("Cache-Control", "private, no-store")
  async staffRemoveStudent(@Req() r: ApiHttpRequest, @Param("id") id: string, @Body() v: unknown) {
    return this.removeStudent(r, id, v, "staff");
  }
  private async removeStudent(r: ApiHttpRequest, id: string, v: unknown, role: "admin" | "staff") {
    const c = await this.context(r, role);
    if (!directoryUuid(id) || !directoryObject(v) || Object.keys(v).length !== 1 ||
        !Number.isSafeInteger(v.version) || Number(v.version) < 0 || Number(v.version) >= 2147483647)
      directoryReject(400, "INVALID_INPUT");
    const remove = this.ops.removeStudent;
    if (!remove) directoryReject(503, "DIRECTORY_UNAVAILABLE");
    await this.run(() => remove.call(this.ops, c, id, Number(v.version)));
    return { data: { saved: true } };
  }
  private async saveStudent(r: ApiHttpRequest, id: string, v: unknown, role: string) {
    const c = await this.context(r, role),
      input = parseDirectoryStudentInput(v);
    if (!directoryUuid(id) || !input) directoryReject(400, "INVALID_INPUT");
    await this.run(() => this.ops.student(c, id, input));
    return { data: { saved: true } };
  }
  @Post("admin/directory/staff/:id")
  @Header("Cache-Control", "private, no-store")
  async staff(@Req() r: ApiHttpRequest, @Param("id") id: string, @Body() v: unknown) {
    const c = await this.context(r, "admin"),
      input = parseDirectoryStaffInput(v);
    if (!directoryUuid(id) || !input) directoryReject(400, "INVALID_INPUT");
    await this.run(() => this.ops.staff(c, id, input));
    return { data: { saved: true } };
  }
  @Post("parent/directory/contact")
  @Header("Cache-Control", "private, no-store")
  async contact(@Req() r: ApiHttpRequest, @Body() v: unknown) {
    const c = await this.context(r, "parent");
    if (
      !directoryObject(v) ||
      !["phone,version", "emergency_contact,phone,version"].includes(Object.keys(v).sort().join(",")) ||
      ("emergency_contact" in v && !isDirectoryContact(v.emergency_contact)) ||
      !directoryPhone(v.phone) ||
      !v.phone ||
      !Number.isSafeInteger(v.version) ||
      Number(v.version) < 0
    )
      directoryReject(400, "INVALID_INPUT");
    await this.run(() => this.ops.contact(c, v.phone as string, v.version as number, v.emergency_contact as DirectoryContact | undefined));
    return { data: { saved: true } };
  }
}
@Module({})
export class CampusDirectoryModule {
  static register(options: ApiAppOptions, raw: TrustedAuthProvider): DynamicModule {
    return {
      module: CampusDirectoryModule,
      controllers: [CampusDirectoryController],
      providers: [
        { provide: OPS, useValue: options.campusDirectoryOperations },
        { provide: INVITE_AUTH_SERVICE, useValue: options.inviteAuthService },
        { provide: TRUSTED_AUTH_PROVIDER, useValue: options.getTrustedAuthResult },
        { provide: RAW, useValue: raw },
      ],
    };
  }
}
