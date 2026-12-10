import {Body,Controller,Get,Header,HttpCode,HttpException,Inject,Module,Param,Post,Req,type DynamicModule} from "@nestjs/common";
import {resolveAuthContext} from "@student-care/auth";
import {resolveWebsiteIdentity} from "@student-care/contracts";
import type {PlatformContext,PlatformOperations} from "../modules/campus-operations/prisma-platform-operations.service.js";
import {TRUSTED_AUTH_PROVIDER,type TrustedAuthProvider,type ApiHttpRequest,type ApiAppOptions} from "./api-tokens.js";
const OPS=Symbol("PLATFORM_OPERATIONS");
function fail(status:number,code:string):never{throw new HttpException({error:{code,message:status===401?"登录已失效，请重新登录。":status===403?"此功能仅供获授权的平台管理员使用。":status===404?"机构或支持记录不存在。":status===409?"状态、版本或保护条件不允许本次操作，请刷新核对。":status===400?"请核对填写内容并明确确认。":"平台运营服务暂不可用，请稍后重试。"}},status);}
@Controller("admin/platform-operations")class PlatformOperationsController{
 constructor(@Inject(OPS)private readonly ops:PlatformOperations,@Inject(TRUSTED_AUTH_PROVIDER)private readonly trusted:TrustedAuthProvider){}
 private async context(r:ApiHttpRequest):Promise<PlatformContext>{if(Object.keys(r.query).length||["x-tenant-id","x-campus-id","x-user-id","x-actor-id","x-role","x-roles","x-member-id"].some(k=>r.headers[k]!==undefined))fail(400,"INVALID_SCOPE");const auth=resolveAuthContext(await this.trusted(r));if(!auth.ok)fail(401,"UNAUTHENTICATED");if(resolveWebsiteIdentity({...auth.context.identity,memberships:auth.context.memberships})?.role!=="admin")fail(403,"FORBIDDEN_ROLE");return{actorId:auth.context.identity.actor_id,tenantIds:auth.context.memberships.filter(m=>m.status==="ACTIVE").map(m=>m.tenant_id),capabilities:[...new Set(auth.context.memberships.filter(m=>m.status==="ACTIVE").flatMap(m=>m.capabilities))]};}
 private async run<T>(action:()=>Promise<T>){try{return{data:await action()};}catch(e){const err=e as {statusCode?:number;code?:string};fail([400,403,404,409].includes(err.statusCode??0)?err.statusCode!:503,err.code??"PLATFORM_UNAVAILABLE");}}
 @Get("access") @Header("Cache-Control","private, no-store")async access(@Req()r:ApiHttpRequest){const c=await this.context(r);return this.run(()=>this.ops.access(c));}
 @Get() @Header("Cache-Control","private, no-store")async list(@Req()r:ApiHttpRequest){const c=await this.context(r);return this.run(()=>this.ops.list(c));}
 @Post("tenants/:id") @HttpCode(200)async configure(@Req()r:ApiHttpRequest,@Param("id")id:string,@Body()b:unknown){const c=await this.context(r);return this.run(()=>this.ops.configure(c,id,b));}
 @Post("support-cases")async createCase(@Req()r:ApiHttpRequest,@Body()b:unknown){const c=await this.context(r);return this.run(()=>this.ops.createCase(c,b));}
 @Post("support-cases/:id/state") @HttpCode(200)async updateCase(@Req()r:ApiHttpRequest,@Param("id")id:string,@Body()b:unknown){const c=await this.context(r);return this.run(()=>this.ops.updateCase(c,id,b));}
}
@Module({})export class PlatformOperationsModule{static register(o:ApiAppOptions):DynamicModule{return{module:PlatformOperationsModule,controllers:[PlatformOperationsController],providers:[{provide:OPS,useValue:o.platformOperations},{provide:TRUSTED_AUTH_PROVIDER,useValue:o.getTrustedAuthResult??(()=>undefined)}]};}}
