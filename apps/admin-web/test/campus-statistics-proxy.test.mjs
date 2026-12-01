/* global Request, Response, URL */
import assert from "node:assert/strict";
import test from "node:test";
import { forwardWebsiteCampusStatistics } from "../../../packages/brand-assets/website-campus-statistics-proxy.ts";
import { fixtureFetch } from "../../../tests/e2e/helpers/website-role-fixture.mjs";
const data = {
  campusName: "四小校区",
  filters: { from: "2026-12-01", to: "2026-12-01" },
  classes: [],
  groups: [],
  totals: { TASK: 0, ATTENDANCE: 0, PICKUP_EXCEPTION: 0, HEALTH_INCIDENT: 0, total: 0 },
};
const request = (query) =>
  new Request("https://site.example/api/admin/campus-statistics" + query, {
    headers: { host: "site.example", cookie: "student_care_session=" + "s".repeat(43) },
  });
test("statistics BFF preserves bounded date filters and rejects stale or private projections", async () => {
  const original = globalThis.fetch;
  try {
    let calls = 0;
    globalThis.fetch = fixtureFetch("admin", async (url, options) => {
      calls++;
      assert.equal(new URL(url).pathname, "/admin/campus-statistics");
      assert.equal(new URL(url).searchParams.get("from"), "2026-12-01");
      assert.equal(options.headers.get("authorization"), "Bearer " + "s".repeat(43));
      return Response.json({ data });
    });
    assert.equal(
      (
        await forwardWebsiteCampusStatistics(
          request("?from=2026-12-01&to=2026-12-01"),
          ["campus-statistics"],
          "https://api.example",
        )
      ).status,
      200,
    );
    assert.equal(calls, 1);
    for (const changed of [
      { ...data, filters: { from: "2026-12-02", to: "2026-12-02" } },
      { ...data, studentName: "private" },
      { ...data, totals: { ...data.totals, total: 1 } },
    ]) {
      globalThis.fetch = fixtureFetch("admin", async () => Response.json({ data: changed }));
      assert.equal(
        (
          await forwardWebsiteCampusStatistics(
            request("?from=2026-12-01&to=2026-12-01"),
            ["campus-statistics"],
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
test("statistics BFF refuses parent, teacher, forged scope and duplicate filters", async () => {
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
          await forwardWebsiteCampusStatistics(
            request(""),
            ["campus-statistics"],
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
          await forwardWebsiteCampusStatistics(
            request(query),
            ["campus-statistics"],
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
