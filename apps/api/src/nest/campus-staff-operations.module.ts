import {Body,Controller,Get,Header,HttpCode,HttpException,Inject,Module,Param,Post,Req,type DynamicModule} from "@nestjs/common";
import {resolveAuthContext} from "@student-care/auth";
import {resolveWebsiteIdentity} from "@student-care/contracts";
import type {CampusStaffOperations} from "../modules/campus-operations/prisma-campus-staff-operations.service.js";
import type {CampusOperationsContext} from "../modules/campus-operations/prisma-campus-operations.service.js";
import {TRUSTED_AUTH_PROVIDER,type TrustedAuthProvider,type ApiHttpRequest,type ApiAppOptions} from "./api-tokens.js";
const OPS=Symbol("CAMPUS_STAFF_OPERATIONS");
function fail(status:number,code:string):never{throw new HttpException({error:{code,message:status===401?"登录已失效，请重新登录。":status===403?"当前账号无权管理此校区老师资料。":status===404?"记录不存在或不在当前校区。":status===409?"状态或版本已变化，请刷新后核对。":status===400?"请核对填写内容并明确确认。":"老师支持服务暂不可用，请稍后重试。"}},status);}
@Controller("admin/staff-operations") class CampusStaffOperationsController{
 constructor(@Inject(OPS)private readonly ops:CampusStaffOperations,@Inject(TRUSTED_AUTH_PROVIDER)private readonly trusted:TrustedAuthProvider){}
 private async context(r:ApiHttpRequest):Promise<CampusOperationsContext>{if(Object.keys(r.query).length||["x-tenant-id","x-campus-id","x-actor-id","x-user-id","x-member-id","x-role","x-roles"].some(k=>r.headers[k]!==undefined))fail(400,"INVALID_SCOPE");const auth=resolveAuthContext(await this.trusted(r));if(!auth.ok)fail(401,"UNAUTHENTICATED");if(resolveWebsiteIdentity({...auth.context.identity,memberships:auth.context.memberships})?.role!=="admin")fail(403,"FORBIDDEN_ROLE");const ms=auth.context.memberships.filter(m=>m.status==="ACTIVE"&&m.campus_ids.length===1&&m.capabilities.includes("memberships:manage"));if(ms.length!==1)fail(403,"FORBIDDEN_SCOPE");const m=ms[0]!;return{tenantId:m.tenant_id,campusId:m.campus_ids[0]!,actorId:auth.context.identity.actor_id,capabilities:m.capabilities};}
 private async run<T>(action:()=>Promise<T>){try{return{data:await action()};}catch(e){const err=e as {statusCode?:number;code?:string};fail([400,403,404,409].includes(err.statusCode??0)?err.statusCode!:503,err.code??"STAFF_OPERATIONS_UNAVAILABLE");}}
 @Get() @Header("Cache-Control","private, no-store")async list(@Req()r:ApiHttpRequest){const c=await this.context(r);return this.run(()=>this.ops.list(c));}
 @Post()async create(@Req()r:ApiHttpRequest,@Body()b:unknown){const c=await this.context(r);return this.run(()=>this.ops.create(c,b));}
 @Post(":id/state") @HttpCode(200)async update(@Req()r:ApiHttpRequest,@Param("id")id:string,@Body()b:unknown){const c=await this.context(r);return this.run(()=>this.ops.update(c,id,b));}
}
@Module({})export class CampusStaffOperationsModule{static register(o:ApiAppOptions):DynamicModule{return{module:CampusStaffOperationsModule,controllers:[CampusStaffOperationsController],providers:[{provide:OPS,useValue:o.campusStaffOperations},{provide:TRUSTED_AUTH_PROVIDER,useValue:o.getTrustedAuthResult??(()=>undefined)}]};}}
