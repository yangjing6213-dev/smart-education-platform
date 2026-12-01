import { Controller,Get,Header,HttpException,Inject,Module,Req,type DynamicModule } from "@nestjs/common";
import {resolveAuthContext} from "@student-care/auth";
import {resolveWebsiteIdentity,parseLearningSafetyFilter} from "@student-care/contracts";
import {TRUSTED_AUTH_PROVIDER,type TrustedAuthProvider,type ApiHttpRequest,type ApiAppOptions} from "./api-tokens.js";
import type {CampusOperations,CampusOperationsContext} from "../modules/campus-operations/prisma-campus-operations.service.js";
const OPS=Symbol("CAMPUS_OPERATIONS");
function fail(status:number,code:string):never{throw new HttpException({error:{code,message:status===401?"登录已失效，请重新登录。":status===403?"当前账号没有这项权限。":status===400?"请选择不超过31天的有效日期。":"汇总服务暂不可用，请稍后重试。"}},status);}
@Controller("admin/operations")
class CampusOperationsController{
  constructor(@Inject(OPS)private readonly operations:CampusOperations,@Inject(TRUSTED_AUTH_PROVIDER)private readonly trusted:TrustedAuthProvider){}
  private async context(r:ApiHttpRequest):Promise<CampusOperationsContext>{
    if(["x-tenant-id","x-campus-id","x-actor-id","x-user-id","x-member-id","x-role","x-roles"].some(key=>r.headers[key]!==undefined))fail(400,"INVALID_SCOPE");
    const auth=resolveAuthContext(await this.trusted(r));if(!auth.ok)fail(401,"UNAUTHENTICATED");
    if(resolveWebsiteIdentity({...auth.context.identity,memberships:auth.context.memberships})?.role!=="admin")fail(403,"FORBIDDEN_ROLE");
    const ms=auth.context.memberships.filter(m=>m.status==="ACTIVE"&&m.campus_ids.length===1&&m.capabilities.includes("memberships:manage"));
    if(ms.length!==1)fail(403,"FORBIDDEN_SCOPE");const m=ms[0]!;
    return {tenantId:m.tenant_id,campusId:m.campus_ids[0]!,actorId:auth.context.identity.actor_id,capabilities:m.capabilities};
  }
  @Get("learning-safety") @Header("Cache-Control","private, no-store")
  async learning(@Req()r:ApiHttpRequest){
    const c=await this.context(r),filter=parseLearningSafetyFilter(r.query);if(!filter)fail(400,"INVALID_LEARNING_FILTER");
    try{return{data:await this.operations.learning(c,filter)};}catch(error){const e=error as {statusCode?:number;code?:string};fail([400,403].includes(e.statusCode??0)?e.statusCode!:503,e.code??"LEARNING_UNAVAILABLE");}
  }
}
@Module({}) export class CampusOperationsModule{
  static register(options:ApiAppOptions):DynamicModule{return{module:CampusOperationsModule,controllers:[CampusOperationsController],providers:[{provide:OPS,useValue:options.campusOperations},{provide:TRUSTED_AUTH_PROVIDER,useValue:options.getTrustedAuthResult??(()=>undefined)}]};}
}
