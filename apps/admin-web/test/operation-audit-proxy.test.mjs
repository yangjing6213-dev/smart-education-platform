/* global Request, Response, URL */
import assert from "node:assert/strict";
import test from "node:test";
import { forwardWebsiteOperationAudit } from "../../../packages/brand-assets/website-operation-audit-proxy.ts";
import { fixtureFetch } from "../../../tests/e2e/helpers/website-role-fixture.mjs";
const data = { filters: { from: "2026-12-01", to: "2026-12-01" }, records: [], nextCursor: null };
const request = (query) =>
  new Request("https://site.example/api/admin/operation-audit" + query, {
    headers: { host: "site.example", cookie: "student_care_session=" + "s".repeat(43) },
  });
test("audit BFF preserves bounded date filters and rejects stale or private projections", async () => {
  const original = globalThis.fetch;
  try {
    let calls = 0;
    globalThis.fetch = fixtureFetch("admin", async (url, options) => {
      calls++;
      assert.equal(new URL(url).pathname, "/admin/operation-audit");
      assert.equal(new URL(url).searchParams.get("from"), "2026-12-01");
      assert.equal(options.headers.get("authorization"), "Bearer " + "s".repeat(43));
      return Response.json({ data });
    });
    assert.equal(
      (
        await forwardWebsiteOperationAudit(
          request("?from=2026-12-01&to=2026-12-01"),
          ["operation-audit"],
          "https://api.example",
        )
      ).status,
      200,
    );
    assert.equal(calls, 1);
    for (const changed of [
      { ...data, filters: { from: "2026-12-02", to: "2026-12-02" } },
      { ...data, studentName: "private" },
      { ...data, nextCursor: "a".repeat(50) },
    ]) {
      globalThis.fetch = fixtureFetch("admin", async () => Response.json({ data: changed }));
      assert.equal(
        (
          await forwardWebsiteOperationAudit(
            request("?from=2026-12-01&to=2026-12-01"),
            ["operation-audit"],
            "https://api.example",
          )
        ).status,
        502,
      );
    }
  } finally {
    globalThis.fetch = original;
  }
});
test("audit BFF refuses parent, teacher, forged scope and duplicate filters", async () => {
  const original = globalThis.fetch;
  try {
    for (const role of ["parent", "staff"]) {
      let calls = 0;
      globalThis.fetch = fixtureFetch(role, async () => {
        calls++;
        return Response.json({ data });
      });
      assert.equal(
        (
          await forwardWebsiteOperationAudit(
            request("?from=2026-12-01&to=2026-12-01"),
            ["operation-audit"],
            "https://api.example",
          )
        ).status,
        403,
      );
      assert.equal(calls, 0);
    }
    for (const query of [
      "?campusId=other",
      "?from=2026-12-01&to=2027-01-02",
      "?from=2026-12-01&from=2026-12-01&to=2026-12-01",
    ]) {
      assert.equal(
        (
          await forwardWebsiteOperationAudit(
            request(query),
            ["operation-audit"],
            "https://api.example",
          )
        ).status,
        400,
      );
    }
  } finally {
    globalThis.fetch = original;
  }
});
