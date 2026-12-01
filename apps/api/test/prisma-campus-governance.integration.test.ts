import assert from "node:assert/strict";
import test from "node:test";
import {PrismaPg} from "@prisma/adapter-pg";
import {PrismaClient} from "../src/generated/prisma/client.js";
import {PrismaCampusGovernanceService} from "../src/modules/campus-operations/prisma-campus-governance.service.js";
import {campusOperationsFixture} from "./helpers/campus-operations-fixture.js";
test("real guardian consents, scoped human review and encrypted privacy responses survive reopening without deleting business records",{skip:!process.env.DATABASE_URL,timeout:60000},async()=>{
 const url=new URL(process.env.DATABASE_URL!);assert.equal(url.hostname,"127.0.0.1");assert.equal(url.port,"56536");const db=new PrismaClient({adapter:new PrismaPg({connectionString:url.href})});
 try{const f=await campusOperationsFixture(db),service=new PrismaCampusGovernanceService(db,f.privateData,()=>f.now),p=f.parentContext,a=f.adminContext;
  assert.equal((await service.consents(p)).length,1);
  const care=await service.grant(p,{bindingId:f.binding,purposeKey:"CARE_RECORD",noticeVersion:"CARE_RECORD_NOTICE_V1",confirmed:true});
  await assert.rejects(service.grant(p,{bindingId:f.binding,purposeKey:"CARE_RECORD",noticeVersion:"CARE_RECORD_NOTICE_V1",confirmed:true}),{statusCode:409});
  const health=await service.grant(p,{bindingId:f.binding,purposeKey:"HEALTH_SUPPORT",noticeVersion:"HEALTH_SUPPORT_NOTICE_V1",confirmed:true});assert.equal((await service.consents(a)).length,3);
  const review=await service.reviewConsent(a,care.id,{version:1,reviewVersion:0,action:"REQUIRED_HOLD",confirmed:true});assert.equal(review.retentionStatus,"REQUIRED_HOLD");assert.equal((await service.consents(p)).find(r=>r.id===care.id)?.reviewVersion,1);
  await assert.rejects(service.reviewConsent(a,care.id,{version:1,reviewVersion:0,action:"REVIEWED",confirmed:true}),{statusCode:409});
  await service.revoke(p,care.id,{version:1});assert.equal((await service.consents(p)).find(r=>r.id===care.id)?.retentionStatus,"WITHIN_PERIOD");
  const reviewedAgain=await service.reviewConsent(a,care.id,{version:2,reviewVersion:1,action:"REVIEWED",confirmed:true});assert.equal(reviewedAgain.reviewVersion,2);
  const learningSession=await db.parentLearningSession.create({data:{tenantId:f.tenant,campusId:f.campus,guardianRelationshipId:f.relationship,studentId:f.student,guardianUserId:f.parent,consentId:f.consent,consentVersion:"LEARNING_DEMO_V2",policyVersion:"AI_LEARNING_POLICY_SYNTHETIC_V1",durationMinutes:15,startedAt:f.now,endsAt:new Date(f.now.getTime()+900000)}});
  await service.revoke(p,f.consent,{version:1});assert.equal((await db.parentLearningSession.findUniqueOrThrow({where:{tenantId_campusId_id:{tenantId:f.tenant,campusId:f.campus,id:learningSession.id}}})).status,"CLOSED");
  const learning=await service.grant(p,{bindingId:f.binding,purposeKey:"LEARNING_SUPPORT",noticeVersion:"LEARNING_SUPPORT_NOTICE_V1",confirmed:true});assert.notEqual(learning.id,f.consent);assert.equal(await db.guardianConsent.count({where:{tenantId:f.tenant,status:"ACTIVE"}}),1);
  const request=await service.createPrivacy(p,{bindingId:f.binding,type:"DELETE"});assert.equal(request.status,"SUBMITTED");await assert.rejects(service.createPrivacy(p,{bindingId:f.binding,type:"DELETE"}),{statusCode:409});
  const accepted=await service.reviewPrivacy(a,request.id,{version:1,action:"START",response:null,confirmed:true});assert.equal(accepted.status,"IN_REVIEW");
  await assert.rejects(service.reviewPrivacy(a,request.id,{version:1,action:"RESPOND",response:"虚构回复",confirmed:true}),{statusCode:409});
  const feedback="已收到申请，将由负责人核实保留事项后另行处理；本回执未删除业务资料。";
  const responded=await service.reviewPrivacy(a,request.id,{version:2,action:"RESPOND",response:feedback,confirmed:true});assert.equal(responded.status,"RESPONDED");assert.equal((await service.privacy(p))[0]?.response,feedback);
  const raw=await db.$queryRaw<{response_ciphertext:string}[]>`SELECT response_ciphertext FROM campus_privacy_requests WHERE tenant_id=${f.tenant}::uuid AND campus_id=${f.campus}::uuid AND id=${request.id}::uuid`;assert(!raw[0]!.response_ciphertext.includes(feedback));assert(raw[0]!.response_ciphertext.startsWith("v1."));
  assert.equal(await db.student.count({where:{tenantId:f.tenant,id:f.student}}),1);assert.equal(await db.guardianRelationship.count({where:{tenantId:f.tenant,id:f.relationship,status:"ACTIVE"}}),1);assert.equal(await db.parentLearningSession.count({where:{tenantId:f.tenant}}),1);
  const second=await service.createPrivacy(p,{bindingId:f.binding,type:"ACCESS"});await service.withdrawPrivacy(p,second.id,{version:1});await assert.rejects(service.reviewPrivacy(a,second.id,{version:1,action:"START",response:null,confirmed:true}),{statusCode:409});
  assert.equal((await service.privacy({...p,actorId:f.otherParent})).length,0);await assert.rejects(service.withdrawPrivacy({...p,actorId:f.otherParent},request.id,{version:3}),{statusCode:404});
  assert.equal((await service.privacy({...a,campusId:f.west})).length,0);await assert.rejects(service.reviewPrivacy({...a,campusId:f.west},request.id,{version:3,action:"RESPOND",response:feedback,confirmed:true}),{statusCode:404});
  for(const actorId of [f.parent,f.teacher])await assert.rejects(service.consents({...a,actorId}),{statusCode:403});await assert.rejects(service.grant({...p,actorId:f.teacher},{bindingId:f.binding,purposeKey:"CARE_RECORD",noticeVersion:"CARE_RECORD_NOTICE_V1",confirmed:true}),{statusCode:403});
  await assert.rejects(service.consents({...a,campusId:f.outside}),{statusCode:403});
  const events=await db.$queryRaw<{n:bigint}[]>`SELECT count(*) n FROM campus_admin_operation_events WHERE tenant_id=${f.tenant}::uuid`;assert(Number(events[0]!.n)>=12);
  await assert.rejects(db.$executeRaw`UPDATE campus_admin_operation_events SET action='FORGED' WHERE tenant_id=${f.tenant}::uuid`);
  const reopened=new PrismaClient({adapter:new PrismaPg({connectionString:url.href})});try{assert.equal((await new PrismaCampusGovernanceService(reopened,f.privateData,()=>f.now).privacy(p)).find(r=>r.id===request.id)?.response,feedback);}finally{await reopened.$disconnect();}
  assert.equal(health.purposeKey,"HEALTH_SUPPORT");
 }finally{await db.$disconnect();}
});
