import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import test from "node:test";
import {PrismaPg} from "@prisma/adapter-pg";
import {PrismaClient} from "../src/generated/prisma/client.js";
import {PrismaCampusStaffOperationsService} from "../src/modules/campus-operations/prisma-campus-staff-operations.service.js";
import {campusOperationsFixture} from "./helpers/campus-operations-fixture.js";
test("teacher support, manual review and recruitment persist their workflow, reject stale, inactive, wrong-role and foreign-campus records",{skip:!process.env.DATABASE_URL,timeout:60000},async()=>{
 const url=new URL(process.env.DATABASE_URL!);assert.equal(url.hostname,"127.0.0.1");assert.equal(url.port,"56536");const db=new PrismaClient({adapter:new PrismaPg({connectionString:url.href})});
 try{const f=await campusOperationsFixture(db),service=new PrismaCampusStaffOperationsService(db),c=f.adminContext;
  assert.equal((await service.list(c)).staff[0]?.id,f.teacherMember);
  const input={id:randomUUID(),kind:"MATERIAL",details:{staffId:f.teacherMember,period:"2026-12",category:"TRAINING_COMPLETED",responsibleRole:"CAMPUS_OWNER"},confirmed:true};
  const material=await service.create(c,input);assert.equal(material.history.length,1);await assert.rejects(service.create(c,input),{statusCode:409});
  await service.update(c,material.id,{version:1,status:"NEEDS_FOLLOW_UP",nextFollowUpDate:null,confirmed:true});await assert.rejects(service.update(c,material.id,{version:1,status:"REVIEWED",nextFollowUpDate:null,confirmed:true}),{statusCode:409});
  const checked=await service.update(c,material.id,{version:2,status:"REVIEWED",nextFollowUpDate:null,confirmed:true});assert.equal(checked.history.length,3);await assert.rejects(service.update(c,material.id,{version:3,status:"PENDING_REVIEW",nextFollowUpDate:null,confirmed:true}),{statusCode:409});
  const review=await service.create(c,{id:randomUUID(),kind:"REVIEW",details:{staffId:f.teacherMember,period:"2026-12",area:"DAILY_CARE",outcome:"SUPPORT_COMPLETED",supportAction:"PEER_COACHING"},confirmed:true});const final=await service.update(c,review.id,{version:1,status:"CONFIRMED",nextFollowUpDate:null,confirmed:true});assert.equal(final.status,"CONFIRMED");
  const lead=await service.create(c,{id:randomUUID(),kind:"RECRUITMENT",details:{position:"TEACHER",source:"PUBLIC_INQUIRY",responsibleRole:"ADMIN",nextFollowUpDate:"2026-12-03"},confirmed:true});
  await assert.rejects(service.update(c,lead.id,{version:1,status:"OFFERED",nextFollowUpDate:"2026-12-04",confirmed:true}),{statusCode:409});
  const progressed=await service.update(c,lead.id,{version:1,status:"CONTACTED",nextFollowUpDate:"2026-12-04",confirmed:true});assert.equal(progressed.details.nextFollowUpDate,"2026-12-04");
  const closed=await service.update(c,lead.id,{version:2,status:"CLOSED",nextFollowUpDate:"2026-12-04",confirmed:true});assert.equal(closed.status,"CLOSED");assert.equal(closed.history.length,3);
  assert.equal((await service.list({...c,campusId:f.west})).records.length,0);await assert.rejects(service.update({...c,campusId:f.west},material.id,{version:3,status:"REVIEWED",nextFollowUpDate:null,confirmed:true}),{statusCode:404});
  await assert.rejects(service.create({...c,campusId:f.west},{...input,id:randomUUID()}),{statusCode:403});for(const actorId of [f.teacher,f.parent])await assert.rejects(service.list({...c,actorId}),{statusCode:403});
  await db.user.update({where:{id:f.teacher},data:{status:"SUSPENDED"}});const historical=await service.list(c);assert.equal(historical.staff[0]?.active,false);assert.equal(historical.records.length,3);await assert.rejects(service.create(c,{...input,id:randomUUID()}),{statusCode:403});
  const reopened=new PrismaClient({adapter:new PrismaPg({connectionString:url.href})});try{assert.equal((await new PrismaCampusStaffOperationsService(reopened).list(c)).records.find(r=>r.id===material.id)?.history.length,3);}finally{await reopened.$disconnect();}
 }finally{await db.$disconnect();}
});
