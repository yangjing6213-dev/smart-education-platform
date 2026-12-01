import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { PrivateCampusMedia } from "../src/modules/campus-content/private-media.js";
import { PrismaCampusMediaService } from "../src/modules/campus-content/prisma-campus-media.service.js";

function png(color = 23) {
  const chunk = (name: string, body: Buffer) => {
    const type = Buffer.from(name),
      size = Buffer.alloc(4),
      checksum = Buffer.alloc(4);
    size.writeUInt32BE(body.length);
    checksum.writeUInt32BE(crc32(Buffer.concat([type, body])));
    return Buffer.concat([size, type, body, checksum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(1);
  header.writeUInt32BE(1, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.from([0, color, 34, 56, 255]))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

test(
  "campus media persists actual encrypted bytes, states, scope, bounded quota and publication-aware reads",
  { skip: !process.env.DATABASE_URL, timeout: 60000 },
  async () => {
    const url = new URL(process.env.DATABASE_URL!);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.port, "56532");
    const db = new PrismaClient({
      adapter: new PrismaPg({ connectionString: url.href }),
    });
    const tenant = randomUUID(),
      campus = randomUUID(),
      west = randomUUID(),
      actor = randomUUID(),
      member = randomUUID(),
      staffActor = randomUUID(),
      staffMember = randomUUID();
    const c = {
      tenantId: tenant,
      campusId: campus,
      actorId: actor,
      capabilities: ["memberships:manage", "content:write", "content:publish"],
    };
    try {
      await db.tenant.create({
        data: {
          id: tenant,
          slug: "media-" + tenant,
          name: "虚构素材机构",
          status: "ACTIVE",
        },
      });
      await db.campus.createMany({
        data: [
          {
            id: campus,
            tenantId: tenant,
            name: "四小校区",
            status: "ACTIVE",
            publicProfileRef: "media-" + campus,
          },
          { id: west, tenantId: tenant, name: "滨海校区", status: "ACTIVE" },
        ],
      });
      await db.user.createMany({
        data: [actor, staffActor].map((id) => ({ id, status: "ACTIVE" })),
      });
      for (const [id, userId, role] of [
        [member, actor, "INSTITUTION_ADMIN"],
        [staffMember, staffActor, "STAFF"],
      ]) {
        await db.membership.create({
          data: {
            id: id!,
            tenantId: tenant,
            userId: userId!,
            role: role!,
            status: "ACTIVE",
          },
        });
        await db.membershipCampus.createMany({
          data: [campus, west].map((campusId) => ({
            tenantId: tenant,
            campusId,
            membershipId: id!,
          })),
        });
      }
      const key = new PrivateCampusMedia(randomBytes(32)),
        service = new PrismaCampusMediaService(db, key),
        bytes = png(),
        id = randomUUID();
      const input = {
        id,
        title: "虚构教学图片",
        mime: "image/png",
        base64: bytes.toString("base64"),
        expiresOn: null,
      };
      const first = await service.upload(c, input);
      assert.equal(first.state, "PENDING");
      assert.equal(first.version, 1);
      assert.equal(first.sizeBytes, bytes.length);
      const raw = await db.$queryRaw<
        { encrypted_payload: Buffer }[]
      >`SELECT encrypted_payload FROM campus_media_assets WHERE tenant_id=${tenant}::uuid AND campus_id=${campus}::uuid AND id=${id}::uuid`;
      assert(!Buffer.from(raw[0]!.encrypted_payload).includes(bytes));
      assert.deepEqual((await service.read(c, id)).bytes, bytes);
      await assert.rejects(service.upload(c, { ...input, id: randomUUID() }), {
        statusCode: 409,
        code: "DUPLICATE_MEDIA",
      });
      for (const ctx of [
        { ...c, campusId: randomUUID() },
        { ...c, tenantId: randomUUID() },
        { ...c, actorId: staffActor },
        { ...c, capabilities: [] },
      ])
        await assert.rejects(service.list(ctx), { statusCode: 403 });
      assert.equal((await service.list({ ...c, campusId: west })).length, 0);
      await assert.rejects(service.read({ ...c, campusId: west }, id), {
        statusCode: 404,
      });
      const upperId=randomUUID().toUpperCase(),caseBytes=png(67);
    const caseUpload=await service.upload(c,{...input,id:upperId,base64:caseBytes.toString("base64")});
    assert.equal(caseUpload.id,upperId.toLowerCase());
    assert.deepEqual((await service.read(c,upperId.toLowerCase())).bytes,caseBytes);
    const approved = await service.command(c, id, {
        version: 1,
        action: "APPROVE",
        confirmed: true,
      });
      assert.equal(approved.state, "AVAILABLE");
      assert.equal(approved.version, 2);
      await assert.rejects(
        service.command(c, id, {
          version: 1,
          action: "APPROVE",
          confirmed: true,
        }),
        { statusCode: 409 },
      );
      await assert.rejects(
        service.publicImage({ tenantId: tenant, campusId: campus }, id),
        { statusCode: 404 },
      );
      const activity = randomUUID();
      await db.$executeRaw`INSERT INTO campus_activities(tenant_id,campus_id,id,status,version,draft_json,published_json,published_version,published_at,updated_by_membership_id)
   VALUES(${tenant}::uuid,${campus}::uuid,${activity}::uuid,'PUBLISHED',1,'{}'::jsonb,${JSON.stringify({ images: [{ id }] })}::jsonb,1,now(),${member}::uuid)`;
      await db.$executeRaw`INSERT INTO campus_media_references(tenant_id,campus_id,id,asset_id,kind,usage,activity_id) VALUES(${tenant}::uuid,${campus}::uuid,${randomUUID()}::uuid,${id}::uuid,'ACTIVITY','PUBLISHED',${activity}::uuid)`;
      assert.deepEqual(
        (await service.publicImage({ tenantId: tenant, campusId: campus }, id))
          .bytes,
        bytes,
      );
      for (const action of ["ARCHIVE", "REVOKE", "SOFT_DELETE"])
        await assert.rejects(
          service.command(c, id, { version: 2, action, confirmed: true }),
          { statusCode: 409, code: "MEDIA_REFERENCED" },
        );
      await assert.rejects(
        service.metadata(c, id, {
          version: 2,
          title: "虚构图片",
          expiresOn: "2000-01-01",
          confirmed: true,
        }),
        { statusCode: 409 },
      );
      const renamed = await service.metadata(c, id, {
        version: 2,
        title: "虚构核对后的图片",
        expiresOn: null,
        confirmed: true,
      });
      assert.equal(renamed.version, 3);
      assert.equal(renamed.references[0]?.id, activity);
    const same=await service.metadata(c,id.toUpperCase(),{version:3,title:renamed.title,expiresOn:null,confirmed:true});
    assert.equal(same.references[0]?.id,activity);
    assert.deepEqual((await service.publicImage({tenantId:tenant,campusId:campus},id.toUpperCase())).bytes,bytes);

      await db.$executeRaw`UPDATE campus_activities SET status='UNPUBLISHED',version=2 WHERE tenant_id=${tenant}::uuid AND campus_id=${campus}::uuid AND id=${activity}::uuid`;
      await assert.rejects(
        service.publicImage({ tenantId: tenant, campusId: campus }, id),
        { statusCode: 404 },
      );
      await db.$executeRaw`DELETE FROM campus_media_references WHERE tenant_id=${tenant}::uuid AND campus_id=${campus}::uuid AND asset_id=${id}::uuid`;
      const archived = await service.command(c, id, {
        version: 3,
        action: "ARCHIVE",
        confirmed: true,
      });
      assert.equal(archived.state, "ARCHIVED");
      const restored = await service.command(c, id, {
        version: 4,
        action: "RESTORE",
        confirmed: true,
      });
      assert.equal(restored.state, "PENDING");
      const removed = await service.command(c, id, {
        version: 5,
        action: "SOFT_DELETE",
        confirmed: true,
      });
      assert.equal(removed.state, "DELETED");
      await assert.rejects(service.read(c, id), { statusCode: 404 });
      const events = await db.$queryRaw<
        { action: string }[]
      >`SELECT action FROM campus_content_events WHERE tenant_id=${tenant}::uuid AND campus_id=${campus}::uuid AND asset_id=${id}::uuid ORDER BY occurred_at,id`;
      assert.deepEqual(
        events.map((e) => e.action),
        [
          "UPLOADED",
          "FILE_READ",
          "APPROVED",
          "EDITED",
          "ARCHIVED",
          "RESTORED",
          "SOFT_DELETED",
        ],
      );
      await db.$executeRaw`INSERT INTO campus_media_assets(tenant_id,campus_id,id,title,mime,size_bytes,checksum,encrypted_payload,uploaded_by_membership_id)
   SELECT ${tenant}::uuid,${west}::uuid,gen_random_uuid(),'虚构配额样本','image/png',1,md5(n::text)||md5((n+1000)::text),decode('01'||repeat('00',29),'hex'),${member}::uuid FROM generate_series(1,200) n`;
      assert.equal((await service.list({ ...c, campusId: west })).length, 200);
      await assert.rejects(
        service.upload(
          { ...c, campusId: west },
          { ...input, id: randomUUID(), base64: png(44).toString("base64") },
        ),
        { statusCode: 409, code: "MEDIA_CAPACITY_REACHED" },
      );
    } finally {
      await db.$disconnect();
    }
  },
);
