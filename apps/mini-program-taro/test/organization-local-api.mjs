/* global URL, process, fetch, console */
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { InviteSession } from "../src/auth/invite-session.ts";
import { OrganizationAccess } from "../src/organization/access.ts";
import { PublicEntry, entryFromQuery } from "../src/organization/public-entry.ts";
const base = new URL(process.env.MINI_TEST_API || "http://127.0.0.1:18769");
if (base.hostname !== "127.0.0.1" || base.protocol !== "http:" || !base.port)
  throw Error("Only a dedicated loopback API can be used.");
if (!process.env.MINI_TEST_FIXTURE)
  throw Error("Pass the path of the isolated synthetic fixture via MINI_TEST_FIXTURE.");
const fixture = JSON.parse(await readFile(process.env.MINI_TEST_FIXTURE, "utf8"));
let saved = null;
const access = new OrganizationAccess(() => {});
const session = new InviteSession({
  baseUrl: base.origin,
  allowLocalHttp: true,
  organizations: access,
  sessionStore: {
    load: () => saved,
    save: (v) => {
      saved = v;
    },
    clear: () => {
      saved = null;
    },
  },
  request: async (url, options) => {
    if (new URL(url).origin !== base.origin) throw Error("Unexpected origin");
    const response = await fetch(url, {
      method: options.method,
      headers: options.headers,
      body: options.data === undefined ? undefined : JSON.stringify(options.data),
    });
    return { statusCode: response.status, data: await response.json() };
  },
});
const publicInfo = new PublicEntry((path) => session.getPublicOrganization(path));
for (const org of [fixture.a, fixture.b]) {
  const result = await publicInfo.open(entryFromQuery({ scene: org.slug }));
  assert.equal(result.organization?.id, org.id);
  assert.equal(result.organization?.available, true);
}
const multi = await session.login(fixture.multi.username, fixture.multi.password, false);
assert.equal(multi.status, "READY");
assert.deepEqual(multi.roles, []);
assert.equal(access.state.organizations.length, 2);
await session.selectOrganization(fixture.a.id);
assert.deepEqual(session.snapshot.roles, ["ADMIN"]);
const stale = session.bindOrganizationPage();
const status = access.state.license;
assert.equal(status.status, "ACTIVE");
assert.ok(Array.isArray(status.features));
const identity = await stale.getAuthenticated("/me");
assert.deepEqual([...new Set(identity.memberships.map((m) => m.tenant_id))], [fixture.a.id]);
await session.selectOrganization(fixture.b.id);
assert.deepEqual(session.snapshot.roles, ["PARENT"]);
assert.equal(access.state.license.features, undefined);
await assert.rejects(stale.getAuthenticated("/me"));
const other = await session.getAuthenticated("/me");
assert.deepEqual([...new Set(other.memberships.map((m) => m.tenant_id))], [fixture.b.id]);
await session.logout();
await assert.rejects(session.getAuthenticated("/me"));
const single = await session.login(fixture.a.admin.username, fixture.a.admin.password, false);
assert.deepEqual(single.roles, ["ADMIN"]);
assert.equal(access.state.selected.id, fixture.a.id);
assert.ok(Array.isArray(await session.licenseHistory()));
await session.logout();
console.log(
  "PASS: two public scenes, multi-membership, selected A/B identity, role-specific status, stale-request rejection, single membership, admin history and logout against local Nest.",
);

if (process.env.MINI_TEST_MUTATE === "isolated-synthetic") {
  async function post(path, body, token) {
    const res = await fetch(new URL(path, base.origin), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(body),
    });
    const payload = await res.json();
    if (!res.ok)
      throw Error(
        "Local fixture operation " +
          path.split("/").pop() +
          " failed: " +
          res.status +
          " " +
          (payload.error?.code || "UNKNOWN"),
      );
    return payload.data;
  }
  const owner = await post("/licensing/owner/login", {
    username: fixture.owner.username,
    password: fixture.owner.password,
  });
  const ownerToken = owner.access_token;
  const tag = randomBytes(8).toString("hex");
  const org = await post(
    "/licensing/owner/organizations",
    { name: "模拟小程序授权校", slug: "mini-" + tag, requestId: randomUUID() },
    ownerToken,
  );
  const ownerPath = "/licensing/owner/organizations/" + org.id;
  const invite = await post(ownerPath + "/invites", { requestId: randomUUID() }, ownerToken);
  const username = "mini-" + tag,
    password = randomBytes(19).toString("hex") + "A1";
  await post("/licensing/invites/accept", {
    token: invite.token,
    requestId: randomUUID(),
    username,
    password,
    displayName: "模拟小程序管理员",
  });
  await session.login(username, password, false);
  assert.equal(access.state.license.status, "UNACTIVATED");
  await assert.rejects(session.getAuthenticated("/admin/classes"));
  const issue = (kind) =>
    post(
      ownerPath + "/codes",
      {
        kind,
        days: 30,
        redeemBy: new Date(Date.now() + 86400_000).toISOString(),
        features: ["core"],
        requestId: randomUUID(),
      },
      ownerToken,
    );
  const activation = await issue("ACTIVATE");
  await session.redeemOrganizationCode(activation.code, randomUUID());
  assert.equal(access.state.license.status, "ACTIVE");
  const ends = Date.parse(access.state.license.endsAt),
    renew = await issue("RENEW");
  await session.redeemOrganizationCode(renew.code, randomUUID());
  assert.ok(Date.parse(access.state.license.endsAt) > ends);
  await assert.rejects(session.getAuthenticated("/admin/fees"));
  await post(
    ownerPath + "/state",
    { action: "SUSPEND", reason: "局部合成验收", requestId: randomUUID() },
    ownerToken,
  );
  await session.checkOrganization();
  assert.equal(access.state.license.status, "SUSPENDED");
  await assert.rejects(session.getAuthenticated("/admin/classes"));
  await post(
    ownerPath + "/state",
    { action: "RESUME", reason: "局部合成验收", requestId: randomUUID() },
    ownerToken,
  );
  await session.restore();
  assert.equal(access.state.license.status, "ACTIVE");
  await post(
    ownerPath + "/state",
    { action: "REVOKE", reason: "局部合成验收", requestId: randomUUID() },
    ownerToken,
  );
  await session.checkOrganization();
  assert.equal(access.state.license.status, "REVOKED");
  await assert.rejects(session.getAuthenticated("/admin/classes"));
  assert.equal(
    (await publicInfo.open({ kind: "slug", value: org.slug })).organization?.available,
    false,
  );
  assert.ok((await session.licenseHistory()).length >= 5);
  const metadata = await session.organizationEntryCode();
  assert.equal(metadata.officialCodeAvailable, false);
  await session.logout();
  await post("/licensing/owner/logout", {}, ownerToken);
  console.log(
    "PASS: isolated invitation, activation, renewal, feature limit, suspension, resume, revocation, history, public closure and unconfigured official Mini code.",
  );
}
