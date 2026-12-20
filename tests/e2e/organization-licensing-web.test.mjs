/* global Request, Response, URL, Headers, AbortController */
import assert from "node:assert/strict";
import test from "node:test";
import { websiteCampusHeaders } from "../../packages/contracts/src/website-campus.ts";

const a = "10000001-0000-4000-8000-000000000001";
const b = "10000002-0000-4000-8000-000000000002";
const cookieName = "student_care_org";
const sessionCookie = "student_care_session=" + "s".repeat(45);
const platformCookie = "student_care_platform_owner_session=" + "o".repeat(43);
const base = "http://127.0.0.1:4321";

test("existing business gateways send the chosen organization alongside its campus", () => {
  assert.deepEqual(websiteCampusHeaders(cookieName + "=" + a + "; student_care_campus_v2=" + b), {
    "x-campus-selection": b,
    "x-organization-selection": a,
  });
  assert.deepEqual(websiteCampusHeaders(cookieName + "=invalid"), {});
});

async function api() {
  return import("../../apps/user-web/src/app/organization/licensing-api.ts");
}
function request(path, data, cookie = sessionCookie, pinned) {
  const headers = new Headers({ cookie, host: "127.0.0.1:4321", origin: base });
  if (pinned) headers.set("x-organization-selection", pinned);
  if (data !== undefined) headers.set("content-type", "application/json");
  return new Request(base + "/api-local/licensing/" + path, {
    method: data === undefined ? "GET" : "POST",
    headers,
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  });
}

test("a form mounted in A stays bound to A and cannot become a B operation", async () => {
  const { scopeWebsiteRequest } = await api();
  const selected = scopeWebsiteRequest(
    request("brand", {}, sessionCookie + "; " + cookieName + "=" + b, a),
  );
  assert.equal(selected instanceof Response && selected.status, 409);
  const first = scopeWebsiteRequest(request("brand", {}, sessionCookie, a));
  assert.equal(websiteCampusHeaders(first.headers.get("cookie"))["x-organization-selection"], a);
});

test("first scoped requests retain their method, query, body and cancellation through a framework proxy", async () => {
  const { scopeWebsiteRequest } = await api();
  for (const method of ["GET", "POST"]) {
    const abort = new AbortController();
    const url = base + "/api-local/me?view=summary";
    const underlying = new Request(url, {
      method,
      signal: abort.signal,
      headers: {
        cookie: sessionCookie,
        "x-organization-selection": a,
        "content-type": "application/json",
      },
      ...(method === "POST" && { body: JSON.stringify({ intent: "synthetic-check" }) }),
    });
    const frameworkRequest = new Proxy(underlying, {
      get(target, key) {
        const value = Reflect.get(target, key, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const scoped = scopeWebsiteRequest(frameworkRequest);
    assert.ok(scoped instanceof Request);
    assert.equal(scoped.url, url);
    assert.equal(scoped.method, method);
    assert.equal(scoped.headers.get("cookie"), sessionCookie + "; " + cookieName + "=" + a);
    assert.equal(scoped.headers.get("content-type"), "application/json");
    if (method === "POST") assert.deepEqual(await scoped.json(), { intent: "synthetic-check" });
    else assert.equal(scoped.body, null);
    abort.abort();
    assert.equal(scoped.signal.aborted, true);
  }
});

test("ordinary member BFF refuses owner routes, and writes from another origin stop before transport", async () => {
  const { forwardLicensing } = await api();
  const never = () => {
    throw new Error("unexpected upstream request");
  };
  const path = ["licensing", "owner", "organizations"];
  assert.equal(
    (await forwardLicensing(request("owner/organizations"), path, new URL(base), false, never))
      .status,
    404,
  );
  const foreign = request("select", { organizationId: a });
  foreign.headers.set("origin", "https://example.invalid");
  assert.equal(
    (await forwardLicensing(foreign, ["licensing", "select"], new URL(base), false, never)).status,
    403,
  );
});

test("a restored organization requires a fresh login without clearing the current selection", async () => {
  const { forwardLicensing } = await api();
  const result = await forwardLicensing(
    request("select", { organizationId: b }, sessionCookie + "; " + cookieName + "=" + a),
    ["licensing", "select"],
    new URL(base),
    false,
    async () => Response.json({ error: { code: "ORGANIZATION_RELOGIN_REQUIRED", message: "private" } }, { status: 409 }),
  );
  assert.equal(result.status, 409);
  assert.equal(result.headers.get("set-cookie"), null);
  const { error } = await result.json();
  assert.equal(error.code, "ORGANIZATION_RELOGIN_REQUIRED");
  assert.match(error.message, /重新登录/u);
  assert.doesNotMatch(error.message, /private/u);
});

test("selection resets the old campus and stores only the organization verified by the backend", async () => {
  const { forwardLicensing } = await api();
  const mock = async (url, init) => {
    assert.equal(new URL(url).pathname, "/licensing/select");
    assert.equal(init.headers.get("authorization"), "Bearer " + "s".repeat(45));
    assert.deepEqual(JSON.parse(init.body), { organizationId: b });
    return Response.json({ data: { selectedId: b } });
  };
  const response = await forwardLicensing(
    request("select", { organizationId: b }),
    ["licensing", "select"],
    new URL(base),
    false,
    mock,
  );
  assert.equal(response.status, 200);
  assert.ok(
    response.headers
      .getSetCookie()
      .some((value) => value.startsWith(cookieName + "=" + b + ";") && value.includes("HttpOnly")),
  );
  assert.ok(
    response.headers
      .getSetCookie()
      .some((value) => value.startsWith("student_care_campus_v2=none;")),
  );
  const mismatch = await forwardLicensing(
    request("select", { organizationId: a }),
    ["licensing", "select"],
    new URL(base),
    false,
    async () => Response.json({ data: { selectedId: b } }),
  );
  assert.equal(mismatch.status, 502);
  assert.equal(mismatch.headers.getSetCookie().length, 0);
});

test("code and invitation queries expose only masked suffixes even if upstream adds private fields", async () => {
  const { forwardLicensing } = await api();
  const path = ["licensing", "owner", "organizations", a, "codes"];
  const rows = [
    {
      id: b,
      organizationId: a,
      code: "private-test",
      digest: "never",
      suffix: "AB12",
      kind: "ACTIVATE",
      status: "UNUSED",
      createdAt: new Date(0).toISOString(),
    },
  ];
  const response = await forwardLicensing(
    request(path.slice(1).join("/"), undefined, platformCookie),
    path,
    new URL(base),
    true,
    async () => Response.json({ data: rows }),
  );
  const result = await response.json();
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(result.data[0].suffix, "AB12");
  assert.equal(result.data[0].code, undefined);
  assert.equal(result.data[0].digest, undefined);
});

test("official Mini code previews preserve the validated PNG or JPEG format", async () => {
  const { forwardLicensing } = await api();
  const path = ["licensing", "owner", "organizations", a, "entry-code"];
  for (const [mimeType, imageBase64] of [
    ["image/png", "iVBORw0KGgoAAAAA"],
    ["image/jpeg", "/9j/4AAQ"],
  ]) {
    const result = await forwardLicensing(
      request(path.slice(1).join("/"), {}, platformCookie),
      path,
      new URL(base),
      true,
      async () => Response.json({ data: { mimeType, imageBase64 } }),
    );
    assert.equal(result.status, 200);
    assert.deepEqual((await result.json()).data, { mimeType, imageBase64 });
  }
});

test("unknown upstream errors cannot expose database messages, tokens or credentials", async () => {
  const { forwardLicensing } = await api();
  const response = await forwardLicensing(
    request("redeem", { code: "synthetic", requestId: b }),
    ["licensing", "redeem"],
    new URL(base),
    true,
    async () =>
      Response.json(
        { error: { code: "DATABASE_ERROR", message: "internal private data" } },
        { status: 503 },
      ),
  );
  assert.equal(response.status, 503);
  assert.doesNotMatch(JSON.stringify(await response.json()), /private data|DATABASE_ERROR/);
});

test("platform sign-in issues only the platform cookie and ordinary sessions cannot call platform operations", async () => {
  const { forwardLicensing } = await api();
  const platformToken = "o".repeat(43);
  const login = await forwardLicensing(
    request("owner/login", { username: "synthetic-owner", password: "LocalTestOnly123" }),
    ["licensing", "owner", "login"],
    new URL(base),
    true,
    async (url, init) => {
      assert.equal(new URL(url).pathname, "/licensing/owner/login");
      assert.equal(init.headers.get("authorization"), null);
      return Response.json({ data: { access_token: platformToken } });
    },
  );
  assert.equal(login.status, 200);
  assert.deepEqual(await login.json(), { data: { logged_in: true } });
  const cookies = login.headers.getSetCookie();
  assert.equal(cookies.length, 1);
  assert.match(cookies[0], new RegExp("^" + platformCookie + ";"));
  assert.match(cookies[0], /HttpOnly/);
  assert.match(cookies[0], /SameSite=Lax/);

  const route = ["licensing", "owner", "organizations"];
  const never = () => assert.fail("ordinary sessions should stop before platform transport");
  assert.equal(
    (await forwardLicensing(request("owner/organizations"), route, new URL(base), true, never)).status,
    401,
  );
  const response = await forwardLicensing(
    request("owner/organizations", undefined, sessionCookie + "; " + platformCookie),
    route,
    new URL(base),
    true,
    async (_, init) => {
      assert.equal(init.headers.get("authorization"), "Bearer " + platformToken);
      assert.equal(init.headers.has("x-organization-selection"), false);
      return Response.json({ data: [] });
    },
  );
  assert.equal(response.status, 200);

  assert.equal(
    (await forwardLicensing(request("status", undefined, platformCookie), ["licensing", "status"], new URL(base), true, never)).status,
    401,
  );

  const foreign = request("owner/login", { username: "synthetic-owner", password: "LocalTestOnly123" });
  foreign.headers.set("origin", "https://another.invalid");
  assert.equal(
    (await forwardLicensing(foreign, ["licensing", "owner", "login"], new URL(base), true, never)).status,
    403,
  );

  const logout = await forwardLicensing(
    request("owner/logout", {}, sessionCookie + "; " + platformCookie),
    ["licensing", "owner", "logout"],
    new URL(base),
    true,
    async (_, init) => {
      assert.equal(init.headers.get("authorization"), "Bearer " + platformToken);
      return Response.json({ data: { logged_out: true } });
    },
  );
  assert.equal(logout.status, 200);
  assert.deepEqual(logout.headers.getSetCookie().map((value) => value.split(";")[0]), [
    "student_care_platform_owner_session=",
  ]);
});

test("institution brand logo upload forwards a bounded file with the administrator and organization scope", async () => {
  const { forwardLicensing, scopeWebsiteRequest } = await api();
  const path = ["licensing", "brand", "logo"];
  const bytes = new Uint8Array([137, 80, 78, 71]);
  const receipt = "60000000-0000-4000-8000-000000000001";
  const createUpload = (size, cookie = a) => new Request(base + "/api/admin/licensing/brand/logo", {
    method: "POST",
    headers: {
      origin: base,
      host: "127.0.0.1:4321",
      cookie: "student_care_admin_session=" + "a".repeat(43) + "; " + cookieName + "=" + cookie,
      "x-organization-selection": a,
      "x-brand-request-id": receipt,
      "content-type": "image/png",
    },
    body: size === bytes.byteLength ? bytes : new Uint8Array(size),
  });
  const upload = scopeWebsiteRequest(createUpload(bytes.byteLength));
  assert.ok(upload instanceof Request);
  const verifiedPath = "/assets/organization-logo/synthetic-a/" + "a".repeat(64) + ".png";
  const saved = await forwardLicensing(upload, path, new URL(base), true, async (url, init) => {
    assert.equal(new URL(url).pathname, "/licensing/brand/logo");
    assert.equal(init.headers.get("authorization"), "Bearer " + "a".repeat(43));
    assert.equal(init.headers.get("x-organization-selection"), a);
    assert.equal(init.headers.get("x-brand-request-id"), receipt);
    assert.equal(init.headers.get("content-type"), "image/png");
    assert.deepEqual(new Uint8Array(await new Response(init.body).arrayBuffer()), bytes);
    return Response.json({ data: { logo: verifiedPath } });
  });
  assert.equal(saved.status, 200);
  assert.deepEqual(await saved.json(), { data: { logo: verifiedPath } });
  const oversized = await forwardLicensing(createUpload(512 * 1024 + 1), path, new URL(base), true, () => {
    throw new Error("Oversized data should never be relayed.");
  });
  assert.equal(oversized.status, 413);
  const wrongOrganization = scopeWebsiteRequest(createUpload(bytes.byteLength, b));
  assert.ok(wrongOrganization instanceof Response);
  assert.equal(wrongOrganization.status, 409);
});
