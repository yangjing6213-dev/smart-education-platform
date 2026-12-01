import assert from "node:assert/strict";
import test from "node:test";
import type { AddressInfo } from "node:net";
import type { TrustedAuthResult } from "@student-care/auth";
import type { IdentityCapability } from "@student-care/contracts";
import { createApiApp } from "../src/nest/api-app.js";
const tenant = "a1652000-0000-4000-8000-000000000001",
  campus = "a1652000-0000-4000-8000-000000000002",
  actor = "a1652000-0000-4000-8000-000000000003",
  file = "a1652000-0000-4000-8000-000000000004";
function trusted(
  capabilities: IdentityCapability[],
  campuses = [campus],
): TrustedAuthResult {
  return {
    trusted: true,
    session: {
      trusted: true,
      status: "ACTIVE",
      actor_id: actor,
      expires_at: "2099-01-01T00:00:00.000Z",
    },
    identity: { actor_id: actor, display_name: "虚构素材管理员" },
    memberships: [
      {
        tenant_id: tenant,
        campus_ids: campuses,
        status: "ACTIVE",
        capabilities,
      },
    ],
  };
}

test("content HTTP isolates roles, streams bounded bytes, requires exact metadata and never exposes raw failures", async (t) => {
  const identities: Record<string, TrustedAuthResult> = {
    admin: trusted(["memberships:manage", "content:write", "content:publish"]),
    staff: trusted(["care:write"]),
    parent: trusted(["binding:read"]),
    multi: trusted(["memberships:manage", "content:write"], [campus, actor]),
  };
  const bytes = Buffer.concat([
    Buffer.from("%PDF-1.7\n"),
    Buffer.alloc(200000, 32),
    Buffer.from("\n%%EOF\n"),
  ]);
  let calls = 0,
    uploaded = false,
    broken = false;
  const marker = {
    id: file,
    title: "虚构资料",
    mime: "application/pdf" as const,
    sizeBytes: bytes.length,
    checksum: "a".repeat(64),
    state: "PENDING" as const,
    version: 1,
    expiresOn: null,
    updatedAt: "2026-12-01T00:00:00.000Z",
    references: [],
  };
  const app = await createApiApp({
    getTrustedAuthResult: (r) =>
      typeof r.headers.authorization === "string"
        ? identities[r.headers.authorization]
        : undefined,
    getPublicMealScope: (r) =>
      r.query.public_ref === "synthetic"
        ? { tenantId: tenant, campusId: campus }
        : undefined,
    campusContentOperations: {
      media: {
        list: async (c) => {
          calls++;
          assert.equal(c.campusId, campus);
          if (broken) throw Error("PRIVATE_DATABASE_DIAGNOSTIC");
          return [marker];
        },
        upload: async (c, input) => {
          calls++;
          assert.equal(c.actorId, actor);
          const data = input as { base64: string; title: string; mime: string };
          assert.equal(data.title, marker.title);
          assert.equal(data.mime, "application/pdf");
          assert.deepEqual(Buffer.from(data.base64, "base64"), bytes);
          uploaded = true;
          return marker;
        },
        metadata: async () => marker,
        command: async () => marker,
        read: async () => ({
          bytes,
          mime: "application/pdf",
          title: marker.title,
          checksum: marker.checksum,
        }),
        publicImage: async () => {
          throw Object.assign(new Error("private PDF must stay private"), {
            statusCode: 404,
            code: "MEDIA_NOT_FOUND",
          });
        },
      },
      activities: {
        list: async () => [],
        save: async () => {
          throw Object.assign(new Error("PRIVATE_VALIDATION_DETAIL"), {
            statusCode: 400,
            code: "INVALID_ACTIVITY_INPUT",
          });
        },
        command: async () => {
          throw Object.assign(new Error("PRIVATE_STATE_DETAIL"), {
            statusCode: 409,
            code: "ACTIVITY_CONFLICT",
          });
        },
        publicList: async () => [],
      },
    },
  });
  await app.listen(0, "127.0.0.1");
  t.after(() => app.close());
  const base =
    "http://127.0.0.1:" + (app.getHttpServer().address() as AddressInfo).port;
  for (const [auth, status] of [
    ["", 401],
    ["staff", 403],
    ["parent", 403],
    ["multi", 403],
    ["admin", 200],
  ] as const) {
    const r = await fetch(base + "/admin/content", {
      headers: auth ? { authorization: auth } : {},
    });
    assert.equal(r.status, status);
  }
  assert.equal(calls, 1);
  for (const path of [
    "/admin/content?tenant_id=" + tenant,
    "/admin/content?other=1",
  ]) {
    const r = await fetch(base + path, { headers: { authorization: "admin" } });
    assert.equal(r.status, 400);
  }
  const metadata = encodeURIComponent(
    JSON.stringify({ id: file, title: marker.title, expiresOn: null }),
  );
  const headers = {
    authorization: "admin",
    "content-type": "application/pdf",
    "x-content-metadata": metadata,
  };
  const upload = await fetch(base + "/admin/content/media", {
    method: "POST",
    headers,
    body: bytes,
  });
  assert.equal(upload.status, 201);
  assert(uploaded);
  const count = calls;
  for (const bad of [
    { "x-content-metadata": "%invalid" },
    {
      "x-content-metadata": encodeURIComponent(
        JSON.stringify({
          id: file,
          title: marker.title,
          expiresOn: null,
          tenant_id: tenant,
        }),
      ),
    },
    { "content-type": "image/svg+xml" },
  ]) {
    const r = await fetch(base + "/admin/content/media", {
      method: "POST",
      headers: { ...headers, ...bad },
      body: Buffer.from("synthetic"),
    });
    assert.equal(r.status, 400);
  }
  const oversized = await fetch(base + "/admin/content/media", {
    method: "POST",
    headers,
    body: Buffer.alloc(5 * 1024 * 1024 + 1),
  });
  assert.equal(oversized.status, 413);
  assert.equal(calls, count);
  const download = await fetch(base + `/admin/content/media/${file}/file`, {
    headers: { authorization: "admin" },
  });
  assert.equal(download.status, 200);
  assert.equal(download.headers.get("content-type"), "application/pdf");
  assert.match(
    download.headers.get("content-disposition") ?? "",
    /^attachment;/u,
  );
  assert.equal(download.headers.get("x-content-type-options"), "nosniff");
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), bytes);
  const privatePublic = await fetch(
    base + `/public/content/media/${file}?public_ref=synthetic`,
  );
  assert.equal(privatePublic.status, 404);
  assert(!(await privatePublic.text().then((x) => x.includes("private PDF"))));
  const activities = await fetch(
    base + "/public/content/activities?public_ref=synthetic",
  );
  assert.equal(activities.status, 200);
  const publicBody = await activities.json();
  assert.ok(
    typeof publicBody === "object" &&
      publicBody !== null &&
      "data" in publicBody,
  );
  assert.deepEqual(publicBody.data, { activities: [] });
  assert.equal(
    (await fetch(base + "/public/content/activities?public_ref=unknown"))
      .status,
    403,
  );
  for (const [path, status] of [
    ["/admin/content/activities", 400],
    [`/admin/content/activities/${file}/command`, 409],
  ] as const) {
    const r = await fetch(base + path, {
      method: "POST",
      headers: { authorization: "admin", "content-type": "application/json" },
      body: JSON.stringify(
        status === 409
          ? { version: 1, action: "PUBLISH", confirmed: true }
          : {},
      ),
    });
    assert.equal(r.status, status);
    assert(!(await r.text().then((s) => s.includes("PRIVATE_"))));
  }
  broken = true;
  const failed = await fetch(base + "/admin/content", {
    headers: { authorization: "admin" },
  });
  assert.equal(failed.status, 503);
  assert(!(await failed.text().then((x) => x.includes("PRIVATE_"))));
  const legacy = await createApiApp();
  await legacy.listen(0, "127.0.0.1");
  t.after(() => legacy.close());
  const other =
    "http://127.0.0.1:" +
    (legacy.getHttpServer().address() as AddressInfo).port;
  assert.equal((await fetch(other + "/admin/content")).status, 404);
});
