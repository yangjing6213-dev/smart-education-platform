import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";

test("content schema enforces scoped real references, publication guards and immutable history", { timeout: 60000 }, async () => {
  const url = new URL(process.env.DATABASE_URL!);
  assert.equal(url.hostname, "127.0.0.1"); assert.equal(url.port, "56532");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) });
  const tenant = randomUUID(), campus = randomUUID(), west = randomUUID(), actor = randomUUID(), member = randomUUID();
  const image = randomUUID(), pending = randomUUID(), expired = randomUUID(), pdf = randomUUID(), teacherImage = randomUUID(), activity = randomUUID(), teacher = randomUUID();
  try {
    await db.tenant.create({data:{id:tenant,slug:"content-"+tenant,name:"虚构内容机构",status:"ACTIVE"}});
    await db.campus.createMany({data:[campus,west].map((id,index)=>({id,tenantId:tenant,name:index?"滨海校区":"四小校区",status:"ACTIVE"}))});
    await db.user.create({data:{id:actor,status:"ACTIVE"}});
    await db.membership.create({data:{id:member,tenantId:tenant,userId:actor,role:"INSTITUTION_ADMIN",status:"ACTIVE"}});
    await db.membershipCampus.createMany({data:[campus,west].map(campusId=>({tenantId:tenant,campusId,membershipId:member}))});
    await db.$transaction(async tx => {
      // Nested exception blocks verify SQLSTATE and roll back only each rejected statement.
      await tx.$executeRawUnsafe(`CREATE FUNCTION pg_temp.expected_rejection(statement text,wanted text) RETURNS text LANGUAGE plpgsql AS $$
      DECLARE actual text;
      BEGIN
       BEGIN EXECUTE statement;
       EXCEPTION WHEN OTHERS THEN
        GET STACKED DIAGNOSTICS actual=RETURNED_SQLSTATE;
        IF actual<>wanted THEN RAISE EXCEPTION 'unexpected SQLSTATE: % (wanted %)',actual,wanted; END IF;
        RETURN actual;
       END;
       RAISE EXCEPTION 'statement was accepted instead of %',wanted;
      END $$`);
      const reject = async (sql:string,code="23514") => {
        const result=await tx.$queryRawUnsafe<{state:string}[]>("SELECT pg_temp.expected_rejection($1,$2) AS state",sql,code);
        assert.equal(result[0]?.state,code);
      };
      const assetWhere=(id:string)=>`tenant_id='${tenant}' AND campus_id='${campus}' AND id='${id}'`;
      const upload = async(id:string,checksum:string,mime="image/png",state="PENDING",expires:string|null=null) => {
        const bytes=Buffer.concat([Buffer.of(1),Buffer.alloc(29)]);
        await tx.$executeRaw`INSERT INTO campus_media_assets(tenant_id,campus_id,id,title,mime,size_bytes,checksum,encrypted_payload,uploaded_by_membership_id,state,confirmed_by_membership_id,confirmed_at,public_approved,expires_on)
         VALUES(${tenant}::uuid,${campus}::uuid,${id}::uuid,'虚构素材',${mime},1,${checksum.repeat(64)},${bytes},${member}::uuid,${state},${state==='AVAILABLE'?member:null}::uuid,${state==='AVAILABLE'?new Date():null},${state==='AVAILABLE'&&mime!=='application/pdf'},${expires}::date)`;
      };
      await upload(image,"a"); await upload(pending,"b"); await upload(expired,"c","image/png","AVAILABLE","2000-01-01");
      await upload(pdf,"d","application/pdf","AVAILABLE"); await upload(teacherImage,"e","image/png","AVAILABLE");
      await tx.$executeRaw`INSERT INTO campus_activities(tenant_id,campus_id,id,draft_json,updated_by_membership_id) VALUES(${tenant}::uuid,${campus}::uuid,${activity}::uuid,'{"title":"虚构活动","privateNotes":"内部备注"}'::jsonb,${member}::uuid)`;
      const reference=(assetId:string,usage="DRAFT",referenceCampus=campus,activityId=activity)=>`INSERT INTO campus_media_references(tenant_id,campus_id,id,asset_id,kind,usage,activity_id) VALUES('${tenant}','${referenceCampus}','${randomUUID()}','${assetId}','ACTIVITY','${usage}','${activityId}')`;
      await reject(reference(pending,"PUBLISHED")); await reject(reference(expired,"PUBLISHED")); await reject(reference(pdf));
      await reject(reference(image,"DRAFT",west),"23503"); await reject(reference(image,"DRAFT",campus,randomUUID()),"23503");
      await reject(`UPDATE campus_media_assets SET checksum='${"f".repeat(64)}',version=2 WHERE ${assetWhere(image)}`);
      await reject(`UPDATE campus_media_assets SET title='新标题' WHERE ${assetWhere(image)}`);
      await tx.$executeRawUnsafe(reference(image));
      for(const state of ["ARCHIVED","DELETED"])await reject(`UPDATE campus_media_assets SET state='${state}',version=2 WHERE ${assetWhere(image)}`);
      await tx.$executeRawUnsafe(`UPDATE campus_media_assets SET state='AVAILABLE',version=2,confirmed_by_membership_id='${member}',confirmed_at=now(),public_approved=true WHERE ${assetWhere(image)}`);
      await tx.$executeRawUnsafe(reference(image,"PUBLISHED"));
      for(const change of ["state='REVOKED'","expires_on='2000-01-01'","public_approved=false"])
        await reject(`UPDATE campus_media_assets SET ${change},version=3 WHERE ${assetWhere(image)}`);
      await tx.$executeRawUnsafe(`UPDATE campus_activities SET status='PUBLISHED',published_version=1,published_json='{"title":"虚构公开活动"}',published_at=now() WHERE tenant_id='${tenant}' AND campus_id='${campus}' AND id='${activity}'`);
      for(const change of ["published_json=null","published_json='[]'","published_json='{\"privateNotes\":\"不可公开\"}'"])
        await reject(`UPDATE campus_activities SET ${change} WHERE tenant_id='${tenant}' AND campus_id='${campus}' AND id='${activity}'`);
      await tx.$executeRawUnsafe(`UPDATE campus_activities SET draft_json='{"title":"修改草稿","privateNotes":"仅内部"}',version=2 WHERE tenant_id='${tenant}' AND campus_id='${campus}' AND id='${activity}'`);
      const snapshot=await tx.$queryRaw<{published_json:unknown}[]>`SELECT published_json FROM campus_activities WHERE tenant_id=${tenant}::uuid AND campus_id=${campus}::uuid AND id=${activity}::uuid`;
      assert.deepEqual(snapshot[0]?.published_json,{title:"虚构公开活动"});
      // A teacher's actual FK must also protect the file when the registry is missing.
      await tx.$executeRaw`INSERT INTO web_teacher_profiles(tenant_id,campus_id,id,name,education,position,specialties,status,updated_by,photo_asset_id)
        VALUES(${tenant}::uuid,${campus}::uuid,${teacher}::uuid,'虚构老师','虚构学历','虚构岗位','虚构专长','PUBLISHED',${actor}::uuid,${teacherImage}::uuid)`;
      for(const change of ["state='ARCHIVED'","state='REVOKED'","public_approved=false","expires_on='2000-01-01'"])
        await reject(`UPDATE campus_media_assets SET ${change},version=2 WHERE ${assetWhere(teacherImage)}`);
      const event = randomUUID();
      await tx.$executeRaw`INSERT INTO campus_content_events(tenant_id,campus_id,id,kind,activity_id,actor_membership_id,record_version,action,public_snapshot)
       VALUES(${tenant}::uuid,${campus}::uuid,${event}::uuid,'ACTIVITY',${activity}::uuid,${member}::uuid,1,'PUBLISHED','{"title":"虚构公开活动"}')`;
      for(const command of ["UPDATE campus_content_events SET record_version=2","DELETE FROM campus_content_events","TRUNCATE campus_content_events"])
        await reject(command,"42501");
      const events=await tx.$queryRaw<{n:number}[]>`SELECT count(*)::int AS n FROM campus_content_events WHERE tenant_id=${tenant}::uuid AND campus_id=${campus}::uuid`;
      assert.equal(events[0]?.n,1);
      // Explicit withdrawal in one transaction permits later archival and keeps the history.
      await tx.$executeRawUnsafe(`UPDATE campus_activities SET status='UNPUBLISHED',version=3 WHERE tenant_id='${tenant}' AND campus_id='${campus}' AND id='${activity}'`);
      await tx.$executeRawUnsafe(`DELETE FROM campus_media_references WHERE tenant_id='${tenant}' AND campus_id='${campus}' AND asset_id='${image}'`);
      await tx.$executeRawUnsafe(`UPDATE campus_media_assets SET state='ARCHIVED',version=3 WHERE ${assetWhere(image)}`);
    },{timeout:60000});
  } finally { await db.$disconnect(); }
});
