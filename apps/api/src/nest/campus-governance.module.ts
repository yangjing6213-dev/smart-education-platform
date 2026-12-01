import {Body,Controller,Get,Header,HttpCode,HttpException,Inject,Module,Param,Post,Req,type DynamicModule} from "@nestjs/common";
import {resolveAuthContext} from "@student-care/auth";
import {governancePolicies,resolveWebsiteIdentity} from "@student-care/contracts";
import type {CampusGovernanceOperations,GovernanceContext} from "../modules/campus-operations/prisma-campus-governance.service.js";
import {TRUSTED_AUTH_PROVIDER,type TrustedAuthProvider,type ApiHttpRequest,type ApiAppOptions} from "./api-tokens.js";
const OPS=Symbol("CAMPUS_GOVERNANCE");
function fail(status:number,code:string):never{throw new HttpException({error:{code,message:status===401?"登录已失效，请重新登录。":status===403?"当前账号没有这项权限。":status===404?"资料不存在或不在当前范围。":status===409?"状态或版本已变化，请刷新后核对。":status===400?"请核对填写内容并明确确认。":"资料服务暂不可用，请稍后重试。"}},status);}
@Controller() class CampusGovernanceController{
 constructor(@Inject(OPS)private readonly ops:CampusGovernanceOperations,@Inject(TRUSTED_AUTH_PROVIDER)private readonly trusted:TrustedAuthProvider){}
 private async context(r:ApiHttpRequest,role:"admin"|"parent",write=false):Promise<GovernanceContext>{
  if(Object.keys(r.query).length||["x-tenant-id","x-campus-id","x-actor-id","x-user-id","x-member-id","x-role","x-roles"].some(k=>r.headers[k]!==undefined))fail(400,"INVALID_SCOPE");const auth=resolveAuthContext(await this.trusted(r));if(!auth.ok)fail(401,"UNAUTHENTICATED");if(resolveWebsiteIdentity({...auth.context.identity,memberships:auth.context.memberships})?.role!==role)fail(403,"FORBIDDEN_ROLE");
  const required=role==="admin"?"memberships:manage":write?"binding:apply":"binding:read",ms=auth.context.memberships.filter(m=>m.status==="ACTIVE"&&m.campus_ids.length===1&&m.capabilities.includes(required));if(ms.length!==1)fail(403,"FORBIDDEN_SCOPE");const m=ms[0]!;return{tenantId:m.tenant_id,campusId:m.campus_ids[0]!,actorId:auth.context.identity.actor_id,capabilities:m.capabilities,role};
 }
 private async run<T>(action:()=>Promise<T>){try{return{data:await action()};}catch(e){const error=e as {statusCode?:number;code?:string};fail([400,403,404,409].includes(error.statusCode??0)?error.statusCode!:503,error.code??"GOVERNANCE_UNAVAILABLE");}}
 @Get("consent-policies") @Header("Cache-Control","private, no-store") async policies(@Req()r:ApiHttpRequest){const c=await this.context(r,"parent");return this.run(async()=>{await this.ops.policies(c);return governancePolicies();});}
 @Get("consents") @Header("Cache-Control","private, no-store") async consents(@Req()r:ApiHttpRequest){const c=await this.context(r,"parent");return this.run(()=>this.ops.consents(c));}
 @Post("consents") async grant(@Req()r:ApiHttpRequest,@Body()b:unknown){const c=await this.context(r,"parent",true);return this.run(()=>this.ops.grant(c,b));}
 @Post("consents/:id/revoke") @HttpCode(200) async revoke(@Req()r:ApiHttpRequest,@Param("id")id:string,@Body()b:unknown){const c=await this.context(r,"parent",true);return this.run(()=>this.ops.revoke(c,id,b));}
 @Get("privacy-requests") @Header("Cache-Control","private, no-store") async privacy(@Req()r:ApiHttpRequest){const c=await this.context(r,"parent");return this.run(()=>this.ops.privacy(c));}
 @Post("privacy-requests") async createPrivacy(@Req()r:ApiHttpRequest,@Body()b:unknown){const c=await this.context(r,"parent",true);return this.run(()=>this.ops.createPrivacy(c,b));}
 @Post("privacy-requests/:id/withdraw") @HttpCode(200) async withdraw(@Req()r:ApiHttpRequest,@Param("id")id:string,@Body()b:unknown){const c=await this.context(r,"parent",true);return this.run(()=>this.ops.withdrawPrivacy(c,id,b));}
 @Get("admin/governance/consents") @Header("Cache-Control","private, no-store") async adminConsents(@Req()r:ApiHttpRequest){const c=await this.context(r,"admin");return this.run(()=>this.ops.consents(c));}
 @Post("admin/governance/consents/:id/review") @HttpCode(200) async reviewConsent(@Req()r:ApiHttpRequest,@Param("id")id:string,@Body()b:unknown){const c=await this.context(r,"admin");return this.run(()=>this.ops.reviewConsent(c,id,b));}
 @Get("admin/governance/privacy-requests") @Header("Cache-Control","private, no-store") async adminPrivacy(@Req()r:ApiHttpRequest){const c=await this.context(r,"admin");return this.run(()=>this.ops.privacy(c));}
 @Post("admin/governance/privacy-requests/:id/review") @HttpCode(200) async reviewPrivacy(@Req()r:ApiHttpRequest,@Param("id")id:string,@Body()b:unknown){const c=await this.context(r,"admin");return this.run(()=>this.ops.reviewPrivacy(c,id,b));}
}
@Module({})export class CampusGovernanceModule{static register(o:ApiAppOptions):DynamicModule{return{module:CampusGovernanceModule,controllers:[CampusGovernanceController],providers:[{provide:OPS,useValue:o.campusGovernanceOperations},{provide:TRUSTED_AUTH_PROVIDER,useValue:o.getTrustedAuthResult??(()=>undefined)}]};}}
