import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { loadStaffCredentials, saveStaffCredential } from "../src/staff-credentials/client.ts";
import { InviteSession } from "../src/auth/invite-session.ts";
import { URL } from "node:url";
const staffId = "00000000-0000-4000-8000-000000000001",
  id = "00000000-0000-4000-8000-000000000002";
const draft = {
    staffId,
    category: "TEACHING_QUALIFICATION",
    issueDate: "2026-01-01",
    expiryDate: "2026-12-31",
    responsibleRole: "CAMPUS_OWNER",
  },
  revision = {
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
  },
  data = {
    asOf: "2026-12-01",
    staff: [{ id: staffId, label: "虚构老师", status: "ACTIVE" }],
    records: [row],
  };
test("Mini credential manual metadata travels through real admin session paths", async () => {
  const calls = [],
    session = new InviteSession({
      baseUrl: "https://api.example.invalid",
      allowLocalHttp: false,
      sessionStore: {
        load: () => ({ accessToken: "a".repeat(43), expiresAt: "2099-01-01T00:00:00.000Z" }),
        save() {},
        clear() {},
      },
      request: async (url, options) => {
        const path = new URL(url).pathname;
        if (path === "/me")
          return {
            statusCode: 200,
            data: {
              data: {
                actor_id: id,
                display_name: "虚构管理员",
                memberships: [{ status: "ACTIVE", capabilities: ["memberships:manage"] }],
              },
            },
          };
        calls.push({ path, method: options.method, data: options.data });
        return { statusCode: options.method === "POST" ? 201 : 200, data: { data } };
      },
    });
  await session.restore();
  assert.deepEqual(await loadStaffCredentials((path) => session.getAuthenticated(path)), data);
  assert.deepEqual(
    await saveStaffCredential((path, value) => session.postAuthenticated(path, value), null, draft),
    data,
  );
  assert.equal(calls[1].path, "/admin/staff-credentials");
  assert.deepEqual(calls[1].data, draft);
});
test("Mini registration sends the photo atomically with schema-checked metadata", async () => {
  const calls = [];
  const session = new InviteSession({
    baseUrl: "https://api.example.invalid",
    allowLocalHttp: false,
    sessionStore: {
      load: () => ({ accessToken: "a".repeat(43), expiresAt: "2099-01-01T00:00:00.000Z" }),
      save() {},
      clear() {},
    },
    request: async (url, options) => {
      if (new URL(url).pathname === "/me") return { statusCode: 200, data: { data: {
        actor_id: id, display_name: "虚构管理员",
        memberships: [{ status: "ACTIVE", capabilities: ["memberships:manage"] }],
      } } };
      calls.push({ url, options });
      return { statusCode: 201, data: { data } };
    },
  });
  await session.restore();
  const bytes = new ArrayBuffer(10 * 1024 * 1024);
  await assert.rejects(session.saveCredentialPhoto(new ArrayBuffer(bytes.byteLength + 1), "image/png", draft), /10 MB/u);
  await assert.rejects(session.saveCredentialPhoto(bytes, "image/png", { ...draft, tenantId: id }));
  await assert.rejects(session.saveCredentialPhoto(bytes, "text/html", draft));
  assert.equal(calls.length, 0);
  await session.bindOrganizationPage().saveCredentialPhoto(bytes, "image/png", draft);
  const [{ url, options }] = calls;
  assert.equal(new URL(url).pathname, "/admin/staff-credentials");
  assert.equal(options.headers["Content-Type"], "image/png");
  assert.deepEqual(JSON.parse(options.headers["X-Credential-Draft"]), draft);
  assert.equal(options.data, bytes);
  await session.saveCredentialPhoto(bytes, "image/png", draft, { id, version: 1 });
  assert.equal(new URL(calls[1].url).pathname, "/admin/staff-credentials/" + id + "/photo");
  assert.equal(calls[1].options.headers["X-Photo-Version"], "1");
});
test("Mini rejects forged input and stale or private credential receipts", async () => {
  let calls = 0;
  await assert.rejects(
    saveStaffCredential(
      async () => {
        calls++;
        return data;
      },
      null,
      { ...draft, campusId: id },
    ),
  );
  assert.equal(calls, 0);
  await assert.rejects(loadStaffCredentials(async () => ({ ...data, phone: "private" })));
  await assert.rejects(
    saveStaffCredential(async () => data, id, {
      version: 1,
      issueDate: draft.issueDate,
      expiryDate: draft.expiryDate,
      responsibleRole: draft.responsibleRole,
    }),
  );
  await assert.rejects(
    saveStaffCredential(async () => data, "../other", {
      version: 1,
      issueDate: draft.issueDate,
      expiryDate: draft.expiryDate,
      responsibleRole: draft.responsibleRole,
    }),
  );
});

test("cancel editing returns the credential form to the same blank registration defaults", () => {
  const source = readFileSync(new URL("../src/pages/admin/staff-credentials/index.tsx", import.meta.url), "utf8");
  assert.match(source, /onClick=\{\(\) => project\(data\)\}>\s*取消编辑/u);
  const reset = source.slice(source.indexOf("function project("), source.indexOf("async function load("));
  for (const assignment of [
    "setSelected(null)",
    "setPhoto(null)",
    "setStaffId(",
    'setCategory("TEACHING_QUALIFICATION")',
    "setIssueDate(today)",
    "setExpiryDate(today)",
    'setResponsibleRole("CAMPUS_OWNER")',
  ]) assert.ok(reset.includes(assignment), "missing reset for " + assignment);
});
