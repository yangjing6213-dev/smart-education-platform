import assert from "node:assert/strict";
import test from "node:test";
import { forwardWebsiteCommunity } from "../../../packages/brand-assets/website-community-proxy.ts";
const base = "http://127.0.0.1:19000",
  token = "x".repeat(43),
  id = "00000000-0000-4000-8000-000000000001";
const identity = (role) => ({
  data: {
    actor_id: id,
    display_name: "示例验证账号",
    memberships: [
      {
        status: "ACTIVE",
        capabilities:
          role === "admin"
            ? ["memberships:manage"]
            : role === "parent"
              ? ["binding:read"]
              : ["care:write"],
      },
    ],
  },
});
const options = { origin: base, publicOrigin: base, publicRef: "verified-public-campus" };
const json = (data) =>
  new Response(JSON.stringify(data), { headers: { "content-type": "application/json" } });
const request = (path, method = "GET", body, headers = {}) =>
  new Request("https://site.example.invalid" + path, {
    method,
    headers: {
      host: "site.example.invalid",
      cookie: "student_care_session=" + token,
      origin: "https://site.example.invalid",
      ...headers,
    },
    ...(body ? { body } : {}),
  });
test("cross-role and cross-origin community requests never reach business endpoints", async (t) => {
  const old = globalThis.fetch;
  t.after(() => (globalThis.fetch = old));
  const seen = [];
  globalThis.fetch = async (url) => {
    seen.push(new URL(url).pathname);
    return json(identity("staff"));
  };
  const result = await forwardWebsiteCommunity(
    request("/api/admin/community"),
    ["community"],
    options,
    true,
  );
  assert.equal(result.status, 403);
  assert.deepEqual(seen, ["/me"]);
  seen.length = 0;
  assert.equal(
    (
      await forwardWebsiteCommunity(
        request("/api/admin/community/teachers/" + id, "POST", "{}", {
          origin: "https://other.example.invalid",
          "content-type": "application/json",
        }),
        ["community", "teachers", id],
        options,
        true,
      )
    ).status,
    403,
  );
  assert.deepEqual(seen, []);
});
test("public projection uses the configured public ref and never reveals authors or internal fields", async (t) => {
  const old = globalThis.fetch;
  t.after(() => (globalThis.fetch = old));
  globalThis.fetch = async (url) => {
    assert.equal(new URL(url).searchParams.get("public_ref"), options.publicRef);
    return json({
      data: {
        teachers: [],
        reviews: [
          {
            id,
            body: "示例服务安排清楚。",
            rating: 5,
            author_id: "private",
            review_note: "private",
          },
        ],
      },
    });
  };
  const response = await forwardWebsiteCommunity(
    request("/api-local/public/community"),
    ["public", "community"],
    options,
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    data: { teachers: [], reviews: [{ id, body: "示例服务安排清楚。", rating: 5, alias: "家长" }] },
  });
  assert.equal(
    (
      await forwardWebsiteCommunity(
        request("/api-local/public/community?tenant_id=x"),
        ["public", "community"],
        options,
      )
    ).status,
    400,
  );
});
test("image request body is bounded after identity verification and before upload", async (t) => {
  const old = globalThis.fetch;
  t.after(() => (globalThis.fetch = old));
  let uploads = 0;
  globalThis.fetch = async (url) =>
    new URL(url).pathname === "/me"
      ? json(identity("admin"))
      : (uploads++, json({ data: { saved: true } }));
  const response = await forwardWebsiteCommunity(
    request("/api/admin/community/teachers/" + id + "/photo", "POST", new Uint8Array(3145729), {
      "content-type": "image/png",
      "x-record-version": "1",
    }),
    ["community", "teachers", id, "photo"],
    options,
    true,
  );
  assert.equal(response.status, 413);
  assert.equal(uploads, 0);
});
test("expired admin sessions clear both session formats and campus selection cookies", async (t) => {
  const old = globalThis.fetch;
  t.after(() => (globalThis.fetch = old));
  globalThis.fetch = async () => new Response("{}", { status: 401 });
  const response = await forwardWebsiteCommunity(
    request("/api/admin/community"),
    ["community"],
    options,
    true,
  );
  assert.equal(response.status, 401);
  const cookies = response.headers.getSetCookie();
  assert.deepEqual(cookies.map((cookie) => cookie.split("=")[0]), [
    "student_care_session", "student_care_local_session", "student_care_admin_session",
    "student_care_campus", "student_care_campus_v2",
  ]);
  assert.ok(cookies.every((c) => c.includes("Max-Age=0")));
});

test("same-origin saves work behind the existing site proxy without trusting forwarded host claims", async (t) => {
  const old = globalThis.fetch;
  t.after(() => (globalThis.fetch = old));
  const seen = [];
  globalThis.fetch = async (url) => {
    const path = new URL(url).pathname;
    seen.push(path);
    return path === "/me"
      ? json(identity("admin"))
      : new Response(JSON.stringify({ data: { saved: true } }), {
          status: 201,
          headers: { "content-type": "application/json" },
        });
  };
  const make = (host, origin) =>
    new Request("http://127.0.0.1:18352/api/admin/community/teachers/" + id, {
      method: "POST",
      headers: {
        host,
        origin,
        cookie: "student_care_session=" + token,
        "content-type": "application/json",
        "x-forwarded-host": "attacker.invalid",
      },
      body: "{}",
    });
  assert.equal(
    (
      await forwardWebsiteCommunity(
        make("site.example.invalid", "http://site.example.invalid"),
        ["community", "teachers", id],
        options,
        true,
      )
    ).status,
    201,
  );
  assert.deepEqual(seen, ["/me", "/admin/community/teachers/" + id]);
  seen.length = 0;
  assert.equal(
    (
      await forwardWebsiteCommunity(
        make("site.example.invalid", "http://attacker.invalid"),
        ["community", "teachers", id],
        options,
        true,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await forwardWebsiteCommunity(
        make("site.example.invalid", "http://site.example.invalid.evil.invalid"),
        ["community", "teachers", id],
        options,
        true,
      )
    ).status,
    403,
  );
  assert.deepEqual(seen, []);
});

test("retired parent community routes return 404 without reaching the backend", async (t) => {
  const original = globalThis.fetch;
  let forwarded = 0;
  globalThis.fetch = async () => {
    forwarded++;
    return json(identity("parent"));
  };
  t.after(() => (globalThis.fetch = original));
  for (const [method, tail] of [["GET", []], ["POST", ["reviews", id]], ["POST", ["reviews", id, "withdraw"]]]) {
    const parts = ["parent", "community", ...tail];
    const response = await forwardWebsiteCommunity(
      request("/api-local/" + parts.join("/"), method, method === "POST" ? "{}" : undefined),
      parts,
      options,
    );
    assert.equal(response?.status, 404);
    assert.match(response.headers.get("cache-control"), /no-store/);
  }
  assert.equal(forwarded, 0);
});
