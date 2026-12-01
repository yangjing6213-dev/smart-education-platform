import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import test from "node:test";
import {PrismaPg} from "@prisma/adapter-pg";
import {PrismaClient} from "../src/generated/prisma/client.js";
import {PrismaCampusOperationsService} from "../src/modules/campus-operations/prisma-campus-operations.service.js";
test("learning summary persists exact bounded counts, Shanghai date boundaries, empty rates, role and campus isolation",{skip:!process.env.DATABASE_URL,timeout:60000},async()=>{
  const url=new URL(process.env.DATABASE_URL!);assert.equal(url.hostname,"127.0.0.1");assert.equal(url.port,"56536");
  const db=new PrismaClient({adapter:new PrismaPg({connectionString:url.href})}),tenant=randomUUID(),campus=randomUUID(),west=randomUUID(),outside=randomUUID(),admin=randomUUID(),teacher=randomUUID(),parent=randomUUID(),member=randomUUID(),student=randomUUID(),binding=randomUUID(),relationship=randomUUID(),consent=randomUUID(),now=new Date("2026-12-01T10:00:00Z");
  try{
    await db.tenant.create({data:{id:tenant,name:"虚构学习汇总机构",slug:"learning-ops-"+tenant,status:"ACTIVE"}});
    await db.campus.createMany({data:[campus,west,outside].map(id=>({tenantId:tenant,id,name:"虚构汇总校区",status:"ACTIVE"}))});
    for(const [actor,role] of [[admin,"INSTITUTION_ADMIN"],[teacher,"STAFF"],[parent,"GUARDIAN"]]){
      const id=actor===admin?member:randomUUID();await db.user.create({data:{id:actor!,status:"ACTIVE"}});await db.membership.create({data:{id,tenantId:tenant,userId:actor!,role:role!,status:"ACTIVE"}});await db.membershipCampus.create({data:{tenantId:tenant,campusId:campus,membershipId:id}});
    }
    await db.membershipCampus.create({data:{tenantId:tenant,campusId:west,membershipId:member}});
    await db.student.create({data:{tenantId:tenant,campusId:campus,id:student,classRef:"虚构一班",displayRef:"虚构学习学生",status:"ACTIVE"}});
    await db.bindingApplication.create({data:{tenantId:tenant,campusId:campus,id:binding,applicantUserId:parent,onboardingScopeRef:randomUUID(),studentCandidateRef:student,status:"APPROVED",reviewedByMembershipId:member,reviewedAt:now}});
    await db.guardianRelationship.create({data:{tenantId:tenant,campusId:campus,id:relationship,bindingApplicationId:binding,guardianUserId:parent,studentId:student,status:"ACTIVE",version:1,approvedByMembershipId:member,approvedAt:now}});
    await db.guardianConsent.create({data:{tenantId:tenant,campusId:campus,id:consent,guardianRelationshipId:relationship,studentId:student,guardianUserId:parent,scope:"LEARNING_SUPPORT",consentVersion:"LEARNING_DEMO_V2",noticeVersion:"LEARNING_SUPPORT_NOTICE_V1",policyVersion:"AI_LEARNING_POLICY_SYNTHETIC_V1",status:"ACTIVE",version:1,confirmedAt:now}});
    const base={tenantId:tenant,campusId:campus,guardianRelationshipId:relationship,studentId:student,guardianUserId:parent,consentId:consent,consentVersion:"LEARNING_DEMO_V2" as const,policyVersion:"AI_LEARNING_POLICY_SYNTHETIC_V1" as const,durationMinutes:15};
    await db.parentLearningSession.createMany({data:[
      {...base,id:randomUUID(),startedAt:new Date("2026-11-30T16:00:00Z"),endsAt:new Date("2026-12-01T11:00:00Z"),status:"ACTIVE",highestHintLevel:1,mainAttempts:2,mainWrongAttempts:2,answeredAfterHint:true,needsTeacherFollowUp:true},
      {...base,id:randomUUID(),startedAt:new Date("2026-12-01T09:00:00Z"),endsAt:new Date("2026-12-01T09:20:00Z"),endedAt:new Date("2026-12-01T09:10:00Z"),status:"COMPLETED",mainAttempts:1,mainCorrect:true,practiceOneAnswered:true,practiceOneCorrect:true,practiceTwoAnswered:true,practiceTwoCorrect:false},
      {...base,id:randomUUID(),startedAt:new Date("2026-12-01T09:00:00Z"),endsAt:new Date("2026-12-01T09:20:00Z"),status:"ACTIVE"},
      {...base,id:randomUUID(),startedAt:new Date("2026-11-30T15:59:59Z"),endsAt:new Date("2026-11-30T16:20:00Z"),endedAt:new Date("2026-11-30T16:10:00Z"),status:"CLOSED"},
      {...base,id:randomUUID(),startedAt:new Date("2026-12-01T16:00:00Z"),endsAt:new Date("2026-12-01T16:20:00Z"),status:"ACTIVE"}
    ]});
    const service=new PrismaCampusOperationsService(db,()=>now),c={tenantId:tenant,campusId:campus,actorId:admin,capabilities:["memberships:manage"]},filter={from:"2026-12-01",to:"2026-12-01"};
    const report=await service.learning(c,filter);assert.deepEqual(report.counts,{sessions:3,active:1,completed:1,closed:0,expired:1,hintedSessions:1,hintDisplays:2,mainAttempts:3,wrongAttempts:2,mainCorrectSessions:1,firstAttemptCorrectSessions:1,answeredAfterHintSessions:1,practiceAnswers:2,practiceCorrect:1,needsTeacherFollowUpSessions:1});assert.equal(report.rates.answerError.percent,66.7);assert.equal(report.rates.practiceAccuracy.percent,50);
    const empty=await service.learning({...c,campusId:west},filter);assert.equal(empty.counts.sessions,0);assert.equal(empty.rates.practiceAccuracy.percent,null);
    assert.equal((await service.learning(c,{from:"2026-11-30",to:"2026-11-30"})).counts.closed,1);
    for(const actorId of [teacher,parent])await assert.rejects(service.learning({...c,actorId},filter),{statusCode:403});
    await assert.rejects(service.learning({...c,campusId:outside},filter),{statusCode:403});await assert.rejects(service.learning(c,{...filter,campusId:west}),{statusCode:400});
    assert.equal(await db.parentLearningSession.count({where:{tenantId:tenant,status:"ACTIVE"}}),3,"read-only reporting must not mutate expired or future sessions");
    await db.$disconnect();const reopened=new PrismaClient({adapter:new PrismaPg({connectionString:url.href})});try{assert.deepEqual((await new PrismaCampusOperationsService(reopened,()=>now).learning(c,filter)).counts,report.counts);}finally{await reopened.$disconnect();}
  }finally{await db.$disconnect();}
});
