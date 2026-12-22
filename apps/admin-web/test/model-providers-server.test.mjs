/* global Request, Response, URL */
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
    headers: { host: "site.example", origin, "content-type": "application/json",
      cookie: "student_care_session=" + "S".repeat(43) },
    body: body && JSON.stringify(body),
  });
}
function setup(t, auth = account, options = {}) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const store = new ProviderStore(db, randomBytes(32));
  const calls = [];
  const handle = makeHandler({
    identity: async () => ({ status: 200, account: auth }),
    store: () => store,
    operatorAllowed: (org, user) => org === tenant && user === actor,
    ...options,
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

test("published model menus include uses, support saved custom IDs and send probes only to the selected provider", async (t) => {
  const { handle, calls } = setup(t);
  const providers = (await (await handle(req("GET"))).json()).data.providers;
  const targets = {
    deepseek: "https://api.deepseek.com/chat/completions",
    bailian: "https://ws-model.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/chat/completions",
    ark: "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
    zhipu: "https://open.bigmodel.cn/api/paas/v4/chat/completions",
    tokenhub: "https://tokenhub.tencentmaas.com/v1/chat/completions",
    siliconflow: "https://api.siliconflow.cn/v1/chat/completions",
  };
  assert.deepEqual(providers.map(row => row.id), Object.keys(targets));
  for (const row of providers) {
    assert.ok(row.models.length >= 2 && row.models.every(m => m.id && m.purpose));
    assert.equal(new Set(row.models.map(m => m.id)).size, row.models.length);
    assert.equal(row.updatedAt, null);
    const id = row.id;
    const value = { ...input, id, chatModel: row.models[0].id, imageModel: "",
      workspaceId: id === "bailian" ? "ws-model" : "" };
    if (!row.capabilities.includes("image"))
      assert.equal((await handle(req("PUT", { ...value, imageModel: "bad" }))).status, 400);
    const saved = await handle(req("PUT", value));
    assert.equal(saved.status, 200);
    const record = (await saved.json()).data.providers.find(r => r.id === id);
    assert.ok(record.updatedAt > 0 && record.hasKey && record.revision === 1);
    assert.equal((await handle(req("POST", { id, capability: "chat", revision: 1 }))).status, 200);
    const [target, init] = calls.at(-1);
    assert.equal(target, targets[id]);
    assert.equal(JSON.parse(init.body).model, value.chatModel);
    assert.equal(init.redirect, "error");
    assert.equal((await handle(req("PUT", { ...value, chatModel: "legacy-endpoint-123", revision: 1 }))).status, 200);
  }
  assert.equal(calls.length, providers.length);
  for (const chatModel of ["https://invalid.test", "thing/../thing", "/model", "bad name"])
    assert.equal((await handle(req("PUT", { ...input, revision: 2, id: "siliconflow", imageModel: "", chatModel }))).status, 400);
});

const reveal = { action: "reveal", id: "ark", revision: 1, currentPassword: "synthetic-proof" };
test("only an explicit one-record reveal after scoped reauthentication returns a key, without testing, cache or plaintext audit", async t => {
  let mode = "wrong";
  let checks = 0;
  const { handle, calls, db } = setup(t, account, {
    apiOrigin: () => new URL("https://auth.example"),
    identityTransport: async (target, init) => {
      checks++;
      assert.equal(String(target), "https://auth.example/identity/account/verify-model-access");
      assert.equal(init.redirect, "error");
      assert.equal(init.cache, "no-store");
      assert.equal(init.headers["x-organization-selection"], tenant);
      assert.ok(init.headers.authorization.startsWith("Bearer "));
      assert.deepEqual(Object.keys(JSON.parse(init.body)), ["current_password"]);
      if (mode === "wrong") return Response.json({ error: { code: "REAUTH_FAILED" } }, {status:401});
      if (mode === "limit") return Response.json({}, {status:429});
      return Response.json({ data: { verified: true, actor_id: mode === "other" ? tenant : actor, tenant_id: tenant } });
    },
  });
  await handle(req("PUT", input));
  for (const value of [{ ...reveal, currentPassword: "" }, { ...reveal, tenant }, { ...reveal, capability: "chat" }])
    assert.equal((await handle(req("POST", value))).status, 400);
  assert.equal((await handle(req("POST", reveal, "https://elsewhere.example"))).status, 403);
  assert.equal((await handle(req("POST", { ...reveal, revision: 2 }))).status, 409);
  assert.equal(checks, 0);
  for (const [behavior, status] of [["wrong",422],["limit",429],["other",403]]) {
    mode = behavior;
    const res = await handle(req("POST", reveal));
    assert.equal(res.status, status);
    assert.equal((await res.text()).includes(input.apiKey), false);
  }
  mode = "ok";
  const res = await handle(req("POST", reveal));
  assert.equal(res.status, 200);
  assert.match(res.headers.get("cache-control"), /no-store/);
  const result = (await res.json()).data;
  assert.deepEqual(Object.keys(result), ["apiKey"]);
  assert.ok(result.apiKey === input.apiKey);
  assert.equal(calls.length, 0);
  assert.equal((await (await handle(req("GET"))).text()).includes(input.apiKey), false);
  const events = db.prepare("SELECT * FROM provider_events").all();
  assert.equal(events.filter(e=>e.action==="reveal" && e.tenant===tenant && e.actor===actor).length,1);
  assert.ok(!JSON.stringify(events).includes(input.apiKey) && !JSON.stringify(events).includes(reveal.currentPassword));
});

test("reveal is refused without an operator, after rotation during reauthentication, or across tenants", async t => {
  const {handle, store} = setup(t, account, {
    apiOrigin: () => new URL("https://auth.example"),
    identityTransport: async () => {
      store.save(tenant, actor, { ...input, revision: 1, apiKey: "replacement-synthetic" });
      return Response.json({ data: { verified: true, actor_id: actor, tenant_id: tenant } });
    },
  });
  await handle(req("PUT", input));
  assert.equal((await handle(req("POST", reveal))).status, 409);
  for (const allowed of [false,true]) {
    const other = makeHandler({ identity: async () => ({ status: 200, account: {
      ...account, memberships: [{ ...account.memberships[0], tenant_id: actor }],
    } }), operatorAllowed: () => allowed, store: () => store });
    assert.equal((await other(req("POST", reveal))).status, allowed ? 409 : 403);
  }
});

test("model management requires an explicit operator grant and limits repeated password checks", async t => {
  const missing = makeHandler({
    identity: async () => ({ status: 200, account }),
    store: () => assert.fail("missing allowlist must not open storage"),
  });
  assert.equal((await missing(req("GET"))).status, 403);
  let attempts = 0;
  const { handle } = setup(t, account, {
    apiOrigin: () => new URL("https://auth.example"),
    identityTransport: async () => {
      attempts++;
      return Response.json({error:{code:"REAUTH_FAILED"}}, {status:401});
    },
  });
  await handle(req("PUT", input));
  const checks = await Promise.all(Array.from({ length: 6 }, () => handle(req("POST", reveal))));
  assert.deepEqual(checks.map(r=>r.status), [422,422,422,422,422,429]);
  assert.equal(attempts,5);
});
