import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { PrivateCampusMedia } from "../src/modules/campus-content/private-media.js";
import { PrismaCampusMediaService } from "../src/modules/campus-content/prisma-campus-media.service.js";
import { PrismaCampusActivityService } from "../src/modules/campus-content/prisma-campus-activity.service.js";

function png(color: number) {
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
  "activity drafts retain the public snapshot until explicit publication and atomic scoped withdrawal",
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
      staff = randomUUID(),
      guardian = randomUUID();
    const c = {
        tenantId: tenant,
        campusId: campus,
        actorId: actor,
        capabilities: [
          "memberships:manage",
          "content:write",
          "content:publish",
        ],
      },
      scope = { tenantId: tenant, campusId: campus };
    try {
      await db.tenant.create({
        data: {
          id: tenant,
          slug: "activity-" + tenant,
          name: "虚构活动机构",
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
            publicProfileRef: "activity-" + campus,
          },
          { id: west, tenantId: tenant, name: "滨海校区", status: "ACTIVE" },
        ],
      });
      await db.user.createMany({
        data: [actor, staff, guardian].map((id) => ({ id, status: "ACTIVE" })),
      });
      for (const [id, userId, role] of [
        [member, actor, "INSTITUTION_ADMIN"],
        [randomUUID(), staff, "STAFF"],
        [randomUUID(), guardian, "GUARDIAN"],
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
      const media = new PrismaCampusMediaService(
          db,
          new PrivateCampusMedia(randomBytes(32)),
        ),
        activities = new PrismaCampusActivityService(db);
      const firstId = randomUUID(),
        secondId = randomUUID(),
        foreignId = randomUUID(),
        id = randomUUID();
      for (const [fileId, color, ctx] of [
        [firstId, 23, c],
        [secondId, 24, c],
        [foreignId, 25, { ...c, campusId: west }],
      ] as const)
        await media.upload(ctx, {
          id: fileId,
          title: "虚构活动素材",
          mime: "image/png",
          base64: png(color).toString("base64"),
          expiresOn: null,
        });
      const draft = {
        id,
        version: 0,
        title: "虚构阅读活动",
        summary: "虚构活动简介",
        body: "虚构正文",
        startDate: "2026-12-01",
        endDate: "2026-12-02",
        location: "虚构活动室",
        images: [{ id: firstId.toUpperCase(), alt: "虚构图片一" }],
        privateNotes: "不得公开的内部备注",
      };
      const initial = await activities.save(c, draft);
      assert.equal(initial.version, 1);
      assert.equal(initial.status, "DRAFT");
      assert.equal(initial.published, null);
      assert.equal(initial.draft.images[0]?.id, firstId);
      assert.deepEqual(await activities.publicList(scope), []);
      await assert.rejects(activities.save(c, draft), { statusCode: 409 });
      await assert.rejects(
        activities.command(c, id, {
          version: 1,
          action: "PUBLISH",
          confirmed: true,
        }),
        { statusCode: 409 },
      );
      assert.equal((await activities.list(c))[0]?.version, 1);
      await media.command(c, firstId, {
        version: 1,
        action: "APPROVE",
        confirmed: true,
      });
      const published = await activities.command(c, id, {
        version: 1,
        action: "PUBLISH",
        confirmed: true,
      });
      assert.equal(published.version, 2);
      assert.equal(published.published?.version, 2);
      const publicFirst = await activities.publicList(scope);
      assert.equal(publicFirst[0]?.title, draft.title);
      assert(!JSON.stringify(publicFirst).includes(draft.privateNotes));
      assert.deepEqual(
        (await media.publicImage(scope, firstId)).bytes,
        png(23),
      );
      const edited = await activities.save(c, {
        ...draft,
        version: 2,
        title: "虚构修改后的活动",
        images: [{ id: secondId, alt: "虚构图片二" }],
      });
      assert.equal(edited.version, 3);
      assert.equal(edited.status, "PUBLISHED");
      assert.equal(edited.published?.title, draft.title);
      assert.deepEqual(await activities.publicList(scope), publicFirst);
      await assert.rejects(
        activities.command(c, id, {
          version: 3,
          action: "PUBLISH",
          confirmed: true,
        }),
        { statusCode: 409 },
      );
      assert.deepEqual(await activities.publicList(scope), publicFirst);
      await media.command(c, secondId, {
        version: 1,
        action: "APPROVE",
        confirmed: true,
      });
      const replaced = await activities.command(c, id, {
        version: 3,
        action: "PUBLISH",
        confirmed: true,
      });
      assert.equal(replaced.version, 4);
      assert.equal(replaced.published?.images[0]?.id, secondId);
      await assert.rejects(media.publicImage(scope, firstId), {
        statusCode: 404,
      });
      await media.command(c, firstId, {
        version: 2,
        action: "ARCHIVE",
        confirmed: true,
      });
      assert.deepEqual(
        (await media.publicImage(scope, secondId)).bytes,
        png(24),
      );
      const withdrawn = await activities.command(c, id, {
        version: 4,
        action: "UNPUBLISH",
        confirmed: true,
      });
      assert.equal(withdrawn.version, 5);
      assert.equal(withdrawn.published?.version, 4);
      assert.deepEqual(await activities.publicList(scope), []);
      await assert.rejects(media.publicImage(scope, secondId), {
        statusCode: 404,
      });
      await assert.rejects(
        media.command(c, secondId, {
          version: 2,
          action: "REVOKE",
          confirmed: true,
        }),
        { statusCode: 409 },
      );
      await activities.save(c, {
        ...draft,
        version: 5,
        title: "虚构修改后的活动",
        images: [],
      });
      await media.command(c, secondId, {
        version: 2,
        action: "REVOKE",
        confirmed: true,
      });
      const last = await activities.command(c, id, {
        version: 6,
        action: "PUBLISH",
        confirmed: true,
      });
      assert.equal(last.version, 7);
      assert.deepEqual(last.published?.images, []);
      for (const bad of [
        { ...c, campusId: randomUUID() },
        { ...c, actorId: staff },
        { ...c, actorId: guardian },
        { ...c, capabilities: [] },
      ])
        await assert.rejects(activities.list(bad), { statusCode: 403 });
      assert.deepEqual(await activities.list({ ...c, campusId: west }), []);
      await assert.rejects(
        activities.save(c, {
          ...draft,
          version: 7,
          images: [{ id: foreignId, alt: "不可跨校区引用" }],
        }),
        { statusCode: 409 },
      );
      assert.equal((await activities.list(c))[0]?.version, 7);
      await assert.rejects(
        activities.save(c, { ...draft, version: 7, campusId: west }),
        { statusCode: 400 },
      );
      await assert.rejects(
        activities.command(c, id, {
          version: 7,
          action: "UNPUBLISH",
          confirmed: false,
        }),
        { statusCode: 400 },
      );
      await assert.rejects(
        activities.command({ ...c, campusId: west }, id, {
          version: 7,
          action: "UNPUBLISH",
          confirmed: true,
        }),
        { statusCode: 404 },
      );
      const concurrent = await Promise.allSettled(
        ["甲", "乙"].map((title) =>
          activities.save(c, {
            ...draft,
            version: 7,
            title: "虚构并发编辑" + title,
            images: [],
          }),
        ),
      );
      assert.equal(
        concurrent.filter((r) => r.status === "fulfilled").length,
        1,
      );
      assert.equal(concurrent.filter((r) => r.status === "rejected").length, 1);
      for (const item of concurrent)
        if (item.status === "rejected")
          assert.equal(item.reason.statusCode, 409);
      assert.equal((await activities.list(c))[0]?.version, 8);
      assert.equal((await activities.publicList(scope))[0]?.version, 7);
      const events = await db.$queryRaw<
        { action: string; public_snapshot: unknown }[]
      >`SELECT action,public_snapshot FROM campus_content_events WHERE tenant_id=${tenant}::uuid AND campus_id=${campus}::uuid AND activity_id=${id}::uuid ORDER BY occurred_at,id`;
      assert.equal(events.length, 8);
      assert.equal(events.filter((e) => e.action === "PUBLISHED").length, 3);
      assert(!JSON.stringify(events).includes(draft.privateNotes));
      assert.equal(
        (
          events.find((e) => e.action === "PUBLISHED")?.public_snapshot as {
            title: string;
          }
        ).title,
        draft.title,
      );
    } finally {
      await db.$disconnect();
    }
  },
);
