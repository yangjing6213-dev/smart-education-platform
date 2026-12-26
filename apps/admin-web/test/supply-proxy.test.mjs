/* global Request, Response */
import assert from "node:assert/strict";
import test from "node:test";
import { forwardWebsiteSupply } from "../../../packages/brand-assets/website-supply-proxy.ts";
import { fixtureFetch } from "../../../tests/e2e/helpers/website-role-fixture.mjs";
const id = "a1652000-0000-4000-8000-000000000001";
const row = {
  id,
  version: 1,
  classRef: "虚构一班",
  catalog: "STATIONERY_SET",
  quantity: 2,
  purpose: "CLASS_ACTIVITY",
  status: "DRAFT",
  authorLabel: "虚构老师",
  reviewerLabel: null,
  claimerLabel: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
};
function request(path, body, headers = {}) {
  return new Request("https://site.example/api-local/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      host: "site.example",
      cookie: "student_care_local_session=" + "a".repeat(64),
      ...(body ? { origin: "https://site.example", "content-type": "application/json" } : {}),
      ...headers,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}
test("supply proxy derives server session and strictly validates write receipts", async () => {
  const original = globalThis.fetch;
  const calls = [];
  try {
    globalThis.fetch = fixtureFetch("staff", async (url, init) => {
      calls.push({ url: String(url), init });
      return Response.json({ data: row }, { status: 201 });
    });
    const input = {
      classRef: row.classRef,
      catalog: row.catalog,
      quantity: row.quantity,
      purpose: row.purpose,
    };
    const response = await forwardWebsiteSupply(
      request("staff/supply-requests", input),
      ["staff", "supply-requests"],
      "https://api.example",
    );
    assert.equal(response.status, 201);
    assert.deepEqual((await response.json()).data, row);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://api.example/staff/supply-requests?format=supply-v3");
    assert.equal(calls[0].init.headers.get("authorization"), "Bearer " + "a".repeat(64));
    globalThis.fetch = fixtureFetch("staff", async () =>
      Response.json({ data: { ...row, quantity: 19 } }, { status: 201 }),
    );
    assert.equal(
      (
        await forwardWebsiteSupply(
          request("staff/supply-requests", input),
          ["staff", "supply-requests"],
          "https://api.example",
        )
      ).status,
      502,
    );
    const before = calls.length;
    for (const [body, headers] of [
      [{ ...input, tenantId: id }, {}],
      [input, { "x-campus-id": id }],
      [input, { origin: "https://other.example" }],
    ])
      assert.ok(
        [400, 403].includes(
          (
            await forwardWebsiteSupply(
              request("staff/supply-requests", body, headers),
              ["staff", "supply-requests"],
              "https://api.example",
            )
          ).status,
        ),
      );
    assert.equal(calls.length, before);
  } finally {
    globalThis.fetch = original;
  }
});

test("shared website supply proxy preserves custom names and rejects mismatched receipts", async () => {
  const original = globalThis.fetch;
  const input = { purchaseAmountCents: 1234, classRef: row.classRef, catalog: "CUSTOM", customName: "合成拼图", quantity: 2, purpose: "CLASS_ACTIVITY" };
  const customRow = { ...row, ...input };
  try {
    globalThis.fetch = fixtureFetch("staff", async (_url, init) => {
      assert.deepEqual(JSON.parse(init.body), input); return Response.json({ data: customRow }, { status: 201 });
    });
    const response = await forwardWebsiteSupply(request("staff/supply-requests", input), ["staff", "supply-requests"], "https://api.example");
    assert.equal(response.status, 201); assert.deepEqual((await response.json()).data, customRow);
    globalThis.fetch = fixtureFetch("staff", async () => Response.json({ data: { ...customRow, customName: "错误物资" } }, { status: 201 }));
    assert.equal((await forwardWebsiteSupply(request("staff/supply-requests", input), ["staff", "supply-requests"], "https://api.example")).status, 502);
    globalThis.fetch = fixtureFetch("staff", async () => Response.json({ data: { ...customRow, purchaseAmountCents: 123 } }, { status: 201 }));
    assert.equal((await forwardWebsiteSupply(request("staff/supply-requests", input), ["staff", "supply-requests"], "https://api.example")).status, 502);
    globalThis.fetch = fixtureFetch("admin", async () => Response.json({ data: { records: [customRow], classes: [], canCreate: false, canReview: true } }));
    const list = await forwardWebsiteSupply(request("supply-requests", undefined, { cookie: "student_care_admin_session=" + "a".repeat(64) }), ["supply-requests"], "https://api.example", true);
    assert.equal(list.status, 200); assert.equal((await list.json()).data.records[0].customName, input.customName);
  } finally { globalThis.fetch = original; }
});
test("parent and role-mismatched supply projections fail closed", async () => {
  const original = globalThis.fetch;
  try {
    let writes = 0;
    globalThis.fetch = fixtureFetch("parent", async () => {
      writes++;
      return Response.json({});
    });
    assert.equal(
      (
        await forwardWebsiteSupply(
          request("staff/supply-requests"),
          ["staff", "supply-requests"],
          "https://api.example",
        )
      ).status,
      403,
    );
    assert.equal(writes, 0);
    globalThis.fetch = fixtureFetch("staff", async () =>
      Response.json({ data: { records: [], classes: [], canCreate: false, canReview: true } }),
    );
    assert.equal(
      (
        await forwardWebsiteSupply(
          request("staff/supply-requests"),
          ["staff", "supply-requests"],
          "https://api.example",
        )
      ).status,
      502,
    );
  } finally {
    globalThis.fetch = original;
  }
});
