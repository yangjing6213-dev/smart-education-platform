/* global Request, Response */
import assert from "node:assert/strict";
import test from "node:test";
import { randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { ProviderStore } from "../src/app/api/admin/model-providers/store.mjs";
import { makeHandler } from "../src/app/api/admin/model-providers/handler.mjs";
import { probe } from "../src/app/api/admin/model-providers/providers.mjs";

const tenant = "00000000-0000-4000-8000-000000000001";
const actor = "00000000-0000-4000-8000-000000000002";
const account = {
  actor_id: actor,
  account_status: "ACTIVE",
  memberships: [
    {
      tenant_id: tenant,
      status: "ACTIVE",
      capabilities: ["memberships:manage", "learning:institution-setting"],
    },
  ],
};
const input = {
  id: "ark",
  chatModel: "sample-chat",
  imageModel: "sample-image",
  workspaceId: "",
  enabled: true,
  revision: 0,
  apiKey: "synthetic-fake-token",
};
const url = "https://site.example/api/admin/model-providers";
function req(method, body, origin = "https://site.example") {
  return new Request(url, {
    method,
    headers: { host: "site.example", origin, "content-type": "application/json" },
    body: body && JSON.stringify(body),
  });
}
function setup(t, auth = account) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const store = new ProviderStore(db, randomBytes(32));
  const calls = [];
  const handle = makeHandler({
    identity: async () => ({ status: 200, account: auth }),
    store: () => store,
    transport: async (endpoint, opts) => {
      calls.push([endpoint, opts]);
      return Response.json(
        endpoint.endsWith("/images/generations")
          ? { data: [{ url: "https://images.example/sample" }] }
          : { choices: [{ message: { content: "OK" } }] },
      );
    },
  });
  return { db, store, calls, handle };
}
test("saves configuration encrypted, scopes by tenant and rejects stale writes", async (t) => {
  const { db, handle, store, calls } = setup(t);
  const saved = await handle(req("PUT", input));
  assert.equal(saved.status, 200);
  const text = await saved.text();
  assert.ok(!text.includes(input.apiKey));
  assert.equal(JSON.parse(text).data.providers.find((p) => p.id === "ark").hasKey, true);
  assert.ok(
    !JSON.stringify(db.prepare("SELECT * FROM provider_config").all()).includes(input.apiKey),
  );
  assert.equal(store.list(actor).find((p) => p.id === "ark").hasKey, false);
  assert.equal((await handle(req("PUT", input))).status, 409);
  const { apiKey, ...change } = input;
  assert.equal((await handle(req("PUT", { ...change, revision: 1 }))).status, 200);
  assert.equal(calls.length, 0);
  assert.equal(
    (await handle(req("POST", { id: "ark", capability: "image", revision: 2 }))).status,
    200,
  );
  assert.equal(calls[0][0], "https://ark.cn-beijing.volces.com/api/v3/images/generations");
  assert.equal(calls[0][1].headers.authorization, "Bearer " + apiKey);
  assert.equal(calls[0][1].redirect, "error");
  assert.equal(
    (await handle(req("POST", { id: "ark", capability: "image", revision: 2 }))).status,
    429,
  );
});
test("rejects other origins, untrusted inputs and nonadministrators", async (t) => {
  const { handle } = setup(t);
  assert.equal((await handle(req("PUT", input, "https://elsewhere.example"))).status, 403);
  for (const bad of [
    { ...input, url: "https://elsewhere.example" },
    { ...input, id: "deepseek" },
    { ...input, id: "bailian", workspaceId: "foo.example" },
  ])
    assert.equal((await handle(req("PUT", bad))).status, 400);
  const { handle: denied } = setup(t, {
    ...account,
    memberships: [{ ...account.memberships[0], capabilities: ["binding:read"] }],
  });
  assert.equal((await denied(req("GET"))).status, 403);
});

test("uses the mainland hosts and native response shape for each protocol", async () => {
  const config = { chatModel: "demo-chat", imageModel: "demo-image", workspaceId: "ws-example" };
  for (const [id, capability, expected] of [
    ["deepseek", "chat", "https://api.deepseek.com/chat/completions"],
    ["ark", "chat", "https://ark.cn-beijing.volces.com/api/v3/chat/completions"],
    [
      "bailian",
      "chat",
      "https://ws-example.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/chat/completions",
    ],
    [
      "bailian",
      "image",
      "https://ws-example.cn-beijing.maas.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation",
    ],
  ]) {
    await probe({ ...config, id }, capability, "synthetic-token", async (endpoint, opts) => {
      assert.equal(endpoint, expected);
      const body = JSON.parse(opts.body);
      if (capability === "chat") {
        assert.equal(body.model, "demo-chat");
        assert.ok(body.messages[0].content);
      } else {
        assert.ok(body.input.messages[0].content[0].text);
        assert.equal(body.parameters.n, 1);
      }
      return Response.json(
        capability === "chat"
          ? { choices: [{ message: { content: "OK" } }] }
          : {
              output: {
                choices: [{ message: { content: [{ image: "https://images.example/probe" }] } }],
              },
            },
      );
    });
  }
  await assert.rejects(
    probe({ ...config, id: "deepseek" }, "chat", "unused", async () =>
      Response.json({ error: "fake-secret" }),
    ),
  );
});

test("excludes shared administrators unless also authorized by the operator list", async () => {
  const handle = makeHandler({
    identity: async () => ({ status: 200, account }),
    operatorAllowed: () => false,
    store: () => assert.fail("authorization must precede opening secret storage"),
  });
  assert.equal((await handle(req("GET"))).status, 403);
});

test("rotation uses the replacement secret and disabling prevents further probes", async (t) => {
  const { handle, calls } = setup(t);
  assert.equal((await handle(req("PUT", input))).status, 200);
  const changed = { ...input, apiKey: "new-synthetic-token", revision: 1 };
  assert.equal((await handle(req("PUT", changed))).status, 200);
  assert.equal(
    (await handle(req("POST", { id: "ark", capability: "chat", revision: 2 }))).status,
    200,
  );
  assert.equal(calls[0][1].headers.authorization, "Bearer new-synthetic-token");
  assert.equal((await handle(req("PUT", { ...changed, revision: 2, enabled: false }))).status, 200);
  assert.equal(
    (await handle(req("POST", { id: "ark", capability: "chat", revision: 3 }))).status,
    409,
  );
  assert.equal(calls.length, 1);
});
