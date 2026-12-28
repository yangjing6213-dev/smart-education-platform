import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import type { TrustedAuthResult } from "@student-care/auth";
import type { TrailNote, TrailFeed } from "@student-care/contracts";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { createApiApp } from "../src/nest/api-app.js";
import { PrivateCampusMedia } from "../src/modules/campus-content/private-media.js";
import { PrismaGrowthTrail } from "../src/modules/growth-trail/prisma-growth-trail.service.js";
import { campusOperationsFixture } from "./helpers/campus-operations-fixture.js";
import { listenOnFetchSafePort } from "./support/fetch-safe-port.js";

test(
  "class journals sync between authorized roles and revoke old posts, replies and media together",
  { skip: !process.env.DATABASE_URL, timeout: 120000 },
  async (t) => {
    const url = new URL(process.env.DATABASE_URL!);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.port, process.env.TASK20_TEST_DATABASE_PORT);
    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) });
    t.after(() => db.$disconnect());
    const runtimeUrl = process.env.TEST_TRAIL_RUNTIME_DATABASE_URL;
    if (runtimeUrl) {
      const runtime = new URL(runtimeUrl);
      assert.equal(runtime.hostname, url.hostname);
      assert.equal(runtime.port, url.port);
      assert.equal(runtime.pathname, url.pathname);
      assert.equal(runtime.username, "txqa_runtime");
    }
    const runtimeDb = runtimeUrl ? new PrismaClient({ adapter: new PrismaPg({ connectionString: runtimeUrl }) }) : db;
    if (runtimeDb !== db) t.after(() => runtimeDb.$disconnect());
    const f = await campusOperationsFixture(db);
    const outsider = await campusOperationsFixture(db);
    const second = randomUUID(),
      secondMember = randomUUID();
    await db.user.create({ data: { id: second, status: "ACTIVE" } });
    await db.membership.create({
      data: {
        tenantId: f.tenant,
        id: secondMember,
        userId: second,
        status: "ACTIVE",
        role: "STAFF",
      },
    });
    await db.membershipCampus.create({
      data: { tenantId: f.tenant, campusId: f.campus, membershipId: secondMember },
    });
    const classRef = "虚构一班",
      day = "2026-12-15",
      id = randomUUID(),
      commentId = randomUUID(),
      responseId = randomUUID();
    await db.membershipClass.create({
      data: {
        tenantId: f.tenant,
        campusId: f.campus,
        membershipId: secondMember,
        classRef: "虚构二班",
      },
    });
    await db.$executeRaw`INSERT INTO campus_classes (tenant_id,campus_id,class_ref,display_name)
    VALUES (${f.tenant}::uuid,${f.campus}::uuid,${classRef},'模拟数据·星星班')`;
    function auth(
      actor_id: string,
      capabilities: TrustedAuthResult["memberships"][number]["capabilities"],
      tenant_id = f.tenant,
      campus = f.campus,
    ): TrustedAuthResult {
      return {
        trusted: true,
        session: {
          trusted: true,
          status: "ACTIVE",
          actor_id,
          expires_at: "2099-01-01T00:00:00.000Z",
        },
        identity: { actor_id, display_name: "模拟账号" },
        memberships: [{ status: "ACTIVE", tenant_id, campus_ids: [campus], capabilities }],
      };
    }
    const sessions: Record<string, TrustedAuthResult> = {
      staff: auth(f.teacher, ["care:write"]),
      parent: auth(f.parent, ["care:read"]),
      unbound: auth(f.otherParent, ["care:read"]),
      colleague: auth(second, ["care:write"]),
      outside: auth(outsider.teacher, ["care:write"], outsider.tenant, outsider.campus),
      wrongCampus: auth(f.teacher, ["care:write"], f.tenant, f.west),
      admin: auth(f.admin, ["memberships:manage", "care:read"]),
      wrongAdmin: auth(f.parent, ["memberships:manage"]),
      westAdmin: auth(f.admin, ["memberships:manage"], f.tenant, f.west),
      outsideAdmin: auth(outsider.admin, ["memberships:manage"], outsider.tenant, outsider.campus),
      noCare: auth(f.parent, ["binding:read"]),
      attendanceOnly: auth(f.teacher, ["attendance:write"]),
      libraryOnly: auth(f.teacher, ["library:read"]),
      wrongRole: auth(f.parent, ["care:write"]),
    };
    const multi = auth(f.admin, ["memberships:manage"]);
    sessions.multiAdmin = {
      ...multi,
      memberships: multi.memberships.map((m) => ({ ...m, campus_ids: [f.campus, f.west] })),
    };
    const app = await createApiApp({
      growthTrailOperations: new PrismaGrowthTrail(
        runtimeDb,
        new PrivateCampusMedia(randomBytes(32), "growth-trail-v1"),
      ),
      getTrustedAuthResult: (req) => sessions[String(req.headers.authorization).slice(7)],
    });
    t.after(() => app.close());
    await listenOnFetchSafePort((port) => app.listen(port, "127.0.0.1"));
    const root = (await app.getUrl()) + "/growth-trail/";
    const request = (
      as: string,
      path: string,
      data?: object | Buffer,
      headers: Record<string, string> = {},
    ) =>
      fetch(root + path, {
        method: data === undefined ? "GET" : "POST",
        headers: {
          authorization: "Bearer " + as,
          ...(data === undefined
            ? {}
            : {
                "content-type": Buffer.isBuffer(data)
                  ? "application/octet-stream"
                  : "application/json",
              }),
          ...headers,
        },
        ...(data === undefined
          ? {}
          : { body: Buffer.isBuffer(data) ? new Uint8Array(data) : JSON.stringify(data) }),
      });
    async function call<T = unknown>(
      as: string,
      path: string,
      body: object,
      expected = 200,
    ): Promise<T> {
      const res = await request(as, path, body);
      const data = (await res.json()) as { data: T; error?: { code: string } };
      assert.equal(res.status, expected, as + " " + path + " " + String(data.error?.code));
      if (expected !== 200) assert.ok(!data.data);
      return data.data;
    }
    const feed = (as: string) => call<TrailFeed>(as, "feed", {});
    const inbox = async (as: string) => {
      const page = await call<
        TrailFeed & {
          notifications: Array<{
            id: string;
            kind: string;
            count: number;
            mine: boolean;
            at: string;
          }>;
        }
      >(as, "feed", { inbox: true });
      assert.deepEqual(page.records, []);
      assert.deepEqual(page.classes, []);
      for (const item of page.notifications) {
        assert.deepEqual(Object.keys(item).sort(), [
          "at",
          "className",
          "count",
          "day",
          "id",
          "kind",
          "mine",
        ]);
        assert.ok(Number.isFinite(Date.parse(item.at)));
      }
      return page.notifications;
    };
    const kinds = async (as: string) => (await inbox(as)).map((item) => item.kind).sort();
    const detail = (as: string, scope: string) => call<TrailNote>(as, "detail", { scope, id });
    const staff = await feed("staff"),
      parent = await feed("parent"),
      other = await feed("unbound");
    const scope = staff.scope,
      family = { scope: parent.scope, id };
    const content = [
      { type: "text", text: "🎀 模拟数据 ", bold: true, color: "#ff7711" },
      { type: "divider" },
      { type: "text", text: "☀️ 一起阅读" },
    ];
    const post = { scope, classRef, day, content, id, version: 0, confirmed: true };
    await t.test("closed by default, rechecks identity, class and current campus", async () => {
      assert.deepEqual(staff.classes, [{ ref: classRef, name: "模拟数据·星星班" }]);
      assert.ok(!other.classes.length);
      assert.equal((await request("staff", "feed", {}, { "x-tenant-id": f.tenant })).status, 400);
      assert.equal((await request("staff", "feed?role=staff", {})).status, 400);
      await call("unknown", "feed", {}, 401);
      for (const as of ["noCare", "wrongRole", "wrongAdmin", "wrongCampus"])
        await call(as, "feed", {}, 403);
      await call("parent", "publish", { ...post, ...family }, 403);
      await call("staff", "publish", { ...post, scope: parent.scope }, 409);
      await call("staff", "publish", { ...post, classRef: "虚构二班" }, 403);
      await call("staff", "publish", { ...post, confirmed: false }, 400);
      await call(
        "staff",
        "publish",
        { ...post, content: [{ type: "html", html: "<script>" }] },
        400,
      );
      assert.equal((await feed("parent")).records.length, 0);
      await call("attendanceOnly","feed",{},403);
      const day = new Date();
      const record = await db.attendanceRecord.create({data:{tenantId:f.tenant,campusId:f.campus,
        studentId:f.student,classRef,serviceDate:day,status:"ARRIVED",arrivalTime:"08:00",
        recordedByMembershipId:f.teacherMember,updatedByMembershipId:f.teacherMember}});
      await db.attendanceRecordRevision.create({data:{tenantId:f.tenant,campusId:f.campus,attendanceRecordId:record.id,
        version:1,action:"ARRIVED",status:"ARRIVED",arrivalTime:"08:00",corrected:false,updatedAt:day,updatedByMembershipId:f.teacherMember}});
      const ops = (as:string) => call<TrailFeed>(as,"feed",{inbox:"operations"});
      assert.equal((await ops("attendanceOnly")).messages?.some(m=>m.kind==="arrival"),true);
      assert.equal((await ops("libraryOnly")).messages?.some(m=>m.kind==="arrival"),false);
      assert.equal("campusId" in await ops("parent"), false);
      for(const as of ["parent","staff","admin"]) {
        const scoped = await call<TrailFeed>(as,"feed",{inbox:"operations",includeCampus:true});
        assert.equal(scoped.campusId,f.campus);
      }
      await call("parent","feed",{inbox:"operations",includeCampus:true,campusId:f.campus},400);
      await call("wrongCampus","feed",{inbox:"operations",includeCampus:true},403);
    });
    await t.test("homework reaches only the authorized class and stays out of journal feeds", async () => {
      const channel = { kind: "homework" };
      const homework = randomUUID();
      const target = { id: homework, ...channel };
      const assignment = { ...post, ...target };
      await call("staff", "publish", { ...assignment, confirmed: false }, 400);
      await call("staff", "publish", { ...assignment, classRef: "虚构二班" }, 403);
      await call("parent", "publish", { ...assignment, scope: parent.scope }, 403);
      const image = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGOo+A8AAfIBeADnajQAAAAASUVORK5CYII=", "base64");
      const media = await call<{ id: string }>("staff", "upload", { scope, classRef, mime: "image/png", size: image.length });
      const attachment = "media/" + media.id;
      assert.equal((await request("staff", attachment + "/parts/0", image)).status, 200);
      const illustrated = [...content, { type: "image", id: media.id }];
      await call("staff", "publish", { ...assignment, content: illustrated, mediaAuthorized: true });
      const received = await call<TrailFeed>("parent", "feed", channel);
      assert.deepEqual(received.records.map((record) => record.id), [homework]);
      assert.deepEqual((await feed("parent")).records, []);
      assert.deepEqual(await inbox("parent"), []);
      for (const as of ["unbound", "colleague", "outside"]) {
        const separate = await call<TrailFeed>(as, "feed", channel);
        assert.deepEqual(separate.records, []);
        await call(as, "detail", { ...target, scope: separate.scope }, 404);
      }
      const school = await call<TrailFeed>("admin", "feed", channel);
      assert.deepEqual(school.records.map(r => r.id), [homework]);
      const adminTarget = { ...target, scope: school.scope };
      assert.deepEqual((await call<TrailNote>("admin", "detail", adminTarget)).content, illustrated);
      assert.deepEqual(Buffer.from(await (await request("admin", attachment)).arrayBuffer()), image);
      await call("admin", "publish", { ...assignment, scope: school.scope }, 403);
      await call("admin", "remove", { ...adminTarget, version: 1 }, 403);
      for (const role of ["parent", "staff", "admin"]) {
        const messages = (await call<TrailFeed>(role, "feed", { inbox: "operations" })).messages;
        assert.equal(messages?.find(m => m.kind === "homework")?.target, homework);
      }
      for (const role of ["westAdmin", "outsideAdmin"]) {
        const other = await call<TrailFeed>(role, "feed", channel);
        assert.deepEqual(other.records, []);
        await call(role, "detail", { ...target, scope: other.scope }, 404);
      }
      const readHomework = () => call<TrailNote>("parent", "detail", { ...target, scope: received.scope });
      const first = await readHomework();
      assert.equal(first.day, day);
      assert.deepEqual(first.content, illustrated);
      assert.deepEqual(first.comments, []);
      const file = await request("parent", attachment);
      assert.equal(file.status, 200);
      assert.deepEqual(Buffer.from(await file.arrayBuffer()), image);
      for (const as of ["unbound", "colleague", "outside", "westAdmin", "outsideAdmin"])
        assert.equal((await request(as, attachment)).status, 404);
      await call("parent", "detail", { id: homework, scope: parent.scope }, 404);
      await call("parent", "like", { id: homework, scope: parent.scope, liked: true }, 404);
      await call("parent", "like", { ...target, scope: received.scope, liked: true }, 400);
      await call("staff", "remove", { id: homework, scope, version: first.version }, 404);
      const revised = [{ type: "text", text: "模拟数据 · 订正阅读练习" }];
      await call("staff", "publish", { ...assignment, content: revised, version: first.version });
      const updated = await readHomework();
      assert.deepEqual(updated.content, revised);
      await call("staff", "remove", { ...target, scope, version: first.version }, 409);
      await call("staff", "remove", { ...target, scope, version: updated.version });
      await call("parent", "detail", { ...target, scope: received.scope }, 404);
    });
    let file: string;
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGOo+A8AAfIBeADnajQAAAAASUVORK5CYII=",
      "base64",
    );
    const upload = async (size: number, mime: string) =>
      (await call<{ id: string }>("staff", "upload", { scope, classRef, size, mime })).id;
    const part = (ref: string, index: number) => "media/" + ref + "/parts/" + index;
    const media = (ref: string) => "media/" + ref;
    await t.test(
      "encrypted chunks are resumable; reject forged files, incomplete uploads and premature reads",
      async () => {
        const bad = await upload(png.length, "image/png");
        await call("staff", part(bad, 0), Buffer.alloc(png.length), 400);
        await call("staff", "discard", { scope, id: bad });
        const large = await upload(524300, "video/mp4");
        const chunk = Buffer.alloc(524288);
        chunk.writeUInt32BE(20, 0);
        chunk.write("ftypisom", 4);
        chunk.write("mp42", 16);
        chunk.writeUInt32BE(32, 20);
        chunk.write("moov", 24);
        chunk.writeUInt32BE(524300 - 52, 52);
        chunk.write("mdat", 56);
        await call("staff", part(large, 1), Buffer.alloc(12), 409);
        assert.deepEqual(await call("staff", part(large, 0), chunk), { received: 524288 });
        assert.deepEqual(await call("staff", part(large, 0), chunk), { received: 524288 });
        const otherBytes = Buffer.from(chunk);
        otherBytes.writeUInt8(12, 88);
        await call("staff", part(large, 0), otherBytes, 409);
        const movie = { type: "video", id: large };
        await call("staff", "publish", { ...post, content: [movie], mediaAuthorized: true }, 409);
        await call("staff", part(large, 1), Buffer.alloc(12, 3));
        const r = await request("staff", media(large), undefined, { range: "bytes=524286-524291" });
        assert.equal(r.status, 206);
        assert.equal(r.headers.get("content-range"), "bytes 524286-524291/524300");
        assert.deepEqual(Array.from(new Uint8Array(await r.arrayBuffer())), [0, 0, 3, 3, 3, 3]);
        assert.equal(
          (await request("staff", media(large), undefined, { range: "bytes=524305-" })).status,
          416,
        );
        file = await upload(png.length, "image/png");
        await call("parent", part(file, 0), png, 403);
        await call("staff", part(file, 0), png);
        assert.equal((await request("parent", media(file))).status, 404);
        assert.equal((await request("admin", media(file))).status, 404);
        assert.equal((await feed("admin")).records.length, 0);
        const [row] = await db.$queryRaw<
          { bytes: Uint8Array }[]
        >`SELECT encrypted AS bytes FROM growth_trail_parts WHERE file_id=${file}::uuid`;
        assert.ok(row && !Buffer.from(row.bytes).equals(png));
        const rich = [...content, { type: "image", id: file }, movie];
        await call("staff", "publish", { ...post, content: rich }, 400);
        await call("staff", "publish", { ...post, content: rich, mediaAuthorized: true });
        await call("admin", "feed", { inbox: true }, 403);
        await call("staff", "feed", { inbox: true, scope: parent.scope }, 409);
        assert.deepEqual(await kinds("staff"), ["publish"]);
        assert.equal((await inbox("staff"))[0]?.mine, true);
        assert.deepEqual(await kinds("parent"), ["publish"]);
        assert.equal((await inbox("parent"))[0]?.id, id);
        const journal = await detail("parent", parent.scope);
        assert.deepEqual(journal.content, rich);
        assert.equal(journal.mine, false);
        assert.equal(journal.version, 1);
        assert.equal((await feed("parent")).records[0]?.mediaCount, 2);
        assert.doesNotMatch(
          JSON.stringify(journal),
          new RegExp([f.student, f.parent, f.teacher, f.teacherMember, f.tenant].join("|")),
        );
        const photo = await request("parent", media(file));
        assert.equal(photo.status, 200);
        assert.match(photo.headers.get("cache-control") ?? "", /no-store/);
        assert.deepEqual(Buffer.from(await photo.arrayBuffer()), png);
        assert.equal(
          (await request("parent", media(large), undefined, { range: "bytes=-12" })).status,
          206,
        );
        await call(
          "staff",
          "publish",
          { ...post, id: randomUUID(), content: rich, mediaAuthorized: true },
          409,
        );
        for (const as of ["colleague", "outside", "unbound"]) {
          assert.deepEqual(await inbox(as), []);
          const view = await feed(as);
          assert.equal(view.records.length, 0);
          await call(as, "detail", { id, scope: view.scope }, 404);
          await call(as, "like", { id, scope: view.scope, liked: true }, 404);
          assert.equal((await request(as, media(file))).status, 404);
        }
      },
    );
    await t.test(
      "institution administrators can only read published notes and attached media in the selected campus",
      async () => {
        const current = await feed("admin"),
          own = { scope: current.scope, id };
        assert.equal(current.role, "admin");
        await call("multiAdmin", "feed", {}, 403);
        for (const [campus, expected] of [
          [f.campus, 1],
          [f.west, 0],
        ] as const) {
          const raw = await request("multiAdmin", "feed", {}, { "x-campus-selection": campus });
          assert.equal(raw.status, 200);
          assert.equal(((await raw.json()) as { data: TrailFeed }).data.records.length, expected);
        }
        assert.equal(
          (await request("multiAdmin", "feed", {}, { "x-campus-selection": outsider.campus }))
            .status,
          403,
        );
        assert.deepEqual(current.classes, staff.classes);
        assert.deepEqual(
          current.records.map((record) => record.id),
          [id],
        );
        assert.deepEqual(
          (await detail("admin", own.scope)).content,
          (await detail("parent", parent.scope)).content,
        );
        assert.deepEqual(
          Buffer.from(await (await request("admin", media(file))).arrayBuffer()),
          png,
        );
        for (const as of ["outsideAdmin", "westAdmin"]) {
          const other = await feed(as);
          assert.equal(other.records.length, 0);
          assert.equal(other.classes.length, 0);
          await call(as, "detail", { scope: other.scope, id }, 404);
          assert.equal((await request(as, media(file))).status, 404);
        }
        await call("admin", "like", { ...own, liked: true }, 403);
        await call("admin", "comment", { ...own, commentId: randomUUID(), text: "模拟数据" }, 403);
        await call("admin", "report", own, 403);
        await call("admin", "publish", { ...post, ...own, version: 1 }, 403);
        await call("admin", "remove", { ...own, version: 1 }, 403);
        await call(
          "admin",
          "upload",
          { scope: own.scope, classRef, size: png.length, mime: "image/png" },
          403,
        );
        await call("admin", "discard", { scope: own.scope, id: file }, 403);
        await call("admin", part(file, 0), png, 403);
      },
    );
    await t.test(
      "likes, reply threads, reporting, individual ownership, version checks, deleted parent comment",
      async () => {
        await call("parent", "like", { ...family, liked: true });
        await call("parent", "like", { ...family, liked: true });
        assert.equal((await detail("staff", scope)).likeCount, 1);
        assert.equal((await detail("parent", parent.scope)).liked, true);
        await call("staff", "like", { scope, id, liked: true });
        assert.equal((await feed("parent")).records[0]?.likeCount, 2);
        const messages = await inbox("staff");
        assert.deepEqual(
          messages.map((m) => [m.kind, m.count]),
          [
            ["like", 1],
            ["publish", 1],
          ],
        );
        assert.deepEqual(await kinds("parent"), ["publish"]);
        await call("parent", "like", { ...family, liked: false });
        assert.deepEqual(await kinds("staff"), ["publish"]);
        await call("parent", "comment", { ...family, text: "谢谢分享 🎀", commentId });
        await call("staff", "comment", {
          scope,
          id,
          text: "一起加油",
          replyTo: commentId,
          commentId: responseId,
        });
        await call("staff", "like", { scope, id, commentId, liked: true });
        let note = await detail("parent", parent.scope);
        assert.equal(note.likeCount, 1);
        assert.equal(note.commentCount, 2);
        assert.equal(note.comments[0]?.mine, true);
        assert.equal(note.comments[0]?.likeCount, 1);
        const snapshot = await detail("admin", (await feed("admin")).scope);
        assert.equal(snapshot.commentCount, 2);
        assert.equal(snapshot.likeCount, 1);
        assert.equal(snapshot.comments[0]?.likeCount, 1);
        assert.equal(snapshot.comments[0]?.mine, false);
        assert.equal(note.comments[1]?.replyTo, commentId);
        assert.equal(note.comments[1]?.replyLabel, note.comments[0]?.author);
        await call(
          "staff",
          "edit-comment",
          { scope, id, commentId, text: "不属于我", version: 1 },
          403,
        );
        await call(
          "parent",
          "remove-comment",
          { ...family, commentId: responseId, version: 1 },
          403,
        );
        await call("parent", "edit-comment", { ...family, commentId, text: "已修改", version: 1 });
        await call(
          "parent",
          "edit-comment",
          { ...family, commentId, text: "旧版本", version: 1 },
          409,
        );
        assert.equal((await detail("staff", scope)).comments[0]?.text, "已修改");
        await call("parent", "report", { ...family, commentId: responseId });
        assert.equal((await detail("staff", scope)).comments[1]?.reported, true);
        assert.deepEqual(await kinds("staff"), ["comment", "publish"]);
        const reply = randomUUID();
        await call("parent", "comment", {
          ...family,
          text: "模拟回复",
          commentId: reply,
          replyTo: responseId,
        });
        await call("parent", "like", { ...family, commentId: responseId, liked: true });
        assert.deepEqual(await kinds("staff"), ["comment", "comment-like", "publish", "reply"]);
        assert.deepEqual(await kinds("parent"), ["publish"]);
        await call("parent", "like", { ...family, commentId: responseId, liked: false });
        await call("parent", "remove-comment", { ...family, commentId: reply, version: 1 });
        await call("parent", "remove-comment", { ...family, commentId, version: 2 });
        assert.deepEqual(await kinds("staff"), ["publish"]);
        note = await detail("staff", scope);
        assert.equal(note.commentCount, 1);
        assert.equal(note.comments[0]?.deleted, true);
        assert.equal(note.comments[0]?.text, "");
        assert.equal(note.comments[0]?.likeCount, 0);
        assert.equal(note.comments[1]?.text, "一起加油");
        await call("staff", "like", { scope, id, commentId, liked: true }, 404);
        await call(
          "parent",
          "comment",
          { ...family, commentId: randomUUID(), replyTo: commentId, text: "再次回复" },
          404,
        );
        const another = randomUUID();
        await call("staff", "publish", { ...post, id: another });
        await call(
          "parent",
          "comment",
          { ...family, id: another, text: "跨笔记", commentId: randomUUID(), replyTo: responseId },
          404,
        );
        await call(
          "parent",
          "like",
          { ...family, id: another, commentId: responseId, liked: true },
          404,
        );
        await call("staff", "remove", { scope, id: another, version: 1 });
        await call("staff", "publish", { ...post, id: another }, 409);
        await call("parent", "detail", { ...family, id: another }, 404);
      },
    );
    await t.test(
      "a shared link, copied media reference and old scope cannot override access changes",
      async () => {
        await db.membershipClass.create({
          data: { tenantId: f.tenant, campusId: f.campus, membershipId: secondMember, classRef },
        });
        const colleague = await feed("colleague");
        assert.equal(colleague.records.length, 1);
        assert.deepEqual(await kinds("colleague"), ["publish"]);
        assert.equal((await inbox("colleague"))[0]?.mine, false);
        const published = (await inbox("staff"))[0]?.at;
        await call("colleague", "publish", { ...post, scope: colleague.scope, version: 1 }, 403);
        await call("colleague", "remove", { id, scope: colleague.scope, version: 1 }, 403);
        const colleagueComment = randomUUID(),
          parentReply = randomUUID();
        await call("colleague", "comment", {
          id,
          scope: colleague.scope,
          text: "模拟同事",
          commentId: colleagueComment,
        });
        await call("parent", "like", { ...family, commentId: colleagueComment, liked: true });
        await call("parent", "comment", {
          ...family,
          text: "模拟回复",
          commentId: parentReply,
          replyTo: colleagueComment,
        });
        assert.deepEqual(await kinds("colleague"), ["comment-like", "publish", "reply"]);
        assert.deepEqual(await kinds("staff"), ["comment", "publish", "reply"]);
        await call("parent", "remove-comment", { ...family, commentId: parentReply, version: 1 });
        await call("colleague", "remove-comment", {
          id,
          scope: colleague.scope,
          commentId: colleagueComment,
          version: 1,
        });
        assert.deepEqual(await kinds("colleague"), ["publish"]);
        const studentKey = { id: f.student, tenantId: f.tenant, campusId: f.campus };
        await db.student.updateMany({ where: studentKey, data: { classRef: "虚构二班" } });
        assert.equal((await feed("parent")).records.length, 0);
        await call("parent", "detail", family, 404);
        assert.equal((await request("parent", media(file))).status, 404);
        await db.student.updateMany({ where: studentKey, data: { classRef } });
        const beforeSuspension = { scope, classRef, kind: "homework", checkRecipients: true };
        assert.equal((await call<TrailFeed>("staff", "feed", beforeSuspension)).recipientCount, 1);
        const guardianWhere = { tenantId: f.tenant, userId: f.parent, role: "GUARDIAN" };
        const suspended = await db.membership.updateMany({ where: guardianWhere, data: { status: "SUSPENDED" } });
        assert.equal(suspended.count, 1);
        assert.equal((await call<TrailFeed>("staff", "feed", beforeSuspension)).recipientCount, 0);
        const missed = { ...post, kind: "homework", id: randomUUID() };
        await call("staff", "publish", { ...missed, expectedRecipients: 1 }, 409);
        await call("staff", "publish", { ...missed, expectedRecipients: 0 });
        await db.membership.updateMany({ where: guardianWhere, data: { status: "ACTIVE" } });
        assert.equal((await call<TrailFeed>("staff", "feed", beforeSuspension)).recipientCount, 1);
        await call("parent", "detail", { scope: parent.scope, kind: "homework", id: missed.id }, 404);
        await call("staff", "remove", { scope, kind: "homework", id: missed.id, version: 1 });
        await db.guardianRelationship.updateMany({
          where: { id: f.relationship },
          data: { status: "RELEASED", releasedAt: new Date() },
        });
        await call("parent", "detail", family, 404);
        await call("parent", "like", { ...family, liked: true }, 404);
        assert.equal((await request("parent", media(file))).status, 404);
        assert.deepEqual(await inbox("parent"), []);
        const emptyId = randomUUID();
        const empty = { ...post, kind: "homework", id: emptyId };
        const preflight = { scope, classRef, kind: "homework", checkRecipients: true };
        assert.equal((await call<TrailFeed>("staff", "feed", preflight)).recipientCount, 0);
        await call("parent", "feed", { ...preflight, scope: parent.scope }, 403);
        await call("admin", "feed", { ...preflight, scope: (await feed("admin")).scope }, 403);
        await call("staff", "publish", empty, 409);
        await call("staff", "publish", { ...empty, expectedRecipients: 1 }, 409);
        await call("staff", "publish", { ...empty, expectedRecipients: 0 });
        const binding = randomUUID();
        await db.bindingApplication.create({
          data: {
            id: binding,
            tenantId: f.tenant,
            campusId: f.campus,
            applicantUserId: f.otherParent,
            onboardingScopeRef: randomUUID(),
            studentCandidateRef: f.student,
            status: "APPROVED",
            reviewedByMembershipId: f.adminMember,
            reviewedAt: new Date(),
          },
        });
        await db.guardianRelationship.create({
          data: {
            id: randomUUID(),
            tenantId: f.tenant,
            campusId: f.campus,
            studentId: f.student,
            bindingApplicationId: binding,
            guardianUserId: f.otherParent,
            status: "ACTIVE",
            approvedByMembershipId: f.adminMember,
            approvedAt: new Date(),
          },
        });
        await call("unbound", "detail", { id, scope: other.scope }, 404);
        assert.equal((await call<TrailFeed>("staff", "feed", preflight)).recipientCount, 1);
        await call("unbound", "detail", { scope: other.scope, kind: "homework", id: emptyId }, 404);
        await call("staff", "remove", { scope, id: emptyId, kind: "homework", version: 1 });
        await call("staff", "publish", {
          ...post,
          version: 1,
          content: [{ type: "text", text: "替换并移除照片" }],
        });
        await call("staff", "publish", { ...post, version: 1 }, 409);
        assert.equal((await detail("staff", scope)).version, 2);
        assert.deepEqual(await kinds("staff"), ["publish"]);
        assert.equal((await inbox("staff"))[0]?.at, published);
        assert.deepEqual(await inbox("unbound"), []);
        assert.equal((await request("staff", media(file))).status, 404);
        assert.equal(
          (await feed("unbound")).records.length,
          0,
          "editing cannot expand the original audience",
        );
        await call("staff", "remove", { scope, id, version: 1 }, 409);
        await call("staff", "remove", { scope, id, version: 2 });
        assert.deepEqual(await inbox("staff"), []);
        await call("staff", "detail", { scope, id }, 404);
        assert.equal((await feed("staff")).records.length, 0);
        assert.equal((await feed("admin")).records.length, 0);
        const [audit] = await db.$queryRaw<{ events: number; chunks: number }[]>`SELECT
      (SELECT COUNT(*)::int FROM growth_trail_events WHERE note_id=${id}::uuid) AS events,
      (SELECT COUNT(*)::int FROM growth_trail_parts WHERE tenant_id=${f.tenant}::uuid) AS chunks`;
        assert.ok(audit && audit.events >= 3 && audit.chunks === 0);
      },
    );
  },
);
