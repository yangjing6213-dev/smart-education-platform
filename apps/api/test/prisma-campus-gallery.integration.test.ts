import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { PrismaCampusGalleryService } from "../src/modules/campus-content/prisma-campus-gallery.service.js";
import { PrismaCampusMediaService } from "../src/modules/campus-content/prisma-campus-media.service.js";
import { PrivateCampusMedia } from "../src/modules/campus-content/private-media.js";
import {PrismaOperationAuditService} from "../src/modules/audit/prisma-operation-audit.service.js";
function png() {
  const chunk=(name:string,body:Buffer)=>{ const n=Buffer.from(name), size=Buffer.alloc(4), check=Buffer.alloc(4);size.writeUInt32BE(body.length);check.writeUInt32BE(crc32(Buffer.concat([n,body])));return Buffer.concat([size,n,body,check]); };
  const h=Buffer.alloc(13);h.writeUInt32BE(1);h.writeUInt32BE(1,4);h[8]=8;h[9]=6;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",h),chunk("IDAT",deflateSync(Buffer.from([0,70,22,42,255]))),chunk("IEND",Buffer.alloc(0))]);
}
test("homepage gallery persists independent drafts, ordered captions, explicit publication and withdrawal without fallback", {skip:!process.env.DATABASE_URL,timeout:60000}, async () => {
  const url=new URL(process.env.DATABASE_URL!);assert.equal(url.hostname,"127.0.0.1");assert.equal(url.port,"56534");
  const db=new PrismaClient({adapter:new PrismaPg({connectionString:url.href})});
  const tenant=randomUUID(), campus=randomUUID(), west=randomUUID(), actor=randomUUID(), member=randomUUID(), staff=randomUUID(), studentRole=randomUUID();
  const c={tenantId:tenant,campusId:campus,actorId:actor,capabilities:["memberships:manage","content:write","content:publish"]};
  try {
    await db.tenant.create({data:{id:tenant,slug:"gallery-"+tenant,name:"虚构首页验收机构",status:"ACTIVE"}});
    await db.campus.createMany({data:[campus,west].map(id=>({id,tenantId:tenant,name:id===campus?"四小校区":"滨海校区",status:"ACTIVE",publicProfileRef:"gallery-"+id}))});
    for (const [userId,role,id] of [[actor,"INSTITUTION_ADMIN",member],[staff,"STAFF",randomUUID()],[studentRole,"GUARDIAN",randomUUID()]]) {
      await db.user.create({data:{id:userId!,status:"ACTIVE"}});
      await db.membership.create({data:{id:id!,tenantId:tenant,userId:userId!,role:role!,status:"ACTIVE"}});
      await db.membershipCampus.createMany({data:[campus,west].map(campusId=>({tenantId:tenant,campusId,membershipId:id!}))});
    }
    const gallery=new PrismaCampusGalleryService(db), media=new PrismaCampusMediaService(db,new PrivateCampusMedia(randomBytes(32))), id=randomUUID();
    assert.deepEqual(await gallery.publicList(c),{configured:false,version:0,status:null,photos:[]});
    assert.equal(await gallery.list(c),null);
    const preset={source:"preset" as const,id:"encouragement",alt:"虚构鼓励照片标题"}, upload={source:"media" as const,id,alt:"虚构上传照片标题"};
    await media.upload(c,{id,title:"虚构图片",mime:"image/png",base64:png().toString("base64"),expiresOn:null});
    let row=await gallery.save(c,{version:0,photos:[preset,upload]});
    assert.equal(row.version,1);
    await assert.rejects(gallery.command(c,{version:1,action:"PUBLISH",confirmed:true}),{statusCode:409});
    assert.equal((await gallery.list(c))?.version,1);
    assert.equal((await gallery.publicList(c)).configured,false);
    await media.command(c,id,{version:1,action:"APPROVE",confirmed:true});
    row=await gallery.command(c,{version:1,action:"PUBLISH",confirmed:true});
    assert.deepEqual((await gallery.publicList(c)).photos,[preset,upload]);
    assert.deepEqual((await media.publicImage(c,id)).bytes,png());
    assert.equal((await media.list(c))[0]?.references[0]?.kind,"CAROUSEL");
    await assert.rejects(media.command(c,id,{version:2,action:"ARCHIVE",confirmed:true}),{statusCode:409});
    row=await gallery.save(c,{version:row.version,photos:[{...upload,alt:"虚构新标题"},preset]});
    assert.deepEqual((await gallery.publicList(c)).photos,[preset,upload]);
    await assert.rejects(gallery.command(c,{version:row.version-1,action:"UNPUBLISH",confirmed:true}),{statusCode:409});
    row=await gallery.command(c,{version:row.version,action:"PUBLISH",confirmed:true});
    assert.equal((await gallery.publicList(c)).photos[0]?.alt,"虚构新标题");
    row=await gallery.command(c,{version:row.version,action:"UNPUBLISH",confirmed:true});
    assert.deepEqual(await gallery.publicList(c),{configured:true,version:row.version,status:"UNPUBLISHED",photos:[]});
    await assert.rejects(media.publicImage(c,id),{statusCode:404});
    await assert.rejects(media.command(c,id,{version:2,action:"ARCHIVE",confirmed:true}),{statusCode:409});
    row=await gallery.save(c,{version:row.version,photos:[]});
    await media.command(c,id,{version:2,action:"ARCHIVE",confirmed:true});
    await assert.rejects(gallery.command(c,{version:row.version,action:"PUBLISH",confirmed:true}),{statusCode:400});
    assert.equal(await gallery.list({...c,campusId:west}),null);
    await assert.rejects(gallery.save({...c,campusId:west},{version:0,photos:[upload]}),{statusCode:409});
    for(const actorId of [staff,studentRole])await assert.rejects(gallery.save({...c,actorId},{version:row.version,photos:[preset]}),{statusCode:403});
    const events=await db.$queryRaw<{count:number}[]>`SELECT count(*)::int AS count FROM campus_content_events WHERE tenant_id=${tenant}::uuid AND kind='CAROUSEL'`;
    assert.equal(events[0]?.count,6);
    const day=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
    const audit=await new PrismaOperationAuditService(db).list({...c,capabilities:[...c.capabilities,"audit:read"]},{from:day,to:day,source:"CONTENT"});
    assert.equal(audit.records.length,9);assert.equal(new Set(audit.records.map(r=>r.objectRef)).size,2);
    assert.equal(audit.records.filter(r=>r.action==="PUBLISHED").length,2);
    assert(!JSON.stringify(audit).includes(tenant));assert(!JSON.stringify(audit).includes("draft_json"));
    await assert.rejects(db.$executeRaw`DELETE FROM campus_content_events WHERE tenant_id=${tenant}::uuid`);
  } finally {await db.$disconnect();}
});
