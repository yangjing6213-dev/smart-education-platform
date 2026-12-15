import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { PrismaWebContactOperations } from "../src/nest/web-contact.module.js";
import { campusOperationsFixture } from "./helpers/campus-operations-fixture.js";

test("51 synthetic inquiries, scoped cursor, concurrent claim, stale status and audit", {skip: !process.env.DATABASE_URL}, async () => {
  const url=new URL(process.env.DATABASE_URL!);
  assert.equal(url.hostname,"127.0.0.1");
  assert.equal(url.port,"56540");
  const db=new PrismaClient({adapter:new PrismaPg({connectionString:url.href})});
  try{
    const f=await campusOperationsFixture(db), scope={tenantId:f.tenant,campusId:f.campus};
    const ops=new PrismaWebContactOperations(db);
    const base={request_id:randomUUID(),contact_name:"模拟数据",phone:"13800000000",consent:true as const,topic:null};
    // A fixed brand label must not bypass this tenant's empty publication list.
    assert.equal(await ops.submit(scope, { ...base, campus_preference: "四小校区" }), "CONFLICT");
    assert.equal(await ops.submit(scope, { ...base, campus_preference: "虚构滨海" }), "CONFLICT");
    assert.deepEqual(await ops.list([scope], f.admin), []);
    assert.equal(await ops.submit(scope,base),"ACCEPTED");
    assert.equal(await ops.submit(scope,base),"ACCEPTED");
    assert.equal(await ops.submit(scope,{...base,contact_name:"模拟数据二"}),"CONFLICT");
    for(let i=1;i<=50;i++)await ops.submit(scope,{...base,request_id:randomUUID(),phone:"1380000"+String(i).padStart(4,"0")});
    const page=await ops.list([scope], f.admin);
    assert.equal(page.length,50);
    const last=await ops.list([scope],f.admin,page[49]!.key);
    assert.equal(last.length,1);
    const item=last[0]!;
    assert.equal(item.id,base.request_id);
    const claim={key:item.key!,action:"CLAIM" as const,version:1};
    const west=[{tenantId:f.tenant,campusId:f.west}];
    assert.deepEqual(await ops.list(west,f.admin,page[49]!.key),[]);
    assert.equal(await ops.update(west,f.admin,claim),false);
    const other = randomUUID(), member = randomUUID();
    await db.user.create({ data: { id: other, status: "ACTIVE" } });
    await db.membership.create({
      data: { tenantId: f.tenant, id: member, userId: other, role: "INSTITUTION_ADMIN", status: "ACTIVE" },
    });
    await db.membershipCampus.create({ data: { ...scope, membershipId: member } });
    const [first, second] = await Promise.all([
      ops.update([scope],f.admin,claim), ops.update([scope],other,claim),
    ]);
    assert.notEqual(first, second);
    const owner = first ? f.admin : other;
    const peer = first ? other : f.admin;
    assert.equal((await ops.list([scope], owner, page[49]!.key))[0]?.owner, "SELF");
    assert.equal((await ops.list([scope], peer, page[49]!.key))[0]?.owner, "OTHER");
    assert.equal(await ops.update([scope],owner,{...claim,version:2,action:"BOOKED"}),false);
    const contact={...claim,version:2,action:"CONTACTED" as const};
    assert.equal(await ops.update([scope],f.teacher,contact),false);
    assert.equal(await ops.update([scope],peer,contact),false);
    assert.equal(await ops.update([scope],owner,contact),true);
    assert.equal(await ops.update([scope],owner,contact),false);
    assert.equal(await ops.update([scope],owner,{...claim,version:3,action:"BOOKED"}),true);
    assert.equal(await ops.update([scope],owner,{...claim,version:4,action:"CLOSED"}),true);
    assert.equal(await ops.update([scope],owner,{...claim,version:5,action:"CLOSED"}),false);
    const rows=await db.$queryRaw<{n:number}[]>`SELECT COUNT(*)::int n FROM web_contact_events WHERE tenant_id=${f.tenant}::uuid`;
    assert.equal(rows[0]?.n,4);
    const history=await db.$queryRaw<{action:string; actor_id:string}[]>`
      SELECT action, actor_id FROM web_contact_events
      WHERE tenant_id=${f.tenant}::uuid AND campus_id=${f.campus}::uuid AND message_id=${item.id}::uuid
      ORDER BY version`;
    assert.deepEqual(history.map(row=>row.action),["CLAIM","CONTACTED","BOOKED","CLOSED"]);
    assert.ok(history.every(row=>row.actor_id===owner));

    const foreign=await campusOperationsFixture(db);
    const foreignScope={tenantId:foreign.tenant,campusId:foreign.campus};
    assert.equal(await ops.submit(foreignScope, base), "ACCEPTED");
    const [different] = await ops.list([foreignScope], foreign.admin);
    assert.equal(different?.id, item.id);
    assert.notEqual(different?.key, item.key);
    assert.equal(await ops.update([scope],f.admin,{...claim,key:different!.key!}),false);
    assert.equal((await ops.list([foreignScope], foreign.admin))[0]?.owner, "FREE");

    const asset=randomUUID();
    await db.$executeRaw`INSERT INTO campus_media_assets
      (tenant_id,campus_id,id,title,mime,size_bytes,checksum,encrypted_payload,uploaded_by_membership_id,
       state,confirmed_by_membership_id,confirmed_at,public_approved)
      VALUES(${f.tenant}::uuid,${f.west}::uuid,${asset}::uuid,'虚构素材','image/png',1,repeat('a',64),
        decode('01'||repeat('00',29),'hex'),${f.adminMember}::uuid,'AVAILABLE',${f.adminMember}::uuid,now(),true)`;
    const publish = (version:number, action:string) => db.$executeRaw`INSERT INTO campus_introduction_revisions
      (tenant_id,campus_id,version,action,description,photo_asset_id,actor_membership_id)
      VALUES(${f.tenant}::uuid,${f.west}::uuid,${version},${action},'模拟校区介绍',${asset}::uuid,${f.adminMember}::uuid)`;
    await publish(1, "PUBLISH");
    const preference={...base, request_id:randomUUID(), campus_preference:"虚构滨海"};
    assert.equal(await ops.submit(foreignScope,preference),"CONFLICT");
    assert.equal(await ops.submit(scope,preference),"ACCEPTED");
    assert.deepEqual(await ops.list(west, f.admin), []);
    const [received] = await ops.list([scope], f.admin);
    assert.equal(received?.campus_name, "虚构四小");
    assert.equal(received?.campus_preference, "虚构滨海");
    await publish(2, "UNPUBLISH");
    assert.equal(await ops.submit(scope,preference),"ACCEPTED");
    assert.equal(await ops.submit(scope,{...preference,request_id:randomUUID()}),"CONFLICT");
    const another = () => ops.submit(scope,{...base,request_id:randomUUID()});
    assert.equal(await another(),"ACCEPTED");
    assert.equal(await another(),"ACCEPTED");
    assert.equal(await another(),"LIMITED");
    assert.equal(await ops.submit(scope,base),"ACCEPTED");
  }finally{await db.$disconnect()}
});
