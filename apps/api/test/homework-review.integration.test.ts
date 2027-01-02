import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import type { TrustedAuthResult } from "@student-care/auth";
import {
  validHomeworkBoard,
  type HomeworkBoard,
  type TrailFeed,
  type Feedback,
} from "@student-care/contracts";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { createApiApp } from "../src/nest/api-app.js";
import { PrivateCampusMedia } from "../src/modules/campus-content/private-media.js";
import { inspectWorkFile } from "../src/modules/growth-trail/homework-media.js";
import { PrismaGrowthTrail } from "../src/modules/growth-trail/prisma-growth-trail.service.js";
import { campusOperationsFixture } from "./helpers/campus-operations-fixture.js";
import { listenOnFetchSafePort } from "./support/fetch-safe-port.js";

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGOo+A8AAfIBeADnajQAAAAASUVORK5CYII=",
  "base64",
);
const confirm = () => ({ confirmed: true, request: randomUUID() });
test(
  "student work stays private across correction, handoff, account changes and encrypted range playback",
  { skip: !process.env.DATABASE_URL, timeout: 120000 },
  async (t) => {
    const url = new URL(process.env.DATABASE_URL!);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.port, process.env.TASK20_TEST_DATABASE_PORT);
    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) });
    t.after(() => db.$disconnect());
    const f = await campusOperationsFixture(db),
      foreign = await campusOperationsFixture(db);
    const classRef = "虚构一班",
      tenantId = f.tenant,
      campusId = f.campus;
    const nextTeacher = randomUUID(),
      teacherMember = randomUUID(),
      sibling = randomUUID(),
      neighbor = randomUUID(),
      unlinked = randomUUID();
    await db.user.create({ data: { id: nextTeacher, status: "ACTIVE" } });
    await db.membership.create({
      data: { tenantId, id: teacherMember, userId: nextTeacher, status: "ACTIVE", role: "STAFF" },
    });
    await db.membershipCampus.create({ data: { tenantId, campusId, membershipId: teacherMember } });
    await db.membershipClass.create({ data: { tenantId, campusId, membershipId: teacherMember, classRef } });
    await db.student.createMany({
      data: [sibling, neighbor, unlinked].map((id, i) => ({
        tenantId,
        campusId,
        id,
        classRef,
        displayRef: "模拟数据学生" + i,
        status: "ACTIVE",
      })),
    });
    async function bind(student: string, user: string) {
      const b = randomUUID(),
        g = randomUUID(),
        now = new Date();
      await db.bindingApplication.create({
        data: {
          tenantId,
          campusId,
          id: b,
          applicantUserId: user,
          onboardingScopeRef: randomUUID(),
          studentCandidateRef: student,
          status: "APPROVED",
          reviewedByMembershipId: f.adminMember,
          reviewedAt: now,
        },
      });
      await db.guardianRelationship.create({
        data: {
          tenantId,
          campusId,
          id: g,
          bindingApplicationId: b,
          guardianUserId: user,
          studentId: student,
          status: "ACTIVE",
          version: 1,
          approvedByMembershipId: f.adminMember,
          approvedAt: now,
        },
      });
      return g;
    }
    const siblingBinding = await bind(sibling, f.parent);
    await bind(neighbor, f.otherParent);
    await bind(sibling, f.otherParent);
    function auth(
      actor_id: string,
      caps: TrustedAuthResult["memberships"][number]["capabilities"],
      tenant = tenantId,
      campus = campusId,
    ): TrustedAuthResult {
      return {
        trusted: true,
        session: { trusted: true, status: "ACTIVE", actor_id, expires_at: "2099-01-01T00:00:00.000Z" },
        identity: { actor_id, display_name: "模拟数据" },
        memberships: [{ status: "ACTIVE", tenant_id: tenant, campus_ids: [campus], capabilities: caps }],
      };
    }
    const identities: Record<string, TrustedAuthResult> = {
      teacher: auth(f.teacher, ["care:write"]),
      peer: auth(nextTeacher, ["care:write"]),
      a: auth(f.parent, ["care:read"]),
      b: auth(f.otherParent, ["care:read"]),
      admin: auth(f.admin, ["memberships:manage", "care:read"]),
      other: auth(foreign.teacher, ["care:write"], foreign.tenant, foreign.campus),
      wrong: auth(f.teacher, ["care:write"], tenantId, f.west),
    };
    const runtime = process.env.TEST_TRAIL_RUNTIME_DATABASE_URL;
    if (runtime) {
      const other = new URL(runtime);
      assert.equal(other.hostname, url.hostname);
      assert.equal(other.port, url.port);
      assert.equal(other.pathname, url.pathname);
      assert.equal(other.username, "txqa_runtime");
    }
    const appDb = runtime ? new PrismaClient({ adapter: new PrismaPg({ connectionString: runtime }) }) : db;
    if (appDb !== db) t.after(() => appDb.$disconnect());
    const app = await createApiApp({
      growthTrailOperations: new PrismaGrowthTrail(
        appDb,
        new PrivateCampusMedia(randomBytes(32), "growth-trail-v1"),
      ),
      getTrustedAuthResult: (req) => identities[String(req.headers.authorization).slice(7)],
    });
    t.after(() => app.close());
    await listenOnFetchSafePort((p) => app.listen(p, "127.0.0.1"));
    const root = (await app.getUrl()) + "/growth-trail/";
    const raw = (as: string, path: string, data?: object, range?: string) =>
      fetch(root + path, {
        method: data ? "POST" : "GET",
        headers: {
          authorization: "Bearer " + as,
          ...(range ? { range } : {}),
          ...(data
            ? { "content-type": Buffer.isBuffer(data) ? "application/octet-stream" : "application/json" }
            : {}),
        },
        ...(data ? { body: Buffer.isBuffer(data) ? new Uint8Array(data) : JSON.stringify(data) } : {}),
      });
    async function call<T = TrailFeed>(as: string, path: string, data: object, status = 200) {
      const res = await raw(as, path, data);
      const body = (await res.json()) as { data: T; error?: { code: string } };
      assert.equal(
        res.status,
        status,
        as + " " + path + " " + ("op" in data ? String(data.op) : "") + " " + (body.error?.code ?? ""),
      );
      if (status !== 200) assert.equal(body.data, undefined);
      return body.data;
    }
    const scopes: Record<string, string> = {};
    for (const who of ["a", "b", "teacher", "peer", "admin", "other"])
      scopes[who] = (await call(who, "feed", { kind: "homework" })).scope;
    const id = randomUUID(),
      post = {
        scope: scopes.teacher,
        id,
        classRef,
        day: "2026-12-29",
        version: 0,
        kind: "homework",
        expectedRecipients: 2,
        confirmed: true,
        content: [{ type: "text", text: "模拟数学练习" }],
      };
    const board = async (who: string, input: object = {}, status = 200) => {
      const data = await call<HomeworkBoard>(
        who,
        "review",
        { id, scope: scopes[who], op: "board", ...input },
        status,
      );
      if (status === 200)
        assert.ok(
          validHomeworkBoard(data),
          "valid private response for " + who + " " + ("op" in input ? String(input.op) : "board"),
        );
      return data;
    };
    const inbox = async (who: string) =>
      (await call(who, "feed", { inbox: "operations" })).messages!.filter((m) => m.target === id);
    const media = async (who: string, file: string, expected: number, range?: string) => {
      const res = await raw(who, "media/" + file, undefined, range);
      assert.equal(res.status, expected, who + " file access");
      return Buffer.from(await res.arrayBuffer());
    };
    await call("teacher", "publish", { ...post, collect: { deadline: "2020-01-01T15:00:00+08:00" } });
    const t0 = await board("teacher");
    assert.equal(t0.rows.length, 4);
    assert.equal(t0.rows.filter((r) => r.state === "unbound").length, 1);
    assert.equal(t0.reviewers.length, 1);
    await bind(unlinked, f.parent);
    const a0 = await board("a"),
      b0 = await board("b");
    assert.equal(a0.rows.length, 2);
    assert.equal(b0.rows.length, 2);
    assert.equal(a0.work, undefined);
    assert.equal(a0.reviewers.length, 0);
    const slot = a0.rows.find((r) => !b0.rows.some((b) => b.slot === r.slot))!.slot;
    const shared = a0.rows.find((r) => r.slot !== slot)!.slot;
    await board("b", { slot }, 404);
    await board("peer", {}, 403);
    await board("admin", {}, 403);
    await board("other", {}, 404);
    await board("a", { slot, scope: scopes.teacher }, 409);
    const upload = async (who: string, key: string, version = 0) => {
      const data = await board(who, { slot: key, op: "file", mime: "image/png", size: png.length, version });
      assert.ok(data.fileId);
      return data.fileId;
    };
    await call("a", "upload", { scope: scopes.a, classRef, mime: "image/png", size: png.length }, 403);
    const image = await upload("a", slot);
    const piece = "media/" + image + "/parts/0";
    const send = {
      op: "submit",
      slot,
      version: 0,
      files: [image],
      message: "模拟数据私密留言",
      authorized: true,
      ...confirm(),
    };
    await board("a", send, 409);
    await call("b", piece, png, 403);
    await call("a", "media/" + randomUUID() + "/parts/0", png, 403);
    const assignment = { tenantId, campusId, classRef, membershipId: f.teacherMember };
    await db.membershipClass.deleteMany({ where: assignment });
    assert.equal("paused" in (await board("a", { slot })), true);
    await board("a", { slot, op: "file", mime: "image/png", size: png.length, version: 0 }, 409);
    await call("a", piece, png, 403);
    await db.membershipClass.create({ data: assignment });
    await call("a", piece, png);
    await call("a", piece, png);
    await media("teacher", image, 404);
    assert.equal((await board("a", { slot })).work!.uploads.length, 1);
    await board("a", { ...send, slot: shared }, 409);
    const first = await board("a", send);
    assert.equal(first.work!.history[0]!.late, true);
    assert.equal(first.work!.history[0]!.turn, 1);
    assert.equal((await board("a", send)).work!.history.length, 1);
    await board("a", { ...send, ...confirm() }, 409);
    await media("wrong", image, 403);
    await media("admin", image, 404);
    await media("other", image, 404);
    await media("peer", image, 404);
    await media("b", image, 404);
    assert.deepEqual(await media("teacher", image, 206, "bytes=2-12"), png.subarray(2, 13));
    assert.equal((await inbox("teacher")).filter((m) => m.title.includes("交回")).length, 1);
    assert.equal((await inbox("peer")).filter((m) => m.title.includes("交回")).length, 0);
    await call("teacher", "remove", { scope: scopes.teacher, id, kind: "homework", version: 1 }, 409);
    await call("teacher", "publish", { ...post, version: 1, expectedRecipients: undefined }, 409);
    const current = (value: HomeworkBoard) => value.rows.find((row) => row.slot === slot)!;
    const version = (value: HomeworkBoard) => current(value).version;
    const editing = await board("teacher", { slot, op: "begin", version: version(first) });
    await board("a", { ...send, version: version(editing), ...confirm() }, 409);
    const review: Feedback = {
      outcome: "revise",
      comment: "模拟数据私密批注",
      marks: [
        {
          file: image,
          kind: "ink",
          color: "#087a45",
          width: 4,
          points: [
            [0, 0],
            [500, 400],
          ],
        },
      ],
      deadline: "2099-01-01T18:00:00+08:00",
    };
    const save = { slot, op: "save", review, version: version(editing) };
    await board(
      "teacher",
      { ...save, review: { ...review, marks: [{ kind: "time", file: image, second: 0, text: "模拟评语" }] } },
      400,
    );
    const saved = await board("teacher", save);
    await board("teacher", save, 409);
    assert.deepEqual((await board("teacher", { slot })).work!.draft, review);
    assert.doesNotMatch(JSON.stringify(await board("a", { slot })), /私密批注/);
    const publish = { slot, op: "grade", review, version: version(saved), ...confirm() };
    const graded = await board("teacher", publish);
    await board("teacher", publish);
    assert.equal(current(graded).state, "revise");
    await board("teacher", { op: "close", version: graded.version, ...confirm() }, 409);
    const m = (await inbox("a")).filter((m) => m.title.includes("订正"));
    assert.equal(m.length, 1);
    assert.equal((await inbox("b")).filter((m) => m.title.includes("订正")).length, 0);
    const family = await board("a", { slot });
    assert.equal(current(family).event, m[0]!.id);
    assert.deepEqual(family.work!.history[0]!.review, review);
    const seen = await board("a", { op: "seen", slot, version: version(family) });
    assert.equal(current(seen).read, true);
    const second = await board("a", { ...send, version: version(family), ...confirm() });
    assert.equal(second.work!.history.length, 2);
    assert.equal(second.work!.history[0]!.review, null);
    assert.deepEqual(second.work!.history[1]!.review, review);
    const replaced = await board("a", { ...send, version: version(second), ...confirm() });
    assert.equal(replaced.work!.history[0]!.late, false);
    assert.equal(replaced.work!.due, review.deadline);
    assert.ok((await inbox("teacher")).some((m) => m.title.includes("再次交回")));
    const again = await board("teacher", { slot, op: "begin", version: version(replaced) });
    const completed = await board("teacher", {
      ...publish,
      review: { ...review, outcome: "done", deadline: null },
      version: version(again),
      ...confirm(),
    });
    assert.equal(current(completed).state, "done");
    const withdrawn = await board("teacher", {
      slot,
      op: "withdraw",
      reason: "模拟数据重新核对",
      version: version(completed),
      ...confirm(),
    });
    assert.equal((await board("a", { slot })).work!.history[0]!.review, null);
    assert.equal((await inbox("a")).filter((m) => m.title.includes("已完成")).length, 0);
    const corrected = await board("teacher", {
      ...publish,
      review: { outcome: "done", comment: "更正后的模拟意见", deadline: null, marks: [] },
      version: version(withdrawn),
      ...confirm(),
    });
    assert.equal(corrected.work!.history[0]!.corrected, true);
    assert.equal((await inbox("a")).filter((m) => m.title.includes("更正")).length, 1);
    const spare = await upload("b", shared);
    await call("b", "media/" + spare + "/parts/0", png);
    await media("a", spare, 404);
    const common = await upload("a", shared);
    await call("a", "media/" + common + "/parts/0", png);
    const race = await Promise.all(
      [
        ["a", common],
        ["b", spare],
      ].map(async ([who, file]) => {
        const r = await raw(who!, "review", {
          ...send,
          scope: scopes[who!],
          id,
          slot: shared,
          files: [file],
          ...confirm(),
        });
        await r.text();
        return r.status;
      }),
    );
    assert.deepEqual(race.sort(), [200, 409]);
    assert.ok((await inbox("teacher")).some((m) => m.title.includes("家长已交回")));
    const queue = await call("teacher", "feed", { kind: "homework", reviewList: "pending" });
    assert.equal(queue.records[0]!.collection!.waiting, 1);
    assert.equal(queue.records[0]!.collection!.total, 3);
    const note = await board("teacher", {
      op: "supplement",
      version: t0.version,
      text: "模拟补充说明",
      ...confirm(),
    });
    assert.deepEqual((await board("a")).notices, ["模拟补充说明"]);
    const closed = await board("teacher", { op: "close", version: note.version, ...confirm() });
    await board("a", { ...send, slot: shared, version: 1, ...confirm() }, 409);
    const closedEdit = await board("teacher", { op: "begin", slot: shared, version: 1 });
    const closedVersion = closedEdit.rows.find((r) => r.slot === shared)!.version;
    await board(
      "teacher",
      { ...publish, ...confirm(), slot: shared, review: { ...review, marks: [] }, version: closedVersion },
      409,
    );
    await board("teacher", {
      ...publish,
      ...confirm(),
      slot: shared,
      review: { ...review, marks: [], deadline: null, outcome: "done" },
      version: closedVersion,
    });
    await db.guardianRelationship.updateMany({
      where: { tenantId, campusId, id: siblingBinding },
      data: { status: "RELEASED", releasedAt: new Date() },
    });
    await bind(sibling, f.parent);
    await board("a", { slot: shared }, 404);
    assert.equal((await board("b", { slot: shared })).work!.history[0]!.review!.outcome, "done");
    await call("teacher", "review", {
      id,
      scope: scopes.teacher,
      op: "handoff",
      version: closed.version,
      reviewer: t0.reviewers[0]!.key,
      ...confirm(),
    });
    await media("teacher", image, 404);
    await media("peer", image, 200);
    await board("teacher", {}, 403);
    await db.$executeRaw`UPDATE students SET class_ref='虚构二班' WHERE tenant_id=${tenantId}::uuid AND campus_id=${campusId}::uuid AND id=${f.student}::uuid`;
    await media("a", image, 404);
    await media("peer", image, 404);
    await board("a", { slot }, 404);
    assert.equal((await inbox("a")).filter((m) => m.title.includes("更正")).length, 0);
    assert.equal(current(await board("peer")).state, "exempt");
  },
);

test("private work rejects empty video tracks, inconsistent durations and offsets outside the video", () => {
  function int(value: number) {
    const b = Buffer.alloc(4);
    b.writeUInt32BE(value);
    return b;
  }
  const box = (type: string, ...body: Buffer[]) =>
    Buffer.concat([int(8 + body.reduce((n, b) => n + b.length, 0)), Buffer.from(type, "latin1"), ...body]);
  const header = (tag: string, ticks: number) =>
    box(tag, Buffer.alloc(12), int(1000), int(ticks), Buffer.alloc(tag === "mvhd" ? 80 : 4));
  const typ = box("ftyp", Buffer.from("isom"), int(0));
  const sample = Buffer.alloc(78);
  sample.writeUInt16BE(1, 6);
  sample.writeUInt16BE(320, 24);
  sample.writeUInt16BE(180, 26);
  const clip = (secs: number, offset: number, empty = false) =>
    Buffer.concat([
      typ,
      box("mdat", Buffer.from("synthetic")),
      box(
        "moov",
        header("mvhd", 3000),
        box(
          "trak",
          box(
            "mdia",
            header("mdhd", secs),
            box("hdlr", Buffer.alloc(8), Buffer.from("vide"), Buffer.alloc(12)),
            ...(empty
              ? []
              : [
                  box(
                    "minf",
                    box(
                      "stbl",
                      box("stsd", int(0), int(1), box("avc1", sample)),
                      box("stsz", int(0), int(9), int(1)),
                      box("stco", int(0), int(1), int(offset)),
                    ),
                  ),
                ]),
          ),
        ),
        box("udta", box("©xyz", Buffer.from("mock location"))),
      ),
    ]);
  assert.throws(() => inspectWorkFile("video/mp4", clip(3000, 24, true)));
  assert.throws(() => inspectWorkFile("video/mp4", clip(61000, 24)));
  assert.throws(() => inspectWorkFile("video/mp4", clip(3000, 0)));
  const input = clip(3000, 24);
  assert.equal(inspectWorkFile("video/mp4", input), 3);
  assert.equal(input.includes("mock location"), false);
  assert.ok(input.includes("synthetic"));
});
