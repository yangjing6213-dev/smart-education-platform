import {randomUUID,randomBytes} from "node:crypto";
import type {PrismaClient} from "../../src/generated/prisma/client.js";
import {PrivateDirectory} from "../../src/modules/directory/private-directory.js";
export async function campusOperationsFixture(db:PrismaClient){
 const tenant=randomUUID(),campus=randomUUID(),west=randomUUID(),outside=randomUUID(),admin=randomUUID(),teacher=randomUUID(),parent=randomUUID(),otherParent=randomUUID(),adminMember=randomUUID(),teacherMember=randomUUID(),parentMember=randomUUID(),student=randomUUID(),binding=randomUUID(),relationship=randomUUID(),consent=randomUUID(),now=new Date("2026-12-01T10:00:00Z"),privateData=new PrivateDirectory(randomBytes(32));
 await db.tenant.create({data:{id:tenant,name:"虚构管理联动机构",slug:"campus-ops-"+tenant,status:"ACTIVE"}});
 await db.campus.createMany({data:[campus,west,outside].map((id,i)=>({tenantId:tenant,id,name:["虚构四小","虚构滨海","虚构无权校区"][i]!,status:"ACTIVE"}))});
 for(const [actor,role,id] of [[admin,"INSTITUTION_ADMIN",adminMember],[teacher,"STAFF",teacherMember],[parent,"GUARDIAN",parentMember],[otherParent,"GUARDIAN",randomUUID()]]){
  await db.user.create({data:{id:actor!,status:"ACTIVE"}});await db.membership.create({data:{id:id!,tenantId:tenant,userId:actor!,role:role!,status:"ACTIVE"}});await db.membershipCampus.create({data:{tenantId:tenant,campusId:campus,membershipId:id!}});
 }
 await db.membershipCampus.create({data:{tenantId:tenant,campusId:west,membershipId:adminMember}});
 await db.membershipClass.create({data:{tenantId:tenant,campusId:campus,membershipId:teacherMember,classRef:"虚构一班"}});
 await db.student.create({data:{tenantId:tenant,campusId:campus,id:student,classRef:"虚构一班",displayRef:"虚构联动学生",status:"ACTIVE"}});
 await db.bindingApplication.create({data:{tenantId:tenant,campusId:campus,id:binding,applicantUserId:parent,onboardingScopeRef:randomUUID(),studentCandidateRef:student,status:"APPROVED",reviewedByMembershipId:adminMember,reviewedAt:now}});
 await db.guardianRelationship.create({data:{tenantId:tenant,campusId:campus,id:relationship,bindingApplicationId:binding,guardianUserId:parent,studentId:student,status:"ACTIVE",version:1,approvedByMembershipId:adminMember,approvedAt:now}});
 await db.guardianConsent.create({data:{tenantId:tenant,campusId:campus,id:consent,guardianRelationshipId:relationship,studentId:student,guardianUserId:parent,scope:"LEARNING_SUPPORT",consentVersion:"LEARNING_DEMO_V2",noticeVersion:"LEARNING_SUPPORT_NOTICE_V1",policyVersion:"AI_LEARNING_POLICY_SYNTHETIC_V1",status:"ACTIVE",version:1,confirmedAt:now}});
 return {tenant,campus,west,outside,admin,adminMember,teacher,teacherMember,parent,parentMember,otherParent,student,binding,relationship,consent,now,privateData,adminContext:{tenantId:tenant,campusId:campus,actorId:admin,capabilities:["memberships:manage"],role:"admin" as const},parentContext:{tenantId:tenant,campusId:campus,actorId:parent,capabilities:["binding:read","binding:apply"],role:"parent" as const}};
}
