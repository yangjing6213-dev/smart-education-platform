import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import type { TrustedAuthResult } from "@student-care/auth";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { createApiApp } from "../src/nest/api-app.js";
import { managedAccountCapabilities } from "../src/nest/invite-account.store.js";
import { PrismaCampusDirectory } from "../src/modules/directory/prisma-campus-directory.js";
import { PrivateDirectory } from "../src/modules/directory/private-directory.js";
import { PrismaCareRecordService } from "../src/modules/care-records/prisma-care-record.service.js";
import { PrismaStaffDailyService } from "../src/modules/staff-daily/prisma-staff-daily.service.js";
import { PrismaMonthlyFeedbackService } from "../src/modules/monthly-feedback/prisma-monthly-feedback.service.js";
import { PrismaChildMonthlyService } from "../src/modules/monthly-feedback/prisma-child-monthly.service.js";
import { PrismaHealthIncidentReviewService } from "../src/modules/health-incidents/prisma-health-incident-review.service.js";
import { PrismaNoticeService } from "../src/modules/notices/prisma-notice.service.js";
import { PrismaStaffTaskWorkbenchService } from "../src/modules/tasks/prisma-staff-task-workbench.service.js";
import { listenOnFetchSafePort } from "./support/fetch-safe-port.js";

test("multi-campus administrator reviews selected-campus classes without teacher assignments and uses live task assignees", async t => {
  const connectionString = process.env.DATABASE_URL!;
  assert.equal(new URL(connectionString).hostname, "127.0.0.1");
  assert.equal(new URL(connectionString).port, "56448");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  t.after(() => db.$disconnect());
  const tenant = randomUUID(), campuses = [randomUUID(), randomUUID()], outside = randomUUID();
  const admin = randomUUID(), adminMember = randomUUID();
  await db.tenant.create({data:{id:tenant,slug:"scope-"+tenant,name:"虚构业务范围机构",status:"ACTIVE"}});
  await db.campus.createMany({data:[...campuses,outside].map((id,i)=>({tenantId:tenant,id,name:"虚构校区"+i,status:"ACTIVE"}))});
  await db.user.create({data:{id:admin,status:"ACTIVE"}});
  await db.membership.create({data:{tenantId:tenant,id:adminMember,userId:admin,role:"INSTITUTION_ADMIN",status:"ACTIVE"}});
  await db.membershipCampus.createMany({data:campuses.map(campusId=>({tenantId:tenant,campusId,membershipId:adminMember}))});
  const teacher = randomUUID(), otherTeacher = randomUUID(), teacherMember = randomUUID(), otherMember = randomUUID();
  const auth = (actorId:string, ids:string[], capabilities:TrustedAuthResult["memberships"][number]["capabilities"]):TrustedAuthResult=>({
    trusted:true,session:{trusted:true,status:"ACTIVE",actor_id:actorId,expires_at:"2099-01-01T00:00:00.000Z"},
    identity:{actor_id:actorId,display_name:"虚构范围账号"},memberships:[{tenant_id:tenant,campus_ids:ids,status:"ACTIVE",capabilities}]
  });
  const sessions = {
    admin:auth(admin,campuses,[...managedAccountCapabilities("INSTITUTION_ADMIN"),"health:review"]),
    teacher:auth(teacher,[campuses[0]!],managedAccountCapabilities("STAFF")),
    // Even a caller with reviewer capabilities must keep the teacher's database class scope.
    reviewer:auth(teacher,[campuses[0]!],[...managedAccountCapabilities("STAFF"),"daily:review","care:review","feedback:review","health:review","notice:review"]),
  };
  const health = new PrismaHealthIncidentReviewService(db), notices = new PrismaNoticeService(db);
  const tasks = new PrismaStaffTaskWorkbenchService(db); // Constructed before the new teachers exist.
  const app = await createApiApp({
    getTrustedAuthResult:request=>sessions[request.headers.authorization?.toString().slice(7) as keyof typeof sessions],
    campusDirectoryOperations:new PrismaCampusDirectory(db,new PrivateDirectory(Buffer.alloc(32,1))),
    careRecordOperations:new PrismaCareRecordService(db),staffDailyOperations:new PrismaStaffDailyService(db),
    monthlyFeedbackOperations:new PrismaMonthlyFeedbackService(db),childMonthlyOperations:new PrismaChildMonthlyService(db),
    staffHealthIncidentReviewOperations:health,staffNoticeOperations:notices,staffTaskWorkbenchOperations:tasks,
  });
  t.after(()=>app.close());
  await listenOnFetchSafePort(port=>app.listen(port,"127.0.0.1"));
  const address=app.getHttpServer().address() as {port:number};
  type TaskData = {canAssign:boolean; choices:{assigneeRef:string}[]};
  const get=async <Data = unknown>(path:string,token="admin",campus=campuses[0]!)=>{
    const response=await fetch("http://127.0.0.1:"+address.port+path,{headers:{authorization:"Bearer "+token,"x-campus-selection":campus}});
    return {status:response.status,body:await response.json() as {data:Data;error?:{code:string}}};
  };
  await db.user.createMany({data:[teacher,otherTeacher].map(id=>({id,status:"ACTIVE"}))});
  await db.membership.createMany({data:[{id:teacherMember,userId:teacher},{id:otherMember,userId:otherTeacher}].map(p=>({...p,tenantId:tenant,role:"STAFF",status:"ACTIVE"}))});
  await db.inviteAuthAccount.createMany({data:[{userId:teacher,username:"scope."+teacher,normalizedUsername:"scope."+teacher,displayName:"虚构新老师",passwordHash:"unusable-test-fixture"},{userId:otherTeacher,username:"scope."+otherTeacher,normalizedUsername:"scope."+otherTeacher,displayName:"虚构外班老师",passwordHash:"unusable-test-fixture"}]});
  await db.membershipCampus.createMany({data:campuses.flatMap(campusId=>[teacherMember,otherMember].map(membershipId=>({tenantId:tenant,campusId,membershipId})))});
  await db.membershipClass.createMany({data:campuses.flatMap(campusId=>[{membershipId:teacherMember,classRef:"虚构一班"},{membershipId:otherMember,classRef:"虚构二班"}].map(p=>({...p,tenantId:tenant,campusId})))});
  const expected = new Map<string,{daily:string[];care:string[];monthly:string[];child:string[];notice:string[];health:string[]}>();
  for(const campusId of campuses){
    const ids={daily:[] as string[],care:[] as string[],monthly:[] as string[],child:[] as string[],notice:[] as string[],health:[] as string[]};expected.set(campusId,ids);
    for(const [classRef,member] of [["虚构一班",teacherMember],["虚构二班",otherMember]]){
      const studentId=randomUUID();
      await db.student.create({data:{tenantId:tenant,campusId,id:studentId,displayRef:"虚构孩子",classRef:classRef!,status:"ACTIVE"}});
      const common={tenantId:tenant,campusId,classRef:classRef!,createdByMembershipId:member!,updatedByMembershipId:member!,status:"SUBMITTED" as const};
      ids.daily.push((await db.staffDailyReport.create({data:{...common,date:new Date("2026-12-01"),arrival:"ARRIVED_AS_PLANNED",homework:"COMPLETED",activity:"PARTICIPATED",classroom:"ROUTINE",followUp:"NONE"}})).id);
      ids.care.push((await db.careRecord.create({data:{...common,studentId,serviceDate:new Date("2026-12-01"),arrival:"ARRIVED_AS_PLANNED",homework:"COMPLETED",meal:"FINISHED",rest:"RESTED",activity:"PARTICIPATED",wellbeing:"ROUTINE"}})).id);
      const monthly={...common,month:"2026-12",learningParticipation:"PROGRESSING" as const,dailyHabits:"PROGRESSING" as const,activityParticipation:"PROGRESSING" as const,familySchoolCollaboration:"PROGRESSING" as const,sources:[]};
      ids.monthly.push((await db.monthlyFeedbackReport.create({data:monthly})).id);
      ids.child.push((await db.childMonthlyReport.create({data:{...monthly,studentId}})).id);
      ids.notice.push((await db.notice.create({data:{tenantId:tenant,campusId,classRef:classRef!,target:"CLASS",templateCode:"CLASS_ACTIVITY",createdByMembershipId:member!,status:"SUBMITTED"}})).id);
      const guardian=randomUUID(),application=randomUUID(),relationship=randomUUID();
      await db.user.create({data:{id:guardian,status:"ACTIVE"}});
      await db.bindingApplication.create({data:{tenantId:tenant,campusId,id:application,applicantUserId:guardian,onboardingScopeRef:randomUUID(),studentCandidateRef:studentId,status:"APPROVED",reviewedByMembershipId:adminMember,reviewedAt:new Date()}});
      await db.guardianRelationship.create({data:{tenantId:tenant,campusId,id:relationship,bindingApplicationId:application,guardianUserId:guardian,studentId,status:"ACTIVE",approvedByMembershipId:adminMember,approvedAt:new Date()}});
      ids.health.push((await db.healthIncident.create({data:{tenantId:tenant,campusId,studentId,guardianUserId:guardian,guardianRelationshipId:relationship,guardianRelationshipVersion:1,observationCode:"ROUTINE_OBSERVATION",dispositionCode:"OBSERVATION_RECHECKED",status:"SUBMITTED",createdByMembershipId:member!,updatedByMembershipId:member!}})).id);
    }
  }
  const queueRows = (data: unknown, key: "records" | null) => {
    let rows = data;
    if (key) {
      assert.ok(data && typeof data === "object" && "records" in data);
      rows = data[key];
    }
    assert.ok(Array.isArray(rows));
    return rows;
  };
  const paths=[
    ["daily","/admin/daily-reports","records"], ["care","/staff/care-records",null],
    ["monthly","/admin/monthly-feedback","records"], ["child","/admin/child-monthly-reports","records"],
    ["notice","/staff/notices/review",null], ["health","/staff/health-incidents",null],
  ] as const;
  for(const [kind,path,key] of paths)await t.test(kind+" selected-campus queue",async()=>{
    for(const campus of campuses){
      const result=await get(path,"admin",campus);assert.equal(result.status,200,JSON.stringify(result.body));
      const rows=queueRows(result.body.data,key);
      assert.ok(Array.isArray(rows),JSON.stringify(result.body));
      assert.deepEqual(rows.map((r:{id:string})=>r.id).sort(),[...expected.get(campus)![kind]].sort());
    }
    assert.equal((await get(path,"admin",outside)).status,403);
    const limited=await get(path,"reviewer");assert.equal(limited.status,200);
    const rows=queueRows(limited.body.data,key);
    assert.ok(rows.every((r:{id:string})=>r.id===expected.get(campuses[0]!)![kind][0]),"teacher may not read other classes");
    assert.equal((await get(path,"reviewer",campuses[1]!)).status,403);
  });
  await t.test("new persisted teachers are assignable without restarting or static invite configuration",async()=>{
    const result=await get<TaskData>("/admin/tasks");assert.equal(result.status,200);
    assert.equal(result.body.data.canAssign,true);
    assert.ok(result.body.data.choices.some((c:{assigneeRef:string})=>c.assigneeRef===teacherMember));
    assert.ok(result.body.data.choices.some((c:{assigneeRef:string})=>c.assigneeRef===otherMember));
    assert.equal((await get("/admin/tasks","admin",outside)).status,403);
    assert.equal((await get("/admin/tasks","teacher")).status,403);
    await db.user.update({where:{id:teacher},data:{status:"SUSPENDED"}});
    assert.ok(!(await get<TaskData>("/admin/tasks")).body.data.choices.some((c:{assigneeRef:string})=>c.assigneeRef===teacherMember),"suspended teachers are not assignable");
  });
});
