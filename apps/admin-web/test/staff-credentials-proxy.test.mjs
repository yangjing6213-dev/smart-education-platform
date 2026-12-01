/* global Request, Response, URL */
import assert from "node:assert/strict";
import test from "node:test";
import { forwardWebsiteStaffCredentials } from "../../../packages/brand-assets/website-staff-credentials-proxy.ts";
import { fixtureFetch } from "../../../tests/e2e/helpers/website-role-fixture.mjs";
const staffId = "00000000-0000-4000-8000-000000000001",
  id = "00000000-0000-4000-8000-000000000002";
const draft = {
  staffId,
  category: "TEACHING_QUALIFICATION",
  issueDate: "2026-01-01",
  expiryDate: "2026-12-31",
  responsibleRole: "CAMPUS_OWNER",
};
const revision = {
  version: 1,
  action: "CREATED",
  issueDate: draft.issueDate,
  expiryDate: draft.expiryDate,
  responsibleRole: draft.responsibleRole,
  updatedAt: "2026-12-01T00:00:00.000Z",
  byLabel: "虚构管理员",
};
const row = {
  id,
  staffId,
  staffLabel: "虚构老师",
  category: draft.category,
  issueDate: draft.issueDate,
  expiryDate: draft.expiryDate,
  responsibleRole: draft.responsibleRole,
  version: 1,
  updatedAt: revision.updatedAt,
  expiryStatus: "EXPIRING_SOON",
  history: [revision],
};
const projection = {
  asOf: "2026-12-01",
  staff: [{ id: staffId, label: "虚构老师", status: "ACTIVE" }],
  records: [row],
};
const request = (tail = "", method = "GET", body) =>
  new Request("https://site.example/api/admin/staff-credentials" + tail, {
    method,
    headers: {
      host: "site.example",
      cookie: "student_care_session=" + "s".repeat(43),
      ...(method === "POST"
        ? { origin: "https://site.example", "content-type": "application/json" }
        : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
test("credential BFF checks the administrator and exact persisted write receipt without exposing session", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = fixtureFetch("admin", async (url, options) => {
      assert.equal(new URL(url).pathname, "/admin/staff-credentials");
      assert.equal(options.headers.get("authorization"), "Bearer " + "s".repeat(43));
      return Response.json({ data: projection }, { status: options.method === "POST" ? 201 : 200 });
    });
    const get = await forwardWebsiteStaffCredentials(
      request(),
      ["staff-credentials"],
      "https://api.example",
    );
    assert.equal(get.status, 200);
    assert.deepEqual(await get.json(), { data: projection });
    assert.equal(get.headers.has("authorization"), false);
    assert.equal(
      (
        await forwardWebsiteStaffCredentials(
          request("", "POST", draft),
          ["staff-credentials"],
          "https://api.example",
        )
      ).status,
      201,
    );
    globalThis.fetch = fixtureFetch("admin", async () =>
      Response.json(
        { data: { ...projection, records: [{ ...row, version: 2 }] } },
        { status: 201 },
      ),
    );
    assert.equal(
      (
        await forwardWebsiteStaffCredentials(
          request("", "POST", draft),
          ["staff-credentials"],
          "https://api.example",
        )
      ).status,
      502,
    );
    globalThis.fetch = fixtureFetch("admin", async () => Response.json({ data: projection }));
    assert.equal(
      (
        await forwardWebsiteStaffCredentials(
          request("/" + id + "/edit", "POST", {
            version: 1,
            issueDate: draft.issueDate,
            expiryDate: draft.expiryDate,
            responsibleRole: draft.responsibleRole,
          }),
          ["staff-credentials", id, "edit"],
          "https://api.example",
        )
      ).status,
      502,
    );
  } finally {
    globalThis.fetch = original;
  }
});
test("credential BFF refuses teacher, parent, forged scope, external origin and private projections", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  try {
    for (const role of ["staff", "parent"]) {
      globalThis.fetch = fixtureFetch(role, async () => {
        calls++;
        return Response.json({ data: projection });
      });
      assert.equal(
        (
          await forwardWebsiteStaffCredentials(
            request(),
            ["staff-credentials"],
            "https://api.example",
          )
        ).status,
        403,
      );
    }
    assert.equal(calls, 0);
    for (const req of [
      request("?campusId=other"),
      request("", "POST", { ...draft, tenantId: id }),
      new Request(request("", "POST", draft), {
        headers: {
          cookie: "student_care_session=" + "s".repeat(43),
          origin: "https://external.example",
          "content-type": "application/json",
        },
      }),
    ])
      assert(
        [400, 403].includes(
          (await forwardWebsiteStaffCredentials(req, ["staff-credentials"], "https://api.example"))
            .status,
        ),
      );
    globalThis.fetch = fixtureFetch("admin", async () =>
      Response.json({ data: { ...projection, phone: "private" } }),
    );
    assert.equal(
      (
        await forwardWebsiteStaffCredentials(
          request(),
          ["staff-credentials"],
          "https://api.example",
        )
      ).status,
      502,
    );
  } finally {
    globalThis.fetch = original;
  }
});
