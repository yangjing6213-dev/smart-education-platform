import assert from "node:assert/strict";
import {randomUUID,createHash} from "node:crypto";
import test from "node:test";
import {PrismaPg} from "@prisma/adapter-pg";
import {PrismaClient} from "../src/generated/prisma/client.js";
import {PrismaInviteAccountStore} from "../src/nest/prisma-invite-account.store.js";
import {PrismaInviteSessionStore} from "../src/nest/prisma-invite-session.store.js";
import {PrismaOperationAuditService} from "../src/modules/audit/prisma-operation-audit.service.js";
import {campusOperationsFixture} from "./helpers/campus-operations-fixture.js";
test("actual account and session actions atomically snapshot their historical campus without storing credentials or reassigning old events",{skip:!process.env.DATABASE_URL,timeout:60000},async()=>{
 const url=new URL(process.env.DATABASE_URL!);assert.equal(url.hostname,"127.0.0.1");assert.equal(url.port,"56536");const db=new PrismaClient({adapter:new PrismaPg({connectionString:url.href})});
 try{const f=await campusOperationsFixture(db),store=new PrismaInviteAccountStore(db,f.privateData),sessions=new PrismaInviteSessionStore(db),createdActor=randomUUID(),now=new Date(),scope={actor_id:f.admin,tenant_id:f.tenant,campus_ids:[f.campus],capabilities:["memberships:manage"]};
  const result=await store.createManagedAccount({actor_id:createdActor,username:"synthetic-"+createdActor,normalized_username:"synthetic-"+createdActor,display_name:"虚构审计老师",password_hash:"UNUSABLE_SYNTHETIC_HASH_A",role:"STAFF",scope,campus_id:f.campus,class_refs:["虚构一班"],now});assert.equal(result.result.ok,true);
  const hash=createHash("sha256").update(randomUUID()).digest("hex");assert.equal(await sessions.create({tokenHash:hash,actorId:createdActor,expiresAt:new Date(Date.now()+3600000)}),true);
  await store.recordFailedReauth(createdActor,now);assert.equal((await store.updatePassword(createdActor,"UNUSABLE_SYNTHETIC_HASH_B",now)).ok,true);assert.equal(await sessions.find(hash),undefined);
  const before=await db.$queryRaw<{id:string;campus_id:string;action:string;source_id:string|null}[]>`SELECT id,campus_id,action,source_id FROM campus_account_security_events WHERE tenant_id=${f.tenant}::uuid AND subject_id=${createdActor}::uuid`;assert.equal(before.filter(e=>e.action==="SESSION_STARTED").length,1);assert.equal(before.filter(e=>e.action==="SESSION_ENDED").length,1);assert(before.every(e=>e.campus_id===f.campus));
  const membership=await db.membership.findFirstOrThrow({where:{tenantId:f.tenant,userId:createdActor}});await db.membershipCampus.create({data:{tenantId:f.tenant,campusId:f.west,membershipId:membership.id}});
  await store.recordFailedReauth(createdActor,new Date());
  const west=await db.$queryRaw<{id:string;action:string}[]>`SELECT id,action FROM campus_account_security_events WHERE tenant_id=${f.tenant}::uuid AND campus_id=${f.west}::uuid AND subject_id=${createdActor}::uuid`;assert.equal(west.length,1);assert.equal(west[0]?.action,"CREDENTIAL_REAUTH_FAILED");
  await db.membershipClass.deleteMany({where:{tenantId:f.tenant,membershipId:membership.id,campusId:f.campus}});await db.membershipCampus.delete({where:{tenantId_membershipId_campusId:{tenantId:f.tenant,membershipId:membership.id,campusId:f.campus}}});
  assert.equal((await db.$queryRaw<{n:bigint}[]>`SELECT count(*) n FROM campus_account_security_events WHERE tenant_id=${f.tenant}::uuid AND campus_id=${f.campus}::uuid AND subject_id=${createdActor}::uuid`)[0]?.n,BigInt(before.length+1));
  assert.equal((await store.updateManagedAccountStatus({target_actor_id:createdActor,status:"SUSPENDED",scope:{...scope,campus_ids:[f.west]},now:new Date()})).ok,true);assert.equal((await store.updateManagedAccountStatus({target_actor_id:createdActor,status:"ACTIVE",scope:{...scope,campus_ids:[f.west]},now:new Date()})).ok,true);
  const all=await db.$queryRaw<Record<string,unknown>[]>`SELECT * FROM campus_account_security_events WHERE tenant_id=${f.tenant}::uuid`;const serialized=JSON.stringify(all);for(const secret of [hash,"UNUSABLE_SYNTHETIC_HASH_A","UNUSABLE_SYNTHETIC_HASH_B","synthetic-"+createdActor])assert(!serialized.includes(secret));
  const audit=new PrismaOperationAuditService(db),day=new Date(Date.now()+8*3600000).toISOString().slice(0,10),page=await audit.list(f.adminContext,{from:day,to:day,source:"ACCOUNT"});assert(page.records.some(e=>e.action==="ACCOUNT_CREATED"));assert(page.records.some(e=>e.action==="PASSWORD_UPDATED"));assert(page.records.some(e=>e.action==="SESSION_ENDED"&&e.actorLabel==="未记录操作者"));assert(!JSON.stringify(page).includes(createdActor));
  await assert.rejects(audit.list({...f.adminContext,actorId:f.teacher},{from:day,to:day,source:"ACCOUNT"}),{statusCode:403});await assert.rejects(db.$executeRaw`UPDATE campus_account_security_events SET action='FORGED' WHERE tenant_id=${f.tenant}::uuid`);
  const persisted=(await audit.list({...f.adminContext,campusId:f.west},{from:day,to:day,source:"ACCOUNT"})).records;assert(persisted.some(e=>e.action==="ACCOUNT_SUSPENDED"));assert(!persisted.some(e=>e.action==="ACCOUNT_CREATED"));
 }finally{await db.$disconnect();}
});
