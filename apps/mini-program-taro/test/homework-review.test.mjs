import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { publicationClient } from "../src/trail/publication.ts";
import { checkSelection, reorder, sendItem, mergeFiles } from "../src/trail/review-files.ts";
import { CAMPUS_FILE_PART_BYTES as part } from "../../../packages/contracts/src/campus-files.ts";

const scope = "a".repeat(32),
  id = randomUUID(),
  slot = randomUUID();
const base = { scope, id, slot, version: 2 };
const photo = () => ({ id: randomUUID(), type: "image", size: 1234, seconds: 0 });
const video = (seconds = 60) => ({ ...photo(), type: "video", seconds });
test("homework review goes through the class client only for homework, not for the class journal", async () => {
  const call = (kind) =>
    publicationClient(async (path, body) => {
      assert.equal(path, "/growth-trail/review");
      assert.deepEqual(body, { scope, id, op: "board" });
      return {
        id,
        scope,
        version: 2,
        closed: false,
        deadline: null,
        role: "parent",
        rows: [],
        reviewers: [],
        notices: [],
      };
    }, kind);
  assert.equal((await call("homework")("review", { id, scope, op: "board" })).id, id);
  await assert.rejects(() => call("trail")("review", { id, scope, op: "board" }));
});
test("photo/video caps, order, restored uploads and corrections", () => {
  const files = Array.from({ length: 9 }, photo),
    movie = video(),
    a = files[0],
    b = files[1];
  assert.equal(checkSelection([...files, movie]), "");
  assert.match(checkSelection([...files, photo()]), /9/);
  assert.match(checkSelection([movie, video()]), /1/);
  assert.match(checkSelection([video(60.1)]), /60/);
  assert.match(checkSelection([video(0)]), /时长/);
  assert.match(checkSelection([{ ...a, size: 50 * 1024 * 1024 }, b]), /50/);
  assert.deepEqual(reorder([a, b], 0, 1), [b, a]);
  assert.deepEqual(mergeFiles([b, a], [a, movie]), [b, a, movie]);
});
test("retry preserves acknowledged chunks and only uses this version's file", async () => {
  const file = randomUUID(),
    target = { ...base, op: "file", size: part + 1, mime: "image/jpeg" };
  const item = {
    ...photo(),
    size: part + 1,
    id: "",
    source: { path: "test", mime: "image/jpeg", size: part + 1 },
    offset: 0,
  };
  const log = [];
  const allocate = async (q) => {
    assert.deepEqual(q, target);
    log.push("allocate");
    return { fileId: file, work: { slot }, rows: [{ slot, version: 2 }] };
  };
  let fail = true;
  const send = async (id, i, bytes) => {
    assert.equal(id, file);
    log.push(i);
    if (i === 1 && fail) throw { statusCode: 429 };
    return { received: i * part + bytes.byteLength };
  };
  const upload = () =>
    sendItem(
      item,
      base,
      allocate,
      (_, offset, size) => Promise.resolve(new ArrayBuffer(size)),
      send,
      () => true,
      () => {},
    );
  await assert.rejects(upload);
  assert.equal(item.offset, part);
  fail = false;
  await upload();
  assert.equal(item.offset, part + 1);
  assert.deepEqual(log, ["allocate", 0, 1, 1]);
});

test("send the upright in-memory image, never open the album original again, release bytes after acknowledgement", async () => {
  const encoded = new Uint8Array([1, 3, 5, 7]);
  const item = {
    ...photo(),
    id: "",
    size: 4,
    source: {
      path: "album-original",
      mime: "image/jpeg",
      size: 4,
      bytes: async (i, n) => encoded.slice(i, i + n).buffer,
    },
  };
  const fid = randomUUID();
  const go = (send) =>
    sendItem(
      item,
      base,
      async () => ({ fileId: fid, work: { slot }, rows: [{ slot, version: 2 }] }),
      () => assert.fail("album original must not be read"),
      send,
      () => true,
      () => {},
    );
  await assert.rejects(
    go(async () => {
      throw Error("retry");
    }),
    /retry/,
  );
  assert.ok(item.source.bytes);
  await go(async (f, i, b) => {
    assert.equal(f, fid);
    assert.equal(i, 0);
    assert.deepEqual(new Uint8Array(b), encoded);
    return { received: 4 };
  });
  assert.equal(item.source.bytes, undefined);
  assert.equal(item.source.path, "album-original");
});
