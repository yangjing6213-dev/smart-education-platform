import assert from "node:assert/strict";
import {randomUUID,randomBytes} from "node:crypto";
import {crc32,deflateSync} from "node:zlib";
import test from "node:test";
import {PrismaPg} from "@prisma/adapter-pg";
import {PrismaClient} from "../src/generated/prisma/client.js";
import {PrismaCampusMediaService} from "../src/modules/campus-content/prisma-campus-media.service.js";
import {PrivateCampusMedia} from "../src/modules/campus-content/private-media.js";
import {PrismaWebsiteCommunityOperations} from "../src/nest/website-community.module.js";
import {PrismaStaffLibraryOperations} from "../src/modules/staff-library/prisma-staff-library.js";
function png(color:number){
  const chunk=(name:string,body:Buffer)=>{const n=Buffer.from(name),s=Buffer.alloc(4),c=Buffer.alloc(4);s.writeUInt32BE(body.length);c.writeUInt32BE(crc32(Buffer.concat([n,body])));return Buffer.concat([s,n,body,c]);};
  const h=Buffer.alloc(13);h.writeUInt32BE(1);h.writeUInt32BE(1,4);h[8]=8;h[9]=6;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",h),chunk("IDAT",deflateSync(Buffer.from([0,color,50,80,255]))),chunk("IEND",Buffer.alloc(0))]);
}
test("actual teacher photo and private guide attachment references remain scoped, atomic and revocable",{skip:!process.env.DATABASE_URL,timeout:60000},async()=>{
  const url=new URL(process.env.DATABASE_URL!);assert.equal(url.hostname,"127.0.0.1");assert.equal(url.port,"56534");
  const db=new PrismaClient({adapter:new PrismaPg({connectionString:url.href})}),tenant=randomUUID(),campus=randomUUID(),west=randomUUID(),admin=randomUUID(),staff=randomUUID(),parent=randomUUID();
  try{
    await db.tenant.create({data:{id:tenant,slug:"links-"+tenant,name:"虚构引用验收机构",status:"ACTIVE"}});
    await db.campus.createMany({data:[campus,west].map(id=>({tenantId:tenant,id,status:"ACTIVE",name:"虚构引用校区",publicProfileRef:"links-"+id}))});
    for(const [userId,role] of [[admin,"INSTITUTION_ADMIN"],[staff,"STAFF"],[parent,"GUARDIAN"]]){
      const member=randomUUID();await db.user.create({data:{id:userId!,status:"ACTIVE"}});
      await db.membership.create({data:{id:member,tenantId:tenant,userId:userId!,role:role!,status:"ACTIVE"}});
      await db.membershipCampus.create({data:{tenantId:tenant,campusId:campus,membershipId:member}});
      if(role==="STAFF")await db.membershipClass.create({data:{tenantId:tenant,campusId:campus,membershipId:member,classRef:"虚构引用一班"}});
    }
    const c={tenantId:tenant,campusId:campus,actorId:admin,capabilities:["memberships:manage","content:write","content:publish","library:manage"]},
      teacherContext={...c,actorId:staff,capabilities:["library:read"]},
      scope={tenantId:tenant,campusId:campus},teacherId=randomUUID(),imageId=randomUUID(),pdfId=randomUUID(),guideId=randomUUID(),foreignGuide=randomUUID();
    const media=new PrismaCampusMediaService(db,new PrivateCampusMedia(randomBytes(32))),community=new PrismaWebsiteCommunityOperations(db,media);
    const pdf=Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n");
    for(const [id,mime,bytes] of [[imageId,"image/png",png(20)],[pdfId,"application/pdf",pdf]] as const){
      await media.upload(c,{id,title:"虚构引用素材",mime,base64:bytes.toString("base64"),expiresOn:null});
      await media.command(c,id,{version:1,action:"APPROVE",confirmed:true});
    }
    await db.$executeRaw`INSERT INTO web_teacher_profiles(tenant_id,campus_id,id,name,education,position,specialties,status,updated_by,photo) VALUES(${tenant}::uuid,${campus}::uuid,${teacherId}::uuid,'虚构老师','虚构本科','虚构老师','虚构教学','DRAFT',${admin}::uuid,${png(21)})`;
    await media.linkTeacher(c,teacherId,{version:1,assetId:imageId,confirmed:true});
    assert.equal((await media.list(c)).find(m=>m.id===imageId)?.references[0]?.usage.join(","),"DRAFT");
    const ctx={actorId:admin,role:"admin" as const,scopes:[scope]};
    await community.teacher(ctx,teacherId,campus,{version:2,name:"虚构老师",education:"虚构本科",position:"虚构老师",specialties:"虚构教学",status:"PUBLISHED"});
    assert.equal((await community.publicList(scope)).teachers[0]?.has_photo,true);
    assert.deepEqual(await community.readPhoto([scope],teacherId,true),png(20));
    await assert.rejects(media.linkTeacher(c,teacherId,{version:2,assetId:null,confirmed:true}),{statusCode:409});
    await assert.rejects(media.command(c,imageId,{version:2,action:"ARCHIVE",confirmed:true}),{statusCode:409});
    await community.teacher(ctx,teacherId,campus,{version:3,name:"虚构老师",education:"虚构本科",position:"虚构老师",specialties:"虚构教学",status:"ARCHIVED"});
    await assert.rejects(media.publicImage(scope,imageId),{statusCode:404});
    await media.linkTeacher(c,teacherId,{version:4,assetId:null,confirmed:true});
    assert.deepEqual(await community.readPhoto([scope],teacherId,false,admin),png(21));
    await media.command(c,imageId,{version:2,action:"ARCHIVE",confirmed:true});
    for(const [id,classId] of [[guideId,"虚构引用一班"],[foreignGuide,"虚构引用二班"]]){
      await db.staffLibraryItem.create({data:{tenantId:tenant,campusId:campus,id:id!,kind:"GUIDE",title:"虚构指南",summary:"虚构摘要",body:"虚构正文",category:"入职",grade:"",subject:"",tags:[],scope:"CLASS",classId:classId!,expiresOn:new Date("2099-01-01T00:00:00Z")}});
    }
    const library=new PrismaStaffLibraryOperations(db),catalog=await library.managed(c) as {items:{id:string}[]};
    assert(catalog.items.some(item=>item.id===guideId),"persisted campus administrator must manage class guides without a personal teaching assignment");
    await assert.rejects(library.managed({...teacherContext,capabilities:["library:manage"]}),{status:403});
    await media.linkLibrary(c,guideId,{version:1,assetIds:[pdfId],confirmed:true});
    const attachments=await media.libraryAttachments(teacherContext,guideId);
    assert.equal(attachments[0]?.mime,"application/pdf");assert.equal(attachments.length,1);
    assert.deepEqual((await media.readLibraryAttachment(teacherContext,guideId,pdfId)).bytes,pdf);
    await assert.rejects(media.publicImage(scope,pdfId),{statusCode:404});
    await assert.rejects(media.libraryAttachments({...teacherContext,actorId:parent},guideId),{statusCode:403});
    await assert.rejects(media.libraryAttachments(teacherContext,foreignGuide),{statusCode:404});
    await assert.rejects(media.libraryAttachments({...teacherContext,campusId:west},guideId),{statusCode:403});
    await db.staffLibraryItem.update({where:{tenantId_campusId_id:{tenantId:tenant,campusId:campus,id:guideId}},data:{status:"REVOKED",version:{increment:1}}});
    await assert.rejects(media.readLibraryAttachment(teacherContext,guideId,pdfId),{statusCode:404});
    await assert.rejects(media.command(c,pdfId,{version:2,action:"ARCHIVE",confirmed:true}),{statusCode:409});
    await media.linkLibrary(c,guideId,{version:3,assetIds:[],confirmed:true});
    await media.command(c,pdfId,{version:2,action:"ARCHIVE",confirmed:true});
    const targets=await media.linkTargets(c);assert.equal(targets.teachers[0]?.version,5);assert.equal(targets.libraries.find(l=>l.id===guideId)?.assetIds.length,0);
  }finally{await db.$disconnect();}
});
