import {randomUUID} from "node:crypto";
import {GOVERNANCE_PURPOSES,governanceExact,governanceText,governanceUuid,governanceVersion,parseConsentGrant,parseGovernanceConsent,parsePrivacyCreate,parsePrivacyRecord,type GovernanceConsent,type GovernancePurpose,type PrivacyRecord} from "@student-care/contracts";
import type {Prisma,PrismaClient} from "../../generated/prisma/client.js";
import {resolveCampusClassAccess} from "../access/campus-class-access.js";
import {PrivateDirectory} from "../directory/private-directory.js";
import {campusOperationFailure as fail,type CampusOperationsContext} from "./prisma-campus-operations.service.js";
type Tx=Prisma.TransactionClient;
type ConsentRow={id:string;binding_id:string;version:number;purpose:GovernancePurpose;notice_version:string;consent_version:string|null;policy_version:string|null;status:"ACTIVE"|"REVOKED";confirmed_at:Date;withdrawn_at:Date|null;review_version:number|null;review_action:string|null;reviewed_at:Date|null};
type PrivacyRow={id:string;binding_id:string;version:number;type:PrivacyRecord["type"];status:PrivacyRecord["status"];created_at:Date;updated_at:Date;response_ciphertext:string|null};
export type GovernanceContext=CampusOperationsContext&{role:"admin"|"parent"};
export type CampusGovernanceOperations=Pick<PrismaCampusGovernanceService,"policies"|"consents"|"grant"|"revoke"|"reviewConsent"|"privacy"|"createPrivacy"|"withdrawPrivacy"|"reviewPrivacy">;
export class PrismaCampusGovernanceService{
 constructor(private readonly db:PrismaClient,private readonly privateData:PrivateDirectory,private readonly now:()=>Date=()=>new Date()){}
 private async transaction<T>(run:(tx:Tx)=>Promise<T>):Promise<T>{try{return await this.db.$transaction(run,{isolationLevel:"Serializable",timeout:20000});}catch(e){if(typeof e==="object"&&e!==null&&"statusCode" in e)throw e;const code=typeof e==="object"&&e!==null&&"code" in e?String(e.code):"";if(["P2002","P2034"].includes(code)||(code==="P2010"&&/23505|40001|40P01/u.test(JSON.stringify(e))))fail(409,"GOVERNANCE_CONFLICT");fail(503,"GOVERNANCE_UNAVAILABLE");}}
 private async access(tx:Tx,c:GovernanceContext,write=false){
  if(c.role==="admin"){if(!c.capabilities.includes("memberships:manage"))fail(403,"FORBIDDEN_SCOPE");const a=await resolveCampusClassAccess(tx,c);if(!a?.allClasses)fail(403,"FORBIDDEN_SCOPE");return a.membershipId;}
  if(!c.capabilities.includes(write?"binding:apply":"binding:read"))fail(403,"FORBIDDEN_SCOPE");
  const ms=await tx.membershipCampus.findMany({where:{tenantId:c.tenantId,campusId:c.campusId,campus:{status:"ACTIVE"},membership:{userId:c.actorId,role:"GUARDIAN",status:"ACTIVE",tenant:{status:"ACTIVE"},user:{status:"ACTIVE"}}},select:{membershipId:true},take:2});if(ms.length!==1)fail(403,"FORBIDDEN_SCOPE");return ms[0]!.membershipId;
 }
 async policies(c:GovernanceContext){return this.transaction(async tx=>{await this.access(tx,c);return true;});}
 private async relationship(tx:Tx,c:GovernanceContext,bindingId:string){
  const row=await tx.guardianRelationship.findFirst({where:{tenantId:c.tenantId,campusId:c.campusId,bindingApplicationId:bindingId,guardianUserId:c.actorId,status:"ACTIVE",student:{status:"ACTIVE"}},select:{id:true,studentId:true}});if(!row)fail(404,"RELATIONSHIP_NOT_AVAILABLE");return row;
 }
 private async consentRows(tx:Tx,c:GovernanceContext,id?:string){
  const rows=await tx.$queryRawUnsafe<ConsentRow[]>(`WITH source AS (
    SELECT x.id,g.binding_application_id AS binding_id,x.version,'LEARNING_SUPPORT'::text AS purpose,x.notice_version::text,x.consent_version::text,x.policy_version::text,x.status::text,x.confirmed_at,x.withdrawn_at,x.guardian_user_id
      FROM guardian_consents x JOIN guardian_relationships g ON g.tenant_id=x.tenant_id AND g.campus_id=x.campus_id AND g.id=x.guardian_relationship_id WHERE x.tenant_id=$1::uuid AND x.campus_id=$2::uuid
    UNION ALL SELECT x.id,g.binding_application_id,x.version,x.purpose,x.notice_version,NULL::text AS consent_version,NULL::text AS policy_version,x.status,x.confirmed_at,x.withdrawn_at,x.guardian_user_id
      FROM guardian_purpose_consents x JOIN guardian_relationships g ON g.tenant_id=x.tenant_id AND g.campus_id=x.campus_id AND g.id=x.relationship_id WHERE x.tenant_id=$1::uuid AND x.campus_id=$2::uuid)
    SELECT s.*,r.version AS review_version,CASE WHEN r.consent_version=s.version THEN r.action END AS review_action,CASE WHEN r.consent_version=s.version THEN r.occurred_at END AS reviewed_at FROM source s
    LEFT JOIN LATERAL(SELECT version,consent_version,action,occurred_at FROM campus_consent_reviews WHERE tenant_id=$1::uuid AND campus_id=$2::uuid AND consent_id=s.id ORDER BY version DESC LIMIT 1) r ON true
    WHERE ($3::uuid IS NULL OR s.guardian_user_id=$3::uuid) AND ($4::uuid IS NULL OR s.id=$4::uuid) ORDER BY s.confirmed_at,s.id LIMIT 501`,c.tenantId,c.campusId,c.role==="parent"?c.actorId:null,id??null);
  if(rows.length>500)fail(503,"GOVERNANCE_LIST_LIMIT");return rows;
 }
 private consentView(row:ConsentRow):GovernanceConsent{
  const p=GOVERNANCE_PURPOSES[row.purpose],until=new Date((row.reviewed_at??row.confirmed_at).getTime()+p.retentionDays*86400000);
  const parsed=parseGovernanceConsent({id:row.id,bindingId:row.binding_id,version:row.version,purposeKey:row.purpose,purposeTitle:p.title,noticeVersion:row.notice_version,consentVersion:row.consent_version,policyVersion:row.policy_version,necessity:p.necessity,dataClasses:[...p.dataClasses],authorizedAt:row.confirmed_at.toISOString(),revokedAt:row.withdrawn_at?.toISOString()??null,status:row.status,retentionDays:p.retentionDays,retainUntil:until.toISOString(),retentionStatus:row.review_action==="REQUIRED_HOLD"?"REQUIRED_HOLD":until<=this.now()?"REVIEW_DUE":"WITHIN_PERIOD",retentionOutcomeNotice:row.review_action==="REQUIRED_HOLD"?"已记录人工保留复核；不延长家长授权，不自动删除资料。":row.review_action==="REVIEWED"?"负责人已核对留存事项；不代表资料已删除。":null,reviewVersion:row.review_version??0,dataChanged:false});if(!parsed)fail(503,"GOVERNANCE_DATA_INCONSISTENT");return parsed;
 }
 consents(c:GovernanceContext){return this.transaction(async tx=>{await this.access(tx,c);return(await this.consentRows(tx,c)).map(r=>this.consentView(r));});}
 private event(tx:Tx,c:GovernanceContext,member:string,subject:string,version:number,domain:"CONSENT"|"PRIVACY",action:string){return tx.$executeRaw`INSERT INTO campus_admin_operation_events(tenant_id,campus_id,id,subject_id,version,domain,action,actor_membership_id) VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${randomUUID()}::uuid,${subject}::uuid,${version},${domain},${action},${member}::uuid)`;}
 grant(c:GovernanceContext,value:unknown){return this.transaction(async tx=>{
  const member=await this.access(tx,c,true),input=parseConsentGrant(value);if(c.role!=="parent")fail(403,"FORBIDDEN_ROLE");if(!input)fail(400,"INVALID_CONSENT_INPUT");const relation=await this.relationship(tx,c,input.bindingId);
  if((await this.consentRows(tx,c)).some(row=>row.binding_id===input.bindingId&&row.purpose===input.purposeKey&&row.status==="ACTIVE"))fail(409,"CONSENT_ALREADY_ACTIVE");
  const id=randomUUID(),at=this.now();
  if(input.purposeKey==="LEARNING_SUPPORT")await tx.guardianConsent.create({data:{tenantId:c.tenantId,campusId:c.campusId,id,guardianRelationshipId:relation.id,studentId:relation.studentId,guardianUserId:c.actorId,scope:"LEARNING_SUPPORT",consentVersion:"LEARNING_DEMO_V2",noticeVersion:"LEARNING_SUPPORT_NOTICE_V1",policyVersion:"AI_LEARNING_POLICY_SYNTHETIC_V1",status:"ACTIVE",version:1,confirmedAt:at}});
  else await tx.$executeRaw`INSERT INTO guardian_purpose_consents(tenant_id,campus_id,id,relationship_id,student_id,guardian_user_id,purpose,notice_version,confirmed_at) VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${id}::uuid,${relation.id}::uuid,${relation.studentId}::uuid,${c.actorId}::uuid,${input.purposeKey},${input.noticeVersion},${at})`;
  await this.event(tx,c,member,id,1,"CONSENT","CONSENT_GRANTED");return this.consentView((await this.consentRows(tx,c,id))[0]!);
 });}
 revoke(c:GovernanceContext,id:string,value:unknown){return this.transaction(async tx=>{
  const member=await this.access(tx,c,true);if(c.role!=="parent")fail(403,"FORBIDDEN_ROLE");if(!governanceUuid(id)||!governanceExact(value,["version"])||!governanceVersion(value.version))fail(400,"INVALID_CONSENT_INPUT");const row=(await this.consentRows(tx,c,id))[0];if(!row)fail(404,"CONSENT_NOT_FOUND");if(row.status!=="ACTIVE"||row.version!==value.version)fail(409,"CONSENT_VERSION_CONFLICT");
  if(row.purpose==="LEARNING_SUPPORT"){
   const changed=await tx.guardianConsent.updateMany({where:{tenantId:c.tenantId,campusId:c.campusId,id,guardianUserId:c.actorId,version:value.version,status:"ACTIVE"},data:{status:"REVOKED",withdrawnAt:this.now(),version:{increment:1}}});if(changed.count!==1)fail(409,"CONSENT_VERSION_CONFLICT");
   await tx.parentLearningSession.updateMany({where:{tenantId:c.tenantId,campusId:c.campusId,consentId:id,guardianUserId:c.actorId,status:"ACTIVE"},data:{status:"CLOSED",endedAt:this.now(),version:{increment:1}}});
  }else{const changed=await tx.$executeRaw`UPDATE guardian_purpose_consents SET status='REVOKED',withdrawn_at=${this.now()},version=version+1 WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${id}::uuid AND guardian_user_id=${c.actorId}::uuid AND version=${value.version} AND status='ACTIVE'`;if(changed!==1)fail(409,"CONSENT_VERSION_CONFLICT");}
  await this.event(tx,c,member,id,value.version+1,"CONSENT","CONSENT_REVOKED");return this.consentView((await this.consentRows(tx,c,id))[0]!);
 });}
 reviewConsent(c:GovernanceContext,id:string,value:unknown){return this.transaction(async tx=>{
  const member=await this.access(tx,c);if(c.role!=="admin")fail(403,"FORBIDDEN_ROLE");if(!governanceUuid(id)||!governanceExact(value,["version","reviewVersion","action","confirmed"])||!governanceVersion(value.version)||!Number.isSafeInteger(value.reviewVersion)||(value.reviewVersion as number)<0||!["REVIEWED","REQUIRED_HOLD"].includes(String(value.action))||value.confirmed!==true)fail(400,"INVALID_REVIEW_INPUT");
  const row=(await this.consentRows(tx,c,id))[0];if(!row)fail(404,"CONSENT_NOT_FOUND");if(row.version!==value.version||(row.review_version??0)!==value.reviewVersion||row.review_action===value.action)fail(409,"CONSENT_REVIEW_CONFLICT");const version=(value.reviewVersion as number)+1;
  await tx.$executeRaw`INSERT INTO campus_consent_reviews(tenant_id,campus_id,id,consent_id,consent_version,purpose,version,action,actor_membership_id,occurred_at) VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${randomUUID()}::uuid,${id}::uuid,${row.version},${row.purpose},${version},${String(value.action)},${member}::uuid,${this.now()})`;
  await this.event(tx,c,member,id,version,"CONSENT",value.action==="REVIEWED"?"CONSENT_REVIEWED":"CONSENT_HOLD_RECORDED");return this.consentView((await this.consentRows(tx,c,id))[0]!);
 });}
 private async privacyRows(tx:Tx,c:GovernanceContext,id?:string){const rows=await tx.$queryRawUnsafe<PrivacyRow[]>(`SELECT x.id,g.binding_application_id AS binding_id,x.version,x.type,x.status,x.created_at,x.updated_at,x.response_ciphertext FROM campus_privacy_requests x JOIN guardian_relationships g ON g.tenant_id=x.tenant_id AND g.campus_id=x.campus_id AND g.id=x.relationship_id WHERE x.tenant_id=$1::uuid AND x.campus_id=$2::uuid AND ($3::uuid IS NULL OR x.guardian_user_id=$3::uuid) AND ($4::uuid IS NULL OR x.id=$4::uuid) ORDER BY x.created_at,x.id LIMIT 501`,c.tenantId,c.campusId,c.role==="parent"?c.actorId:null,id??null);if(rows.length>500)fail(503,"GOVERNANCE_LIST_LIMIT");return rows;}
 private privacyView(c:GovernanceContext,r:PrivacyRow):PrivacyRecord{const response=r.response_ciphertext?this.privateData.open(r.response_ciphertext,`governance/${c.tenantId}/${c.campusId}/${r.id}`).response:null;const row=parsePrivacyRecord({id:r.id,bindingId:r.binding_id,version:r.version,type:r.type,status:r.status,createdAt:r.created_at.toISOString(),updatedAt:r.updated_at.toISOString(),response,dataChanged:false});if(!row)fail(503,"GOVERNANCE_DATA_INCONSISTENT");return row;}
 privacy(c:GovernanceContext){return this.transaction(async tx=>{await this.access(tx,c);return(await this.privacyRows(tx,c)).map(r=>this.privacyView(c,r));});}
 createPrivacy(c:GovernanceContext,value:unknown){return this.transaction(async tx=>{
  const member=await this.access(tx,c,true),input=parsePrivacyCreate(value);if(c.role!=="parent")fail(403,"FORBIDDEN_ROLE");if(!input)fail(400,"INVALID_PRIVACY_INPUT");const relation=await this.relationship(tx,c,input.bindingId),id=randomUUID(),now=this.now();
  await tx.$executeRaw`INSERT INTO campus_privacy_requests(tenant_id,campus_id,id,relationship_id,student_id,guardian_user_id,type,created_at,updated_at) VALUES(${c.tenantId}::uuid,${c.campusId}::uuid,${id}::uuid,${relation.id}::uuid,${relation.studentId}::uuid,${c.actorId}::uuid,${input.type},${now},${now})`;
  await this.event(tx,c,member,id,1,"PRIVACY","PRIVACY_SUBMITTED");return this.privacyView(c,(await this.privacyRows(tx,c,id))[0]!);
 });}
 withdrawPrivacy(c:GovernanceContext,id:string,value:unknown){return this.transaction(async tx=>{
  const member=await this.access(tx,c,true);if(c.role!=="parent")fail(403,"FORBIDDEN_ROLE");if(!governanceUuid(id)||!governanceExact(value,["version"])||!governanceVersion(value.version))fail(400,"INVALID_PRIVACY_INPUT");const row=(await this.privacyRows(tx,c,id))[0];if(!row)fail(404,"PRIVACY_NOT_FOUND");if(row.version!==value.version||!["SUBMITTED","IN_REVIEW"].includes(row.status))fail(409,"PRIVACY_VERSION_CONFLICT");
  const changed=await tx.$executeRaw`UPDATE campus_privacy_requests SET status='WITHDRAWN',version=version+1,updated_at=${this.now()} WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${id}::uuid AND version=${value.version}`;if(changed!==1)fail(409,"PRIVACY_VERSION_CONFLICT");await this.event(tx,c,member,id,value.version+1,"PRIVACY","PRIVACY_WITHDRAWN");return this.privacyView(c,(await this.privacyRows(tx,c,id))[0]!);
 });}
 reviewPrivacy(c:GovernanceContext,id:string,value:unknown){return this.transaction(async tx=>{
  const member=await this.access(tx,c);if(c.role!=="admin")fail(403,"FORBIDDEN_ROLE");if(!governanceUuid(id)||!governanceExact(value,["version","action","response","confirmed"])||!governanceVersion(value.version)||!["START","RESPOND"].includes(String(value.action))||value.confirmed!==true||(value.action==="START"?value.response!==null:!governanceText(value.response,500)))fail(400,"INVALID_PRIVACY_REVIEW");
  const row=(await this.privacyRows(tx,c,id))[0];if(!row)fail(404,"PRIVACY_NOT_FOUND");if(row.version!==value.version||(value.action==="START"?row.status!=="SUBMITTED":row.status!=="IN_REVIEW"))fail(409,"PRIVACY_STATE_CONFLICT");
  const sealed=value.response===null?null:this.privateData.seal({response:value.response},`governance/${c.tenantId}/${c.campusId}/${id}`);
  const changed=await tx.$executeRaw`UPDATE campus_privacy_requests SET status=${value.action==="START"?"IN_REVIEW":"RESPONDED"},response_ciphertext=${sealed},version=version+1,updated_at=${this.now()} WHERE tenant_id=${c.tenantId}::uuid AND campus_id=${c.campusId}::uuid AND id=${id}::uuid AND version=${value.version}`;if(changed!==1)fail(409,"PRIVACY_VERSION_CONFLICT");await this.event(tx,c,member,id,value.version+1,"PRIVACY",value.action==="START"?"PRIVACY_ACCEPTED":"PRIVACY_RESPONDED");return this.privacyView(c,(await this.privacyRows(tx,c,id))[0]!);
 });}
}
