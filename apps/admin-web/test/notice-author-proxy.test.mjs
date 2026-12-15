/* global Request, Response, URL */
import test from "node:test";
import assert from "node:assert/strict";
import { websiteRoleFixture } from "../../../tests/e2e/helpers/website-role-fixture.mjs";
import { forwardWebsiteNoticeAuthor } from "../../../packages/brand-assets/website-notice-author-proxy.ts";
import { GET as adminGet } from "../src/app/api/admin/[...path]/handler.ts";

const id = "10000000-0000-4000-8000-000000000001";
const day = "2026-12-14T04:00:00.000Z";
const draft = { templateCode: "CLASS_ACTIVITY", classRef: "模拟一班" };
const row = {
  ...draft,
  id,
  version: 1,
  target: "CLASS",
  status: "DRAFT",
  published: false,
  createdAt: day,
  updatedAt: day,
  title: "班级活动",
  body: "班级近期有活动安排，请家长查看并留意相关时间。",
  synthetic: true,
};
function call(suffix = "", body, extra = {}) {
  const path = "staff/notices" + suffix;
  const req = new Request("https://site.example/api-local/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      host: "site.example",
      origin: "https://site.example",
      cookie: "student_care_session=" + "s".repeat(43),
      "content-type": "application/json",
      ...extra,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return forwardWebsiteNoticeAuthor(req, path.split("/"), new URL("https://api.example"));
}

test("only a designated teacher may author, and only class notices can be submitted", async (t) => {
  let identity = websiteRoleFixture("staff");
  let writes = 0;
  let current = row;
  let corrupt = false;
  const authorize = () =>
    identity.memberships[0].capabilities.push("notice:create", "notice:submit");
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(String(input));
    if (url.pathname === "/me") return Response.json({ data: identity });
    if (url.pathname === "/staff/notices/targets")
      return Response.json({ data: { classRefs: ["模拟一班"] } });
    if (init.method === "POST") {
      writes++;
      if (url.pathname === "/staff/notices") {
        assert.deepEqual(JSON.parse(init.body), draft);
        return Response.json({ data: current }, { status: 201 });
      }
      assert.equal(url.pathname, "/staff/notices/" + id + "/submit");
      assert.deepEqual(JSON.parse(init.body), { version: current.version });
      current = { ...current, version: current.version + 1, status: "SUBMITTED" };
      return Response.json({ data: current });
    }
    return Response.json({ data: [corrupt ? { ...current, secret: "模拟私密数据" } : current] });
  });
  for (const role of ["parent", "admin"]) {
    identity = websiteRoleFixture(role);
    authorize();
    assert.equal((await call()).status, 403);
  }
  identity = websiteRoleFixture("staff");
  assert.equal((await call()).status, 403);
  identity.memberships[0].capabilities.push("notice:create");
  identity.memberships.push({ status: "ACTIVE", capabilities: ["notice:submit"] });
  assert.equal((await call()).status, 403);
  identity = websiteRoleFixture("staff");
  authorize();
  assert.equal((await call("", draft, { origin: "https://other.example" })).status, 403);
  assert.equal((await call("", { ...draft, tenant_id: "spoof" })).status, 400);
  assert.equal((await call("", { templateCode: "INSTITUTION_ANNOUNCEMENT" })).status, 400);
  assert.equal((await call("", { ...draft, classRef: "模拟其他班" })).status, 403);
  assert.equal((await call("/" + id + "/publish", { version: 1 })).status, 404);
  assert.equal((await call("/" + id + "/review", { version: 1, action: "APPROVE" })).status, 404);
  assert.equal(writes, 0);
  assert.equal((await call("", draft)).status, 201);
  const submit = (version) => call("/" + id + "/submit", { version });
  assert.equal((await submit(1)).status, 200);
  assert.equal((await submit(1)).status, 409);
  current = { ...row, version: 3, status: "RETURNED" };
  assert.equal((await submit(3)).status, 200);
  assert.equal(writes, 3);
  assert.equal((await call()).status, 200);
  corrupt = true;
  assert.equal((await call()).status, 502);
  const admin = await adminGet(new Request("https://site.example/api/admin/staff/notices"), {
    params: Promise.resolve({ path: ["staff", "notices"] }),
  });
  assert.equal(admin.status, 404);
});
