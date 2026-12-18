import { Body, Controller, Get, Header, HttpException, Inject, Module, Post, Req, type DynamicModule } from "@nestjs/common";
import { resolveAuthContext } from "@student-care/auth";
import { contactCampusNames, publishedCampusIntroductions } from "../modules/campus-content/prisma-campus-introductions.service.js";
import { isContactKey, parseWebContactUpdate, type WebContactUpdate, parseWebContactInput, type WebContactInput, type WebContactMessage, type WebContactTopic } from "@student-care/contracts";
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
  list(scopes: readonly MealScope[], actor?:string, before?:string): Promise<readonly WebContactMessage[]>;
  update?(scopes:readonly MealScope[], actor:string, input:WebContactUpdate): Promise<boolean>;
}

function reject(status: number, code: string): never {
  throw new HttpException({ error: { code, message: "Request could not be completed." } }, status);
}

function ensureNoScopeOverride(request: ApiHttpRequest, publicSubmission = false, paging = false) {
  const keys = Object.keys(request.query);
  if (FORGED_SCOPE_HEADERS.some((header) => request.headers[header] !== undefined) ||
      (publicSubmission ? keys.length !== 1 || keys[0] !== "public_ref" : keys.length !== 0 && !(paging && keys.length===1 && isContactKey(request.query.before)))) {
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

  private async authorized(request:ApiHttpRequest){
    const auth = resolveAuthContext(await this.trusted(request));
    if (!auth.ok) reject(401, "UNAUTHENTICATED");
    const scopes = auth.context.memberships
      .filter((member) => member.status === "ACTIVE" && member.capabilities.includes("memberships:manage"))
      .flatMap((member) =>
        member.campus_ids.map((campusId) => ({ tenantId: member.tenant_id, campusId })),
      );
    if (scopes.length === 0) reject(403, "FORBIDDEN_SCOPE");
    return {scopes,actor:auth.context.identity.actor_id};
  }

  @Post("admin/contact-inbox")
  @Header("Cache-Control", "private, no-store")
  public async followUp(@Req() request:ApiHttpRequest,@Body() body:unknown){
    ensureNoScopeOverride(request);
    const {scopes,actor}=await this.authorized(request);
    const update=parseWebContactUpdate(body);
    if (!update) reject(400,"INVALID_CONTACT_UPDATE");
    if (!this.operations.update) reject(503,"CONTACT_UNAVAILABLE");
    const ok=await this.operations.update(scopes,actor,update).catch(()=>reject(503,"CONTACT_UNAVAILABLE"));
    if (!ok) reject(409,"CONTACT_STATE_CHANGED");
    return {data:{updated:true}};
  }

  @Get("admin/contact-inbox")
  @Header("Cache-Control", "private, no-store")
  public async inbox(@Req() request: ApiHttpRequest) {
    ensureNoScopeOverride(request,false,true);
    const {scopes,actor}=await this.authorized(request);
    try {
      return { data: { messages: await this.operations.list(scopes,actor,request.query.before as string|undefined) } };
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
  public constructor(private readonly prisma: PrismaClient, private readonly ownerTenantId?: string) {}

  public submit({ tenantId, campusId }: MealScope, input: WebContactInput): Promise<Submission> {
    return this.prisma.$transaction(async (tx) => {
      // Serialize submission limits and retries for the same public campus.
      const lock = "web-contact:" + tenantId + ":" + campusId;
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lock}, 0))::text`;
      const [prior] = await tx.$queryRaw<
        { contact_name: string; phone: string; topic: WebContactTopic | null; campus_preference:string|null }[]
      >`
        SELECT contact_name, phone, topic, campus_preference FROM web_contact_inbox
        WHERE tenant_id = ${tenantId}::uuid AND campus_id = ${campusId}::uuid AND id = ${input.request_id}::uuid
      `;
      if (prior) {
        return prior.phone === input.phone && prior.contact_name === input.contact_name && prior.topic === input.topic && prior.campus_preference === (input.campus_preference ?? null)
          ? "ACCEPTED" : "CONFLICT";
      }
      if (input.campus_preference) {
        const names = await contactCampusNames(tx, tenantId, this.ownerTenantId);
        if (!names.some(name => name === input.campus_preference)) {
          const published = await publishedCampusIntroductions(tx, tenantId);
          if (!published.some(campus => campus.name === input.campus_preference)) return "CONFLICT";
        }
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
        INSERT INTO web_contact_inbox (tenant_id, campus_id, id, contact_name, phone, topic, campus_preference)
        VALUES (${tenantId}::uuid, ${campusId}::uuid, ${input.request_id}::uuid,
          ${input.contact_name}, ${input.phone}, ${input.topic}, ${input.campus_preference ?? null})
      `;
      return "ACCEPTED";
    });
  }

  // The public request id is not globally unique. Scope both the cursor and every mutation.
  private scoped(scopes:readonly MealScope[]){
    const filters=scopes.map(({tenantId,campusId})=>Prisma.sql`(i.tenant_id=${tenantId}::uuid AND i.campus_id=${campusId}::uuid)`);
    return Prisma.sql`SELECT i.*,encode(sha256(uuid_send(i.tenant_id)||uuid_send(i.campus_id)||uuid_send(i.id)), 'hex') AS key
      FROM web_contact_inbox i WHERE (${Prisma.join(filters," OR ")})`;
  }

  public async list(scopes:readonly MealScope[],actor?:string,before?:string):Promise<readonly WebContactMessage[]>{
    if (!scopes.length) return [];
    const cursor=before ? Prisma.sql`WHERE (q.received_at,q.id,q.key)<(SELECT received_at,id,key FROM scoped WHERE key=${before})` : Prisma.empty;
    const rows = await this.prisma.$queryRaw<(Omit<WebContactMessage,"received_at"> & {received_at:Date})[]>`
      WITH scoped AS (${this.scoped(scopes)})
      SELECT q.key,q.id,q.contact_name,q.phone,q.topic,q.received_at,q.version,q.status,q.campus_preference,c.name AS campus_name,
        CASE WHEN q.owner_id IS NULL THEN 'FREE' WHEN q.owner_id=${actor??null}::uuid THEN 'SELF' ELSE 'OTHER' END AS owner
      FROM scoped q JOIN campuses c ON c.tenant_id=q.tenant_id AND c.id=q.campus_id
      ${cursor} ORDER BY q.received_at DESC,q.id DESC,q.key DESC LIMIT 50`;
    return rows.map(({received_at,...row})=>({...row,received_at:received_at.toISOString()}));
  }

  public async update(scopes:readonly MealScope[],actor:string,input:WebContactUpdate){
    if(!scopes.length) return false;
    const {action,key,version}=input;
    const count=await this.prisma.$executeRaw`
      WITH scoped AS (${this.scoped(scopes)}), changed AS (
        UPDATE web_contact_inbox i SET owner_id=${actor}::uuid, version=i.version+1,
          status=CASE WHEN ${action}='CLAIM' THEN i.status ELSE ${action} END
        FROM scoped s WHERE s.key=${key} AND (s.tenant_id,s.campus_id,s.id)=(i.tenant_id,i.campus_id,i.id)
          AND i.version=${version} AND i.status<>'CLOSED' AND (
            (${action}='CLAIM' AND i.owner_id IS NULL) OR
            (i.owner_id=${actor}::uuid AND (
              (${action}='CONTACTED' AND i.status='PENDING') OR
              (${action}='BOOKED' AND i.status='CONTACTED') OR ${action}='CLOSED')))
        RETURNING i.tenant_id,i.campus_id,i.id,i.version,i.owner_id
      )
      INSERT INTO web_contact_events (tenant_id,campus_id,message_id,version,actor_id,action)
        SELECT changed.*, ${action} FROM changed`;
    return count===1;
  }
}
