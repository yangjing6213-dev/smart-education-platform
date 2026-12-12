import assert from "node:assert/strict";
import { URL } from "node:url";
import process from "node:process";
import test from "node:test";
import { GET, POST } from "../src/app/api-local/[...path]/handler.ts";
const { Request, Response, Headers } = globalThis;
const origin = "https://school.example.test",
  id = "00000000-0000-4000-8000-000000000011",
  campus = "00000000-0000-4000-8000-000000000012";
const path = "staff/attendance-records",
  context = (p) => ({ params: Promise.resolve({ path: p.split("/") }) });
const make = (p, body, overrides = {}) =>
  new Request(origin + "/api-local/" + p, {
    method: body ? "POST" : "GET",
    headers: {
      host: "school.example.test",
      origin,
      cookie: "student_care_session=" + "x".repeat(43) + "; student_care_campus=" + campus,
      "content-type": "application/json",
      ...overrides,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
test("teacher arrival proxy forwards the exact day and campus cookie, and denies wrong roles and forged inputs", async (t) => {
  const old = globalThis.fetch,
    env = process.env.USER_WEB_NEST_API_BASE_URL;
  t.after(() => {
    globalThis.fetch = old;
    if (env === undefined) delete process.env.USER_WEB_NEST_API_BASE_URL;
    else process.env.USER_WEB_NEST_API_BASE_URL = env;
  });
  process.env.USER_WEB_NEST_API_BASE_URL = "https://api.example.test";
  let role = "staff",
    business = 0;
  globalThis.fetch = async (url, init) => {
    const u = new URL(url);
    if (u.pathname === "/me")
      return Response.json({
        data: {
          actor_id: id,
          display_name: "虚构老师",
          memberships: [
            {
              status: "ACTIVE",
              capabilities:
                role === "staff" ? ["care:write", "attendance:write"] : ["binding:read"],
            },
          ],
        },
      });
    business++;
    assert.equal(new Headers(init.headers).get("x-campus-selection"), campus);
    if (init.method === "GET") {
      assert.equal(u.searchParams.get("service_date"), "2026-12-01");
      return Response.json({ data: [] });
    }
    return Response.json(
      {
        data: {
          id,
          status: u.pathname.endsWith("/arrive") ? "ARRIVED" : "NOT_ARRIVED",
          version: 1,
        },
      },
      { status: 201 },
    );
  };
  assert.equal((await GET(make(path + "?service_date=2026-12-01"), context(path))).status, 200);
  assert.equal(
    (await POST(make(path, { student_id: id, service_date: "2026-12-01" }), context(path))).status,
    201,
  );
  assert.equal(
    (
      await POST(
        make(path + "/" + id + "/arrive", { version: 1, time: "08:30" }),
        context(path + "/" + id + "/arrive"),
      )
    ).status,
    201,
  );
  const withdraw = path + "/" + id + "/withdraw";
  assert.equal((await POST(make(withdraw, { version: 2 }), context(withdraw))).status, 201);
  const before = business;
  for (const body of [
    { version: 2, time: "08:30" },
    { version: 0 },
    { version: 2, actor_id: id },
  ]) {
    assert.equal((await POST(make(withdraw, body), context(withdraw))).status, 400);
  }
  assert.equal(
    (
      await POST(
        make(path, { student_id: id, service_date: "2026-12-01", tenant_id: id }),
        context(path),
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await POST(
        make(
          path,
          { student_id: id, service_date: "2026-12-01" },
          { origin: "https://outside.example.test" },
        ),
        context(path),
      )
    ).status,
    403,
  );
  role = "parent";
  assert.equal((await POST(make(withdraw, { version: 2 }), context(withdraw))).status, 403);
  assert.equal((await GET(make(path + "?service_date=2026-12-01"), context(path))).status, 403);
  assert.equal(business, before, "rejected requests cannot reach attendance storage");
});
