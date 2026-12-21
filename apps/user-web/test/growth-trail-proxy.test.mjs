/* global Request, Response, Headers */
import { URL } from "node:url";
import { TextDecoder } from "node:util";
import test from "node:test";
import assert from "node:assert/strict";
import { forwardTrail } from "../src/app/api-local/growth-trail-proxy.ts";

const host = "web.example.invalid",
  origin = "https://" + host,
  api = new URL("http://127.0.0.1:19915");
const id = "ee277ec6-9d95-4906-b09b-be4d4522513c",
  file = "media/" + id;
const request = (path, method = "POST", headers = {}, body = "{}") => {
  const r = new Request(origin + "/api-local/growth-trail/" + path, {
    method,
    headers: {
      host,
      origin,
      "content-type": "application/json",
      cookie: "student_care_session=" + "a".repeat(43) + "; student_care_campus_v2=" + id,
      ...headers,
    },
    ...(method === "POST" ? { body } : {}),
  });
  return forwardTrail(r, ["growth-trail", ...path.split("/")], api);
};
test("journal proxy rejects stale, forged, external and oversized commands before network access", async (t) => {
  const old = globalThis.fetch;
  t.after(() => (globalThis.fetch = old));
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return new Response(null, { status: 500 });
  };
  for (const [path, method, headers, body, expected] of [
    ["feed", "POST", { cookie: "" }, "{}", 401],
    ["feed", "POST", { "x-campus-id": id }, "{}", 400],
    ["publish", "POST", { origin: "https://elsewhere.invalid" }, "{}", 403],
    ["feed", "POST", {}, '{"role":"staff"}', 400],
    ["feed", "POST", {}, " ".repeat(65537), 413],
    [file + "/parts/00", "POST", { "content-type": "application/octet-stream" }, "x", 404],
    [
      file + "/parts/1",
      "POST",
      { "content-type": "application/octet-stream" },
      new Uint8Array(524289),
      413,
    ],
    [file, "GET", { range: "bytes=0-3,8-12" }, "", 416],
    [file, "GET", { "sec-fetch-site": "cross-site" }, "", 403],
    ["another-route", "POST", {}, "{}", 404],
  ])
    assert.equal((await request(path, method, headers, body)).status, expected, path);
  assert.equal(calls, 0);
});
test("authenticated media preserves seek ranges, never forwards cookies, and disallows arbitrary formats", async (t) => {
  const old = globalThis.fetch;
  t.after(() => (globalThis.fetch = old));
  let mime = "video/mp4",
    captured;
  globalThis.fetch = async (url, options) => {
    captured = { url: url.toString(), headers: new Headers(options.headers) };
    return new Response(new Uint8Array([1, 2]), {
      status: 206,
      headers: {
        "content-type": mime,
        "content-range": "bytes 3-4/9",
        "content-length": "2",
        "set-cookie": "no=1",
      },
    });
  };
  const res = await request(file, "GET", { range: "bytes=3-4" });
  assert.equal(res.status, 206);
  assert.equal(res.headers.get("content-range"), "bytes 3-4/9");
  assert.match(res.headers.get("cache-control"), /no-store/);
  assert.equal(res.headers.has("set-cookie"), false);
  assert.deepEqual([...new Uint8Array(await res.arrayBuffer())], [1, 2]);
  assert.equal(captured.url, api.origin + "/growth-trail/" + file);
  assert.equal(captured.headers.get("range"), "bytes=3-4");
  assert.equal(captured.headers.get("x-campus-selection"), id);
  assert.equal(captured.headers.has("authorization"), true);
  assert.equal(captured.headers.has("cookie"), false);
  mime = "text/html";
  assert.equal((await request(file, "GET")).status, 502);
});
test("bounded upload and JSON use distinct types and filter malformed responses", async (t) => {
  const old = globalThis.fetch;
  t.after(() => (globalThis.fetch = old));
  let sent;
  globalThis.fetch = async (_url, opts) => {
    sent = opts;
    return Response.json({ data: { received: 7 } });
  };
  assert.equal(
    (
      await request(
        file + "/parts/0",
        "POST",
        { "content-type": "application/octet-stream" },
        "1234567",
      )
    ).status,
    200,
  );
  assert.equal(new Headers(sent.headers).get("content-type"), "application/octet-stream");
  assert.equal((await request("feed")).status, 502);
  globalThis.fetch = async () =>
    Response.json({ error: { code: "MEDIA_UNAVAILABLE", private: "hidden" } }, { status: 409 });
  const res = await request("feed");
  assert.equal(res.status, 409);
  assert.deepEqual(await res.json(), { error: { code: "MEDIA_UNAVAILABLE" } });
});

test("trail notifications use the selected campus and reject malformed message data", async (t) => {
  const old = globalThis.fetch;
  t.after(() => (globalThis.fetch = old));
  const scope = "1".repeat(32);
  const query = { inbox: true, offset: 10, scope };
  const message = {
    id, className: "模拟数据·星星班", day: "2026-12-15", at: "2026-12-15T02:30:00.000Z",
    kind: "publish", count: 1, mine: false,
  };
  const data = { role: "parent", scope, classes: [], records: [], notifications: [message], more: false };
  let calls = 0;
  globalThis.fetch = async (url, options) => {
    calls++;
    assert.equal(url.href, api.origin + "/growth-trail/feed");
    assert.deepEqual(JSON.parse(new TextDecoder().decode(options.body)), query);
    assert.equal(options.headers.get("x-campus-selection"), id);
    assert.equal(options.headers.has("cookie"), false);
    return Response.json({data});
  };
  const inbox = (body = query) => request("feed", "POST", {}, JSON.stringify(body));
  assert.equal((await inbox({ ...query, role: "staff" })).status, 400);
  assert.equal((await inbox({ ...query, campusId: id })).status, 400);
  assert.equal(calls, 0);
  const result = await inbox();
  assert.equal(result.status, 200);
  assert.deepEqual((await result.json()).data, data);
  assert.match(result.headers.get("cache-control"), /private, no-store/);
  message.id = "not-a-note";
  assert.equal((await inbox()).status, 502);
  assert.equal(calls, 2);
});

test("management gateway permits read operations only and rejects cross-role feed data", async (t) => {
  const old = globalThis.fetch;
  t.after(() => (globalThis.fetch = old));
  let calls = 0,
    role = "admin";
  globalThis.fetch = async () => {
    calls++;
    return Response.json({
      data: { role, scope: "1".repeat(32), classes: [], records: [], more: false },
    });
  };
  const admin = (action, body = {}) =>
    forwardTrail(
      new Request(origin + "/api/admin/growth-trail/" + action, {
        method: "POST",
        headers: {
          host,
          origin,
          "content-type": "application/json",
          cookie: "student_care_admin_session=" + "x".repeat(43),
        },
        body: JSON.stringify(body),
      }),
      ["growth-trail", action],
      api,
      true,
    );
  for (const action of [
    "publish",
    "like",
    "comment",
    "remove",
    "report",
    "edit-comment",
    "remove-comment",
    "upload",
    "discard",
  ])
    assert.equal((await admin(action)).status, 404);
  assert.equal(calls, 0);
  assert.equal((await admin("feed")).status, 200);
  role = "parent";
  assert.equal((await admin("feed")).status, 403);
});
