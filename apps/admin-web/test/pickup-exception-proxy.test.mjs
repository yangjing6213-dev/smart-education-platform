import assert from "node:assert/strict";
import test from "node:test";
/* global Request, Headers, URL, Response */
import { forwardWebsitePickupException } from "../../../packages/brand-assets/website-pickup-exception-proxy.ts";

const actor = "a1652000-0000-4000-8000-000000000001",
  campus = "a1652000-0000-4000-8000-000000000002",
  tenant = "a1652000-0000-4000-8000-000000000003";
const token = "s".repeat(43);
function req(path, body, more = {}) {
  return new Request("https://www.enhe-tongxin.com/api/admin/" + path.join("/"), {
    method: body ? "POST" : "GET",
    headers: {
      cookie: `student_care_session=${token};student_care_campus=${campus}`,
      host: "www.enhe-tongxin.com",
      origin: "https://www.enhe-tongxin.com",
      ...(body ? { "content-type": "application/json" } : {}),
      ...more,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}
const identity = (role) => ({
  data: {
    actor_id: actor,
    display_name: "虚构账号",
    memberships: [
      {
        tenant_id: tenant,
        campus_ids: [campus],
        status: "ACTIVE",
        capabilities:
          role === "admin" ? ["memberships:manage"] : ["care:write", "attendance:write"],
      },
    ],
  },
});
test("pickup incident proxies require role, derive campus and protect every write", async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), headers: new Headers(init.headers) });
    if (new URL(url).pathname === "/me") return Response.json(identity("admin"));
    return Response.json({
      data: { records: [], candidates: [], canReport: false, canReview: true },
    });
  };
  try {
    const path = ["pickup-exceptions"];
    assert.equal(
      (await forwardWebsitePickupException(req(path), path, "https://api.enhe-tongxin.com", true))
        .status,
      200,
    );
    assert.equal(calls.at(-1).url, "https://api.enhe-tongxin.com/admin/pickup-exceptions");
    assert.equal(calls.at(-1).headers.get("authorization"), "Bearer " + token);
    assert.equal(calls.at(-1).headers.get("x-campus-selection"), campus);
    const command = ["pickup-exceptions", actor, "review"],
      body = { version: 1, action: "FOLLOW", outcome: "CONTACT_GUARDIAN" };
    assert.equal(
      (
        await forwardWebsitePickupException(
          req(command, body, { origin: "https://unrelated.example" }),
          command,
          "https://api.enhe-tongxin.com",
          true,
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await forwardWebsitePickupException(
          req(path, undefined, { "x-campus-selection": campus }),
          path,
          "https://api.enhe-tongxin.com",
          true,
        )
      ).status,
      400,
    );
    assert.equal(
      (
        await forwardWebsitePickupException(
          req(command, { ...body, credential: "private" }),
          command,
          "https://api.enhe-tongxin.com",
          true,
        )
      ).status,
      400,
    );
    assert.equal(calls.length, 2);
    globalThis.fetch = async () => Response.json(identity("staff"));
    assert.equal(
      (await forwardWebsitePickupException(req(path), path, "https://api.enhe-tongxin.com", true))
        .status,
      403,
    );
    globalThis.fetch = async () => new Response(null, { status: 401 });
    const expired = await forwardWebsitePickupException(
      req(path),
      path,
      "https://api.enhe-tongxin.com",
      true,
    );
    assert.equal(expired.status, 401);
    assert.match(expired.headers.get("set-cookie"), /Max-Age=0/u);
  } finally {
    globalThis.fetch = original;
  }
});
test("pickup incident proxy rejects malformed or privileged response data", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (url) =>
    new URL(url).pathname === "/me"
      ? Response.json(identity("admin"))
      : Response.json({
          data: {
            records: [],
            candidates: [],
            canReport: true,
            canReview: true,
            credential: "private",
          },
        });
  try {
    const result = await forwardWebsitePickupException(
      req(["pickup-exceptions"]),
      ["pickup-exceptions"],
      "https://api.enhe-tongxin.com",
      true,
    );
    assert.equal(result.status, 502);
    assert(!JSON.stringify(await result.json()).includes("private"));
  } finally {
    globalThis.fetch = original;
  }
});
