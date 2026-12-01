import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import test from "node:test";
import {PrismaPg} from "@prisma/adapter-pg";
import {PrismaClient} from "../src/generated/prisma/client.js";
import {PrismaPlatformOperationsService} from "../src/modules/campus-operations/prisma-platform-operations.service.js";
import {PrismaCampusOperationsService} from "../src/modules/campus-operations/prisma-campus-operations.service.js";
import {campusOperationsFixture} from "./helpers/campus-operations-fixture.js";
test("platform configuration and support require a separately persisted role, retain versioned history and never expose personal business data",{skip:!process.env.DATABASE_URL,timeout:60000},async()=>{
 const url=new URL(process.env.DATABASE_URL!);assert.equal(url.hostname,"127.0.0.1");assert.equal(url.port,"56536");const db=new PrismaClient({adapter:new PrismaPg({connectionString:url.href})});
 try{const f=await campusOperationsFixture(db),service=new PrismaPlatformOperationsService(db),control=randomUUID(),controlCampus=randomUUID(),actor=randomUUID(),member=randomUUID();
  await db.tenant.create({data:{id:control,name:"虚构平台控制机构",slug:"platform-"+control,status:"ACTIVE"}});await db.campus.create({data:{tenantId:control,id:controlCampus,name:"虚构平台校区",status:"ACTIVE"}});await db.user.create({data:{id:actor,status:"ACTIVE"}});await db.membership.create({data:{tenantId:control,id:member,userId:actor,role:"INSTITUTION_ADMIN",status:"ACTIVE"}});await db.membershipCampus.create({data:{tenantId:control,campusId:controlCampus,membershipId:member}});
  const c={actorId:actor,capabilities:["memberships:manage"]};assert.deepEqual(await service.access(c),{enabled:false});
  await db.$executeRaw`INSERT INTO platform_operator_authorizations(user_id,role,status,anchor_tenant_id,granted_by_user_id) VALUES(${actor}::uuid,'PLATFORM_ADMIN','ACTIVE',${control}::uuid,${f.admin}::uuid)`;
  assert.deepEqual(await service.access(c),{enabled:true});assert.deepEqual(await service.access(f.adminContext),{enabled:false});for(const actorId of [f.admin,f.teacher,f.parent])await assert.rejects(service.list({...c,actorId}),{statusCode:403});
  const initial=await service.list(c),target=initial.tenants.find(t=>t.id===f.tenant)!;assert.equal(target.version,0);assert.equal(target.campuses,3);assert.equal(target.staffSeats,1);assert.equal(initial.costAvailable,false);for(const id of [f.student,f.parent,f.relationship])assert(!JSON.stringify(initial).includes(id));assert(!JSON.stringify(initial).includes("虚构联动学生"));
  const configured=await service.configure(c,f.tenant,{version:0,plan:"STANDARD",status:"ACTIVE",confirmed:true});assert.equal(configured.staffSeatLimit,30);assert.equal(configured.version,1);await assert.rejects(service.configure(c,f.tenant,{version:0,plan:"EXPANDED",status:"ACTIVE",confirmed:true}),{statusCode:409});
  await service.configure(c,f.tenant,{version:1,plan:"STANDARD",status:"SUSPENDED",confirmed:true});assert.equal((await db.tenant.findUniqueOrThrow({where:{id:f.tenant}})).status,"SUSPENDED");await assert.rejects(new PrismaCampusOperationsService(db).learning(f.adminContext,{from:"2026-12-01",to:"2026-12-01"}),{statusCode:403});
  const restored=await service.configure(c,f.tenant,{version:2,plan:"STANDARD",status:"ACTIVE",confirmed:true});assert.equal(restored.history.length,3);await assert.rejects(service.configure(c,control,{version:0,plan:"BASIC",status:"SUSPENDED",confirmed:true}),{statusCode:409});
  const id=randomUUID(),input={id,tenantId:f.tenant,category:"ACCOUNT_ACCESS",priority:"HIGH",confirmed:true};const support=await service.createCase(c,input);assert.equal(support.status,"OPEN");await assert.rejects(service.createCase(c,input),{statusCode:409});await assert.rejects(service.updateCase(c,id,{version:1,status:"CLOSED",confirmed:true}),{statusCode:409});
  await service.updateCase(c,id,{version:1,status:"IN_PROGRESS",confirmed:true});const closed=await service.updateCase(c,id,{version:2,status:"CLOSED",confirmed:true});assert.equal(closed.history.length,3);await assert.rejects(service.updateCase(c,id,{version:2,status:"CLOSED",confirmed:true}),{statusCode:409});
  const reopened=new PrismaClient({adapter:new PrismaPg({connectionString:url.href})});try{const list=await new PrismaPlatformOperationsService(reopened).list(c);assert.equal(list.supportCases.find(s=>s.id===id)?.status,"CLOSED");assert.equal(list.tenants.find(t=>t.id===f.tenant)?.history.length,3);}finally{await reopened.$disconnect();}
  assert.equal(await db.student.count({where:{tenantId:f.tenant,id:f.student}}),1);assert.equal((await db.membership.findUniqueOrThrow({where:{tenantId_id:{tenantId:f.tenant,id:f.adminMember}}})).role,"INSTITUTION_ADMIN");
  await assert.rejects(db.$executeRaw`DELETE FROM platform_operation_events WHERE tenant_id=${f.tenant}::uuid`);
 }finally{await db.$disconnect();}
});
