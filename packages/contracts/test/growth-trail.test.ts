import test from "node:test";
import assert from "node:assert/strict";
import { resolveWebsiteIdentity } from "../src/website-role.ts";

test("operational inbox uses the feed route without changing old or class-filtered journal queries", () => {
  const page = {inbox: "operations", offset: 50};
  assert.deepEqual(parseTrailCommand("feed", page), {action:"feed", body:page});
  assert.equal(parseTrailCommand("feed", {...page, kind:"homework"}), null);
  assert.equal(parseTrailCommand("feed", {...page, classRef:"模拟班"}), null);
  assert.equal(parseTrailCommand("feed", {...page, tenantId:"forged"}), null);
});

test("only the school inbox can request its verified campus; the legacy response stays valid", async () => {
  const legacy = {role:"parent", scope, classes:[], records:[], more:false, messages:[]};
  const request = {inbox:"operations" as const, includeCampus:true as const};
  assert.ok(parseTrailCommand("feed",request));
  assert.equal(parseTrailCommand("feed",{includeCampus:true}),null);
  assert.equal(parseTrailCommand("feed",{inbox:true,includeCampus:true}),null);
  assert.equal(parseTrailCommand("feed",{...request,campusId:id}),null);
  assert.deepEqual(await trailClient(async()=>legacy)("feed",{inbox:"operations"}),legacy);
  assert.equal((await trailClient(async()=>({...legacy,campusId:id}))("feed",request)).campusId,id);
  await assert.rejects(trailClient(async()=>legacy)("feed",request));
  await assert.rejects(trailClient(async()=>({...legacy,campusId:"invalid"}))("feed",request));
  await assert.rejects(trailClient(async()=>({...legacy,campusId:id,otherAccount:id}))("feed",request));
});
test("teacher and parent growth journals are offered only to the corresponding care role", () => {
  const links = (...capabilities: string[]) =>
    resolveWebsiteIdentity({
      actor_id: "20bc72b1-e1ae-41ed-aea1-582cf2c467c0",
      display_name: "模拟数据",
      memberships: [{ status: "ACTIVE", capabilities }],
    })
      ?.services.filter((s) => s.label === "今日成长轨迹")
      .map((s) => s.href);
  assert.deepEqual(links("care:write", "care:read"), ["/web/staff/growth-trail"]);
  assert.deepEqual(links("care:read"), ["/web/parent/growth-trail"]);
  assert.deepEqual(links("memberships:manage", "care:read"), []);
  assert.deepEqual(links("binding:read"), []);
});

import {
  parseTrailCommand,
  trailDayLabel,
  trailMediaType,
  trailShareUrl,
  trailToday,
  trailVisibleText,
} from "../src/growth-trail.ts";
import { isTrailInbox, trailNotificationLabel } from "../src/growth-trail-inbox.ts";
import { encodeTrailLinkQr } from "../src/credential-qr.ts";
import { TrailBoard, trailClient, uploadTrailFile } from "../src/growth-trail-client.ts";

const id = "20bc72b1-e1ae-41ed-aea1-582cf2c467c0",
  scope = "a".repeat(32);
const post = {
  id,
  scope,
  version: 0,
  confirmed: true,
  classRef: "模拟一班",
  day: "2026-12-15",
  content: [
    {
      type: "text",
      text: "🎀 生活养成",
      size: 22,
      bold: true,
      color: "#176540",
      background: "#fff7b3",
    },
    { type: "divider" },
    { type: "text", text: "一起进步" },
  ],
};
test("local day crosses Beijing midnight and does not move the day chosen in the editor", () => {
  assert.equal(trailToday(new Date("2026-12-14T16:01:00Z")), "2026-12-15");
  assert.equal(trailDayLabel("2026-12-15"), "2026年12月15日  星期二");
  assert.equal(trailDayLabel("2026-02-29"), "");
});
test("a publication has an exact class, real date, explicit confirmation, and typed, non-executable blocks", () => {
  const valid = parseTrailCommand("publish", post);
  assert.ok(valid && valid.action === "publish");
  assert.equal(trailVisibleText(valid.body.content), "🎀 生活养成 一起进步");
  for (const change of [
    { confirmed: false },
    { day: "2026-02-29" },
    { classRef: "" },
    { tenant_id: id },
    { content: [{ type: "text", text: "   " }, { type: "divider" }] },
    { content: [{ type: "text", text: "x", color: "url(//example.invalid)" }] },
    { content: [{ type: "text", text: "x", onclick: "alert()" }] },
    { content: [{ type: "image", id }] },
    { content: [{ type: "image", id, src: "https://example.invalid" }], mediaAuthorized: true },
    { content: [{ type: "video", id: "../x" }], mediaAuthorized: true },
  ])
    assert.equal(parseTrailCommand("publish", { ...post, ...change }), null);
  assert.ok(
    parseTrailCommand("publish", {
      ...post,
      content: [{ type: "video", id }],
      mediaAuthorized: true,
    }),
  );
  for (const action of [
    "comment",
    "like",
    "edit-comment",
    "remove-comment",
    "remove",
    "upload",
    "discard",
    "report",
    "detail",
  ]) {
    assert.equal(parseTrailCommand(action, { scope, id, actor_id: id }), null);
  }
  assert.equal(parseTrailCommand("comment", { scope, id, commentId: id, text: "  " }), null);
  assert.equal(parseTrailCommand("feed", { scope, offset: -1 }), null);
  assert.equal(parseTrailCommand("feed", { role: "admin" }), null);
});
test("inbox is opt-in and separate from list filters and identity", async () => {
  assert.ok(parseTrailCommand("feed", { inbox: true, scope, offset: 10 }));
  for (const body of [
    { inbox: "true" },
    { inbox: false },
    { inbox: true, classRef: "模拟一班" },
    { inbox: true, member: id },
  ])
    assert.equal(parseTrailCommand("feed", body), null);
  const regular = { role: "parent", scope, classes: [], records: [], more: false };
  await assert.rejects(trailClient(async () => regular)("feed", { inbox: true }));
});

test("inbox validation rejects incorrect roles, invalid counts and private fields", async () => {
  const publication = {
    id,
    className: "模拟一班",
    day: post.day,
    at: new Date().toISOString(),
    kind: "publish",
    count: 1,
    mine: false,
  };
  const page = {
    role: "parent",
    scope,
    classes: [],
    records: [],
    more: false,
    notifications: [publication],
  };
  assert.ok(isTrailInbox(page));
  assert.equal(
    (await trailClient(async () => page)("feed", { inbox: true })).notifications?.length,
    1,
  );
  await assert.rejects(trailClient(async () => page)("feed", {}));
  assert.ok(!isTrailInbox({ ...page, role: "admin" }));
  for (const bad of [
    { count: 0 },
    { kind: "like" },
    { mine: true },
    { id: "not-a-link" },
    { actor: id },
    { day: "2026-02-31" },
  ])
    assert.ok(!isTrailInbox({ ...page, notifications: [{ ...publication, ...bad }] }));
  const staff = {
    ...page,
    role: "staff",
    notifications: [{ ...publication, kind: "like", mine: true, count: 3 }],
  };
  assert.ok(isTrailInbox(staff));
  assert.equal(trailNotificationLabel(staff.notifications[0]!, staff.role), "你的笔记收到 3 个赞");
});

test("share QR carries only an authenticated landing link and is separate from pickup credentials", () => {
  const link = trailShareUrl(id);
  assert.equal(link, "https://www.enhe-tongxin.com/web/growth-trail#" + id);
  const qr = encodeTrailLinkQr(link);
  assert.equal(qr.length, 45);
  assert.ok(qr.slice(0, 4).every((row) => row.every((cell) => !cell)));
  assert.throws(() => encodeTrailLinkQr("https://example.invalid/#" + id));
  assert.throws(() => trailShareUrl(id + "?token=secret"));
});
test("large media is sent in bounded segments, interrupted part retries instead of restarting, unsupported types stop", async () => {
  assert.equal(trailMediaType("video/quicktime", ""), "video/quicktime");
  assert.equal(trailMediaType("", "a.JPG"), "image/jpeg");
  assert.equal(trailMediaType("text/html", "a.jpg"), null);
  assert.equal(trailMediaType("image/svg+xml", "a.svg"), null);
  assert.ok(
    parseTrailCommand("upload", {
      scope,
      classRef: "模拟一班",
      size: 6 * 1024 ** 3,
      mime: "video/mp4",
    }),
  );
  const indexes: number[] = [],
    progress: number[] = [];
  const size = 1048579;
  await uploadTrailFile(
    size,
    async (_start, length) => new ArrayBuffer(length),
    async (index, data) => {
      indexes.push(index);
      if (index === 1 && indexes.length === 2) throw new Error("interrupted");
      return { received: index * 524288 + data.byteLength };
    },
    (p) => progress.push(p),
  );
  assert.deepEqual(indexes, [0, 1, 1, 2]);
  assert.equal(progress.at(-1), 100);
  assert.ok(progress.slice(0, -1).every((p) => p < 100));
  await assert.rejects(
    uploadTrailFile(
      20,
      async () => new ArrayBuffer(8),
      async () => ({ received: 20 }),
      () => {},
    ),
  );
});

test("background refresh preserves expanded pages, drops revoked data and never substitutes a different note for a revoked share", async () => {
  const key = (index: number) => id.slice(0, -6) + index.toString(16).padStart(6, "0");
  const date = "2026-12-15T00:00:00.000Z";
  const summary = (i: number) => ({
    id: key(i),
    day: post.day,
    version: 1,
    classRef: "模拟一班",
    className: "模拟一班",
    publishedAt: date,
    updatedAt: date,
    excerpt: "模拟摘要",
    mediaCount: 0,
    mine: false,
    liked: false,
    likeCount: 0,
    commentCount: 120,
    reported: false,
  });
  const pages = Array.from({ length: 27 }, (_, i) => summary(i));
  const rows = Array.from({ length: 120 }, (_, i) => ({
    id: key(100 + i),
    author: "家长 1",
    text: "模拟文字",
    version: 1,
    createdAt: date,
    replyTo: null,
    replyLabel: null,
    mine: false,
    deleted: false,
    liked: false,
    likeCount: 0,
    reported: false,
  }));
  let revoked = false,
    blocked = false,
    reads = 0;
  const client = trailClient(async (path, raw) => {
    const offset = (raw as { offset: number }).offset ?? 0;
    if (blocked) throw Object.assign(new Error("模拟解除绑定"), { statusCode: 403 });
    if (path.endsWith("/feed"))
      return {
        scope,
        role: "parent",
        classes: [{ ref: "模拟一班", name: "模拟一班" }],
        records: pages.slice(offset, offset + 20),
        more: offset + 20 < pages.length,
      };
    if (path.endsWith("/detail")) {
      ++reads;
      if (revoked && (raw as { id: string }).id === key(0))
        throw Object.assign(new Error("模拟撤回"), { statusCode: 404 });
      return {
        ...summary(0),
        id: (raw as { id: string }).id,
        content: post.content,
        comments: rows.slice(offset, offset + 50),
        moreComments: offset + 50 < rows.length,
      };
    }
    if (path.endsWith("/like")) throw { statusCode: 404 };
    return { id: key(0) };
  });
  const board = new TrailBoard(client, "parent", () => {});
  await board.start(key(0));
  await board.more();
  await board.moreComments();
  assert.equal(board.state.note?.comments.length, 100);
  assert.equal(board.state.feed?.records.length, 27);
  await board.refreshNote();
  assert.equal(board.state.note?.comments.length, 100);
  rows[10]!.text = "更新后的模拟内容";
  await board.sync();
  assert.equal(board.state.note?.comments.length, 100);
  assert.equal(board.state.note?.comments[10]?.text, "更新后的模拟内容");
  assert.equal(board.state.feed?.records.length, 27);
  await board.open(key(0));
  // A concurrent removal before the next offset must not skip a row or retain a deleted one.
  rows.splice(8, 1);
  pages.splice(7, 1);
  await board.moreComments();
  await board.more();
  assert.deepEqual(board.state.note?.comments.map((row) => row.id), rows.slice(0, 100).map((row) => row.id));
  assert.deepEqual(board.state.feed?.records.map((row) => row.id), pages.map((row) => row.id));
  const deleted = rows.shift()!;
  assert.equal(await board.interact("like", { commentId: deleted.id, liked: true }), false);
  assert.equal(board.state.note?.id, key(0));
  assert.ok(!board.state.note?.comments.some((c) => c.id === deleted.id));
  assert.match(board.state.error, /评论/);
  await board.open(key(0));
  reads = 0;
  await board.interact("comment", { commentId: key(600), text: "模拟新评论" });
  assert.ok(reads <= 2, "posting a comment must not request the entire thread");
  revoked = true;
  assert.equal(await board.open(key(0)), false);
  assert.equal(board.state.note, undefined);
  assert.ok(!board.state.feed?.records.some((r) => r.id === key(0)), "a revoked note must disappear immediately");
  pages.shift();
  await board.sync();
  assert.equal(board.state.note, undefined);
  assert.ok(!board.state.feed?.records.some((r) => r.id === key(0)));
  await board.sync();
  assert.equal(board.state.note, undefined);
  blocked = true;
  await board.sync();
  assert.equal(board.state.feed, undefined);
});

test("an acknowledged action survives a refresh outage, a rejected action does not, and double taps write once", async () => {
  let offline = false, rejectWrite = false, writes = 0, liked = false;
  const date = "2026-12-15T00:00:00.000Z";
  const board = new TrailBoard(trailClient(async (path, raw) => {
    const summary = {
      id, day: post.day, version: 1, classRef: post.classRef, className: post.classRef,
      publishedAt: date, updatedAt: date, excerpt: "模拟摘要", mediaCount: 0, mine: false,
      liked, likeCount: Number(liked), commentCount: 0, reported: false,
    };
    if (path.endsWith("/feed"))
      return { scope, role: "parent", classes: [], records: [summary], more: false };
    if (path.endsWith("/detail")) {
      if (offline) throw { statusCode: 503 };
      return { ...summary, content: post.content, comments: [], moreComments: false };
    }
    if (rejectWrite) throw { statusCode: 503 };
    writes++;
    if (path.endsWith("/like")) liked = (raw as { liked: boolean }).liked;
    return { id };
  }), "parent", () => {});
  await board.start(id);
  offline = true;
  const commentId = "31bc72b1-e1ae-41ed-aea1-582cf2c467c0";
  assert.equal(await board.interact("comment", { commentId, text: "模拟数据" }), true);
  assert.match(board.state.error, /已/);
  assert.deepEqual(await Promise.all([
    board.interact("like", { liked: true }),
    board.interact("like", { liked: true }),
  ]), [true, false]);
  assert.equal(writes, 2);
  assert.equal(board.state.note?.liked, true);
  assert.equal(board.state.feed?.records[0]?.likeCount, 1);
  offline = false;
  await board.sync();
  assert.equal(board.state.error, "");
  assert.equal(board.state.note?.likeCount, 1);
  rejectWrite = true;
  assert.equal(await board.interact("like", { liked: false }), false);
  assert.equal(board.state.note?.liked, true);
  assert.ok(board.state.error);
  board.close();
});

test("operation targets belong only to a valid homework record in this feed", async () => {
  const req = { inbox: "operations" as const };
  const message = { id: "a".repeat(32), at: new Date().toISOString(), title: "模拟数据", kind: "homework", target: id };
  const read = (row: object) => trailClient(async () => ({
    role: "parent", scope, classes: [], records: [], more: false, messages: [row],
  }))("feed", req);
  assert.deepEqual((await read(message)).messages, [message]);
  await assert.rejects(read({ ...message, target: "bad/path" }));
  await assert.rejects(read({ ...message, kind: "health" }));
  await assert.rejects(read({ ...message, otherAccount: id }));
  assert.ok(parseTrailCommand("feed", { scope, classRef: "模拟班", checkRecipients: true }));
  assert.equal(parseTrailCommand("feed", { ...req, scope, checkRecipients: true }), null);
  assert.equal(parseTrailCommand("feed", { checkRecipients: true, classRef: "模拟班" }), null);
});
