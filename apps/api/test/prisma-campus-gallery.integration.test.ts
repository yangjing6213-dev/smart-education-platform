import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";
import test from "node:test";
import { parseCampusGalleryRow, parsePublicCampusGallery, type IdentityCapability } from "@student-care/contracts";
import { createSyntheticLicensingFixture, syntheticDatabase } from "./organization-licensing-fixture.js";
import { createApiApp } from "../src/nest/api-app.js";
import { resolvePublicCampusScope } from "../src/nest/public-campus-scope.js";
import { PrismaCampusActivityService } from "../src/modules/campus-content/prisma-campus-activity.service.js";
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
const licensingDb=process.env.LICENSING_TEST_DATABASE_URL;
test("homepage gallery persists independent drafts, ordered captions, explicit publication and withdrawal without fallback", {skip:!licensingDb&&!process.env.DATABASE_URL,timeout:60000}, async () => {
  function originalFixture() {
    const url=new URL(process.env.DATABASE_URL!);assert.equal(url.hostname,"127.0.0.1");assert.equal(url.port,"56534");
    return new PrismaClient({adapter:new PrismaPg({connectionString:url.href})});
  }
  const db=licensingDb?syntheticDatabase(licensingDb):originalFixture();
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
    const gallery=new PrismaCampusGalleryService(db,"gallery-"+campus,tenant), media=new PrismaCampusMediaService(db,new PrivateCampusMedia(randomBytes(32))), id=randomUUID();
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
    assert.equal((await gallery.editor({...c,campusId:west})).allowLegacyPresets,true);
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

test(
  "gallery presets use the verified legacy organization on admin, public and publication paths",
  { skip: !licensingDb, timeout: 60000 },
  async (t) => {
    const db = syntheticDatabase(licensingDb!);
    t.after(() => db.$disconnect());
    const { a, b } = await createSyntheticLicensingFixture(db);
    const gallery = new PrismaCampusGalleryService(db, a.publicRef, a.id);
    const media = new PrismaCampusMediaService(db, new PrivateCampusMedia(randomBytes(32)));
    const caps: IdentityCapability[] = ["memberships:manage", "content:write", "content:publish"];
    const context = (org: typeof a) => ({
      tenantId: org.id,
      campusId: org.campusId,
      actorId: org.admin.id,
      capabilities: caps,
    });
    const ca = context(a),
      cb = context(b);
    const app = await createApiApp({
      getTrustedAuthResult: (r) => {
        const c =
          r.headers.authorization === "fixture-a"
            ? ca
            : r.headers.authorization === "fixture-b"
              ? cb
              : null;
        if (!c) return;
        return {
          trusted: true,
          session: {
            trusted: true,
            status: "ACTIVE",
            actor_id: c.actorId,
            expires_at: "2099-01-01T00:00:00Z",
          },
          identity: { actor_id: c.actorId, display_name: "模拟验收" },
          memberships: [
            {
              tenant_id: c.tenantId,
              campus_ids: [c.campusId],
              status: "ACTIVE",
              capabilities: caps,
            },
          ],
        };
      },
      getPublicMealScope: (r) => resolvePublicCampusScope(db, r),
      campusContentOperations: { media, activities: new PrismaCampusActivityService(db), gallery },
    });
    await app.listen(0, "127.0.0.1");
    t.after(() => app.close());
    const base = await app.getUrl();
    async function get(path: string, identity?: string) {
      const response = await fetch(base + path, {
        headers: identity ? { authorization: identity } : {},
      });
      assert.equal(response.status, 200);
      const result: unknown = await response.json();
      assert.ok(typeof result === "object" && result !== null && "data" in result);
      return result as { data: unknown; allowLegacyPresets?: boolean };
    }
    const adminRead = (name: "a" | "b") => get("/admin/content/gallery", "fixture-" + name);
    const publicRead = async (ref: string) => {
      const result = parsePublicCampusGallery(
        (await get("/public/content/gallery?public_ref=" + ref)).data,
      );
      assert.ok(result);
      return result;
    };
    const preset = { source: "preset" as const, id: "encouragement", alt: "模拟原机构预设" };
    const own = { source: "media" as const, id: randomUUID(), alt: "模拟本机构照片" };
    const foreign = { source: "media" as const, id: randomUUID(), alt: "模拟其他机构照片" };
    const data = async () => db.$queryRaw<
      { draft: string; published: string }[]
    >`SELECT draft_json::text AS draft,published_json::text AS published
    FROM campus_home_galleries WHERE tenant_id=${b.id}::uuid AND campus_id=${b.campusId}::uuid`;

    await t.test(
      "empty organizations return distinct admin policy and valid old public-client shapes",
      async () => {
        assert.deepEqual(await adminRead("a"), { data: null, allowLegacyPresets: true });
        assert.deepEqual(await adminRead("b"), { data: null, allowLegacyPresets: false });
        assert.equal((await publicRead(a.publicRef)).configured, false);
        const fresh = await publicRead(b.publicRef);
        assert.equal(fresh.configured, true);
        assert.equal(fresh.status, "UNPUBLISHED");
        assert.deepEqual(fresh.photos, []);
        assert.equal((await new PrismaCampusGalleryService(db).publicList(ca)).configured, true);
        assert.equal(
          (await new PrismaCampusGalleryService(db, a.publicRef, b.id).publicList(ca)).configured,
          true,
        );
        assert.equal(
          (await new PrismaCampusGalleryService(db, a.publicRef).editor(ca)).allowLegacyPresets,
          true,
        );
        assert.equal(
          (await new PrismaCampusGalleryService(db, a.publicRef).editor(cb)).allowLegacyPresets,
          false,
        );
      },
    );
    await t.test(
      "new organizations cannot save legacy presets and can publish their own approved images",
      async () => {
        const bad = await fetch(base + "/admin/content/gallery", {
          method: "POST",
          headers: { authorization: "fixture-b", "Content-Type": "application/json" },
          body: JSON.stringify({ version: 0, photos: [preset] }),
        });
        assert.equal(bad.status, 403);
        const rejected = (await bad.json()) as { error: { code: string } };
        assert.equal(rejected.error.code, "GALLERY_PRESET_FORBIDDEN");
        assert.equal(await gallery.list(cb), null);
        await media.upload(cb, {
          id: own.id,
          title: "模拟机构自己的图片",
          mime: "image/png",
          base64: png().toString("base64"),
          expiresOn: null,
        });
        await media.upload(ca, {
          id: foreign.id,
          title: "模拟原机构独立素材",
          mime: "image/png",
          base64: png().toString("base64"),
          expiresOn: null,
        });
        await media.command(cb, own.id, { version: 1, action: "APPROVE", confirmed: true });
        await gallery.save(cb, { version: 0, photos: [own] });
        await gallery.command(cb, { version: 1, action: "PUBLISH", confirmed: true });
        assert.deepEqual((await publicRead(b.publicRef)).photos, [own]);
        const refs = (await media.list(cb))[0]!.references;
        assert.ok(refs.length > 0 && refs.every((r) => r.title === "首页动态"));
        await assert.rejects(gallery.save(ca, { version: 0, photos: [own] }), { statusCode: 409 });
      },
    );
    await t.test(
      "mixed historical projections omit legacy presets while keeping owned photos and stored bytes",
      async () => {
        const stored = [preset, own, foreign];
        await db.$executeRaw`UPDATE campus_home_galleries SET version=3,draft_json=${JSON.stringify({ version: 3, photos: stored })}::jsonb,
      published_json=${JSON.stringify(stored)}::jsonb WHERE tenant_id=${b.id}::uuid AND campus_id=${b.campusId}::uuid`;
        const before = await data();
        const response = await adminRead("b"),
          row = parseCampusGalleryRow(response.data);
        assert.equal(response.allowLegacyPresets, false);
        assert.ok(row);
        assert.deepEqual(row.draft.photos, [own]);
        assert.deepEqual(row.published, [own]);
        assert.deepEqual((await publicRead(b.publicRef)).photos, [own]);
        await assert.rejects(
          gallery.command(cb, { version: 3, action: "PUBLISH", confirmed: true }),
          { statusCode: 403, code: "GALLERY_PRESET_FORBIDDEN" },
        );
        assert.deepEqual(await data(), before);
        await db.$executeRaw`UPDATE campus_home_galleries SET published_json=${JSON.stringify([preset])}::jsonb,
      draft_json=${JSON.stringify({ version: 3, photos: [foreign] })}::jsonb WHERE tenant_id=${b.id}::uuid AND campus_id=${b.campusId}::uuid`;
        await assert.rejects(
          gallery.command(cb, { version: 3, action: "PUBLISH", confirmed: true }),
          { statusCode: 409, code: "GALLERY_MEDIA_UNAVAILABLE" },
        );
        const only = await publicRead(b.publicRef);
        assert.equal(only.configured, true);
        assert.equal(only.status, "UNPUBLISHED");
        assert.deepEqual(only.photos, []);
        const corrected = await gallery.save(cb, { version: 3, photos: [own] });
        assert.ok(parseCampusGalleryRow(corrected));
        assert.deepEqual(corrected.published, []);
        await gallery.command(cb, {
          version: corrected.version,
          action: "PUBLISH",
          confirmed: true,
        });
        assert.deepEqual((await publicRead(b.publicRef)).photos, [own]);
      },
    );
    await t.test(
      "ambiguous legacy references and an unverified scope never enable presets",
      async () => {
        const secondCampus = randomUUID();
        await db.campus.create({
          data: {
            id: secondCampus,
            tenantId: b.id,
            name: "模拟歧义校区",
            status: "ACTIVE",
            publicProfileRef: a.publicRef,
          },
        });
        assert.equal((await adminRead("a")).allowLegacyPresets, false);
        await assert.rejects(gallery.save(ca, { version: 0, photos: [preset] }), {
          statusCode: 403,
        });
        await assert.rejects(gallery.list({ ...ca, campusId: b.campusId }), { statusCode: 403 });
      },
    );
  },
);
