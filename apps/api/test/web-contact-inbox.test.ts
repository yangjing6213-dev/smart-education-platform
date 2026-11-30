import assert from "node:assert/strict";
import test from "node:test";
import type { AddressInfo } from "node:net";
import type { TrustedAuthResult } from "@student-care/auth";
import { parseWebContactInbox, parseWebContactInput, type WebContactInput } from "@student-care/contracts";
import { createApiApp } from "../src/nest/api-app.js";
import type { WebContactOperations } from "../src/nest/web-contact.module.js";

const tenantId = "00000000-0000-4000-8000-000000000001";
const campusId = "00000000-0000-4000-8000-000000000002";
const otherCampusId = "00000000-0000-4000-8000-000000000003";
const actorId = "00000000-0000-4000-8000-000000000004";
const input = {
  request_id: "00000000-0000-4000-8000-000000000005",
  contact_name: "合成联系人",
  phone: "19900000000",
  topic: "care",
  consent: true,
} as const;

test("public contact writes are scoped and private, and only authorized administrators receive them", async (t) => {
  let auth: TrustedAuthResult | undefined;
  let createCalls = 0;
  let expectedInput: WebContactInput = input;
  const operations: WebContactOperations = {
    submit: async (scope, contact) => {
      assert.deepEqual(scope, { tenantId, campusId });
      assert.deepEqual(contact, expectedInput);
      createCalls += 1;
      return "ACCEPTED";
    },
    list: async (scopes) => {
      if (scopes.some((scope) => scope.tenantId === tenantId && scope.campusId === campusId)) {
        return [{ id: input.request_id, contact_name: input.contact_name, phone: input.phone, topic: expectedInput.topic,
          received_at: "2026-11-30T01:23:45.000Z" }];
      }
      return [];
    },
  };
  const app = await createApiApp({
    getTrustedAuthResult: () => auth,
    getPublicMealScope: (request) => request.query.public_ref === "synthetic-contact" ? { tenantId, campusId } : undefined,
    webContactOperations: operations,
  });
  t.after(() => app.close());
  await app.listen(0, "127.0.0.1");
  const base = "http://127.0.0.1:" + (app.getHttpServer().address() as AddressInfo).port;
  const publicRoute = "/public/contact-requests?public_ref=synthetic-contact";
  const inbox = "/admin/contact-inbox";
  const send = (data: object, path = publicRoute) => fetch(base + path, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data),
  });
  const signIn = (capabilities: TrustedAuthResult["memberships"][number]["capabilities"], campus: string) => {
    auth = {
      trusted: true,
      session: { trusted: true, status: "ACTIVE", actor_id: actorId, expires_at: "2099-01-01T00:00:00.000Z" },
      identity: { actor_id: actorId, display_name: "合成收件人" },
      memberships: [{ tenant_id: tenantId, campus_ids: [campus], capabilities, status: "ACTIVE" }],
    };
  };

  assert.equal((await send({ ...input, consent: false })).status, 400);
  assert.equal((await send({ ...input, phone: "123" })).status, 400);
  assert.equal((await send({ ...input, campus_id: otherCampusId })).status, 400);
  assert.equal((await send(input, publicRoute + "&campus_id=" + otherCampusId)).status, 400);
  assert.equal((await send(input, "/public/contact-requests?public_ref=unknown")).status, 403);
  assert.equal((await send({ ...input, topic: "unknown" })).status, 400);
  assert.equal(createCalls, 0);
  const accepted = await send(input);
  assert.equal(accepted.status, 201);
  assert.deepEqual(await accepted.json(), { data: { accepted: true } });
  assert.equal(createCalls, 1);

  assert.equal((await fetch(base + publicRoute)).status, 404);
  assert.equal((await fetch(base + inbox)).status, 401);
  signIn(["identity:read", "binding:apply"], campusId);
  assert.equal((await fetch(base + inbox)).status, 403);
  signIn(["identity:read", "memberships:manage"], otherCampusId);
  assert.deepEqual(await (await fetch(base + inbox)).json(), { data: { messages: [] } });
  signIn(["identity:read", "memberships:manage"], campusId);
  assert.equal((await fetch(base + inbox + "?campus_id=" + otherCampusId)).status, 400);
  const result = await fetch(base + inbox);
  assert.equal(result.status, 200);
  assert.match(result.headers.get("cache-control") ?? "", /no-store/u);
  const resultBody = await result.json() as { data?: unknown };
  const messages = parseWebContactInbox(resultBody.data);
  assert.ok(messages);
  assert.equal(messages[0]?.contact_name, input.contact_name);
  assert.equal(messages[0]?.phone, input.phone);

  for (const topic of ["fees", "manage", "educate", "other"]) {
    const contact = parseWebContactInput({ ...input, topic });
    assert.ok(contact, "新增咨询方向应通过统一输入校验：" + topic);
    expectedInput = contact;
    assert.equal((await send(contact)).status, 201, topic);
    const response = await fetch(base + inbox);
    assert.equal(response.status, 200);
    const parsed = parseWebContactInbox((await response.json() as { data: unknown }).data);
    assert.equal(parsed?.[0]?.topic, topic, "收件列表应保留咨询方向");
  }

});
