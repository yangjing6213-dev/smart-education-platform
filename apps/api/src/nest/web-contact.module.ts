import { Body, Controller, Get, Header, HttpException, Inject, Module, Post, Req, type DynamicModule } from "@nestjs/common";
import { resolveAuthContext } from "@student-care/auth";
import { parseWebContactInput, type WebContactInput, type WebContactMessage, type WebContactTopic } from "@student-care/contracts";
import { Prisma, type PrismaClient } from "../generated/prisma/client.js";
import type { MealScope } from "../modules/meals/meal.service.js";
import {
  PUBLIC_MEAL_SCOPE_PROVIDER,
  TRUSTED_AUTH_PROVIDER,
  type ApiAppOptions,
  type ApiHttpRequest,
  type PublicMealScopeProvider,
  type TrustedAuthProvider,
} from "./api-tokens.js";

const CONTACT_OPERATIONS = Symbol("CONTACT_OPERATIONS");
const FORGED_SCOPE_HEADERS = ["x-tenant-id", "x-campus-id", "x-user-id", "x-member-id", "x-actor-id", "x-role"];

type Submission = "ACCEPTED" | "LIMITED" | "CONFLICT";

export interface WebContactOperations {
  submit(scope: MealScope, input: WebContactInput): Promise<Submission>;
  list(scopes: readonly MealScope[]): Promise<readonly WebContactMessage[]>;
}

function reject(status: number, code: string): never {
  throw new HttpException({ error: { code, message: "Request could not be completed." } }, status);
}

function ensureNoScopeOverride(request: ApiHttpRequest, publicSubmission = false) {
  const keys = Object.keys(request.query);
  if (FORGED_SCOPE_HEADERS.some((header) => request.headers[header] !== undefined) ||
      (publicSubmission ? keys.length !== 1 || keys[0] !== "public_ref" : keys.length !== 0)) {
    reject(400, "INVALID_SCOPE");
  }
}

@Controller()
class WebContactController {
  constructor(
    @Inject(CONTACT_OPERATIONS) private readonly operations: WebContactOperations,
    @Inject(PUBLIC_MEAL_SCOPE_PROVIDER) private readonly resolvePublicScope: PublicMealScopeProvider,
    @Inject(TRUSTED_AUTH_PROVIDER) private readonly trusted: TrustedAuthProvider,
  ) {}

  @Post("public/contact-requests")
  @Header("Cache-Control", "no-store")
  public async submit(@Req() request: ApiHttpRequest, @Body() body: unknown) {
    ensureNoScopeOverride(request, true);
    const input = parseWebContactInput(body);
    if (!input) reject(400, "INVALID_CONTACT");
    let scope: MealScope | undefined;
    let outcome: Submission | undefined;
    try {
      scope = await this.resolvePublicScope(request);
      if (scope) outcome = await this.operations.submit(scope, input);
    } catch {
      reject(503, "CONTACT_UNAVAILABLE");
    }
    if (!scope) reject(403, "FORBIDDEN_SCOPE");
    if (outcome === "LIMITED") reject(429, "CONTACT_RATE_LIMITED");
    if (outcome === "CONFLICT") reject(409, "CONTACT_REQUEST_CONFLICT");
    if (outcome !== "ACCEPTED") reject(503, "CONTACT_UNAVAILABLE");
    return { data: { accepted: true } };
  }

  @Get("admin/contact-inbox")
  @Header("Cache-Control", "private, no-store")
  public async inbox(@Req() request: ApiHttpRequest) {
    ensureNoScopeOverride(request);
    const auth = resolveAuthContext(await this.trusted(request));
    if (!auth.ok) reject(401, "UNAUTHENTICATED");
    const scopes = auth.context.memberships
      .filter((member) => member.status === "ACTIVE" && member.capabilities.includes("memberships:manage"))
      .flatMap((member) =>
        member.campus_ids.map((campusId) => ({ tenantId: member.tenant_id, campusId })),
      );
    if (scopes.length === 0) reject(403, "FORBIDDEN_SCOPE");
    try {
      return { data: { messages: await this.operations.list(scopes) } };
    } catch {
      reject(503, "CONTACT_UNAVAILABLE");
    }
  }
}

@Module({})
export class WebContactModule {
  public static register(options: ApiAppOptions): DynamicModule {
    return {
      module: WebContactModule,
      controllers: [WebContactController],
      providers: [
        { provide: CONTACT_OPERATIONS, useValue: options.webContactOperations },
        { provide: PUBLIC_MEAL_SCOPE_PROVIDER, useValue: options.getPublicMealScope ?? (() => undefined) },
        { provide: TRUSTED_AUTH_PROVIDER, useValue: options.getTrustedAuthResult ?? (() => undefined) },
      ],
    };
  }
}

export class PrismaWebContactOperations implements WebContactOperations {
  public constructor(private readonly prisma: PrismaClient) {}

  public submit({ tenantId, campusId }: MealScope, input: WebContactInput): Promise<Submission> {
    return this.prisma.$transaction(async (tx) => {
      // Serialize submission limits and retries for the same public campus.
      const lock = "web-contact:" + tenantId + ":" + campusId;
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lock}, 0))::text`;
      const [prior] = await tx.$queryRaw<
        { contact_name: string; phone: string; topic: WebContactTopic | null }[]
      >`
        SELECT contact_name, phone, topic FROM web_contact_inbox
        WHERE tenant_id = ${tenantId}::uuid AND campus_id = ${campusId}::uuid AND id = ${input.request_id}::uuid
      `;
      if (prior) {
        return prior.phone === input.phone && prior.contact_name === input.contact_name && prior.topic === input.topic
          ? "ACCEPTED" : "CONFLICT";
      }
      const [counts] = await tx.$queryRaw<{ campus: number; phone: number }[]>`
        SELECT count(*) FILTER (WHERE received_at > now() - interval '1 hour')::integer AS campus,
          count(*) FILTER (WHERE phone = ${input.phone})::integer AS phone
        FROM web_contact_inbox
        WHERE tenant_id = ${tenantId}::uuid AND campus_id = ${campusId}::uuid
          AND received_at > now() - interval '1 day'
      `;
      if (!counts || counts.campus >= 100 || counts.phone >= 4) return "LIMITED";
      await tx.$executeRaw`
        INSERT INTO web_contact_inbox (tenant_id, campus_id, id, contact_name, phone, topic)
        VALUES (${tenantId}::uuid, ${campusId}::uuid, ${input.request_id}::uuid,
          ${input.contact_name}, ${input.phone}, ${input.topic})
      `;
      return "ACCEPTED";
    });
  }

  public async list(scopes: readonly MealScope[]): Promise<readonly WebContactMessage[]> {
    if (scopes.length === 0) return [];
    const filters = scopes.map(({ tenantId, campusId }) =>
      Prisma.sql`(tenant_id = ${tenantId}::uuid AND campus_id = ${campusId}::uuid)`,
    );
    const rows = await this.prisma.$queryRaw<(Omit<WebContactMessage, "received_at"> & { received_at: Date })[]>`
      SELECT id, contact_name, phone, topic, received_at FROM web_contact_inbox
      WHERE ${Prisma.join(filters, " OR ")}
      ORDER BY received_at DESC, id DESC LIMIT 50
    `;
    return rows.map(({ received_at, ...row }) => ({ ...row, received_at: received_at.toISOString() }));
  }
}
