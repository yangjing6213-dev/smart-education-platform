import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { URL } from "node:url";
import test from "node:test";
import { InviteSession } from "../src/auth/invite-session.ts";
import {
  OrganizationAccess,
  routeFeature,
  reminder,
  licenseErrorMessage,
} from "../src/organization/access.ts";
import {
  PublicEntry,
  entryFromQuery,
  sharePath,
  officialEntryParameters,
} from "../src/organization/public-entry.ts";

const orgA = {
  id: "00000000-0000-4000-8000-000000000a01",
  slug: "campus-a",
  name: "模拟甲校",
  role: "INSTITUTION_ADMIN",
  publicRef: "campus_a",
};
const orgB = {
  id: "00000000-0000-4000-8000-000000000b01",
  slug: "campus-b",
  name: "模拟乙校",
  role: "GUARDIAN",
  publicRef: "campus_b",
};
const capabilities = {
  [orgA.id]: ["memberships:manage"],
  [orgB.id]: ["binding:apply", "binding:read"],
};
const license = (org, status = "ACTIVE", features = ["core", "fees", "attendance"]) => ({
  organizationId: org.id,
  name: org.name,
  status,
  brand: { name: org.name },
  ...(org === orgA
    ? {
        features,
        plan: "STANDARD",
        endsAt: "2099-01-02T02:00:00Z",
        remainingDays: 7,
        contact: "产品服务台",
      }
    : {}),
});
const ok = (data) => ({ statusCode: 200, data: { data } });
const token = "a".repeat(43);
const delay = () => {
  let complete;
  const pending = new Promise((resolve) => {
    complete = resolve;
  });
  return { pending, complete };
};
function harness(orgs = [orgA, orgB]) {
  let selectedId = null,
    saved = null,
    resets = 0;
  const calls = [],
    statuses = new Map(orgs.map((o) => [o.id, license(o)]));
  const access = new OrganizationAccess(() => {
    resets++;
  });
  const env = { later: undefined, failContext: false, deniedCode: "" };
  const session = new InviteSession({
    baseUrl: "http://127.0.0.1:4300",
    allowLocalHttp: true,
    organizations: access,
    sessionStore: {
      load: () => saved,
      save: (s) => {
        saved = s;
      },
      clear: () => {
        saved = null;
      },
    },
    request: async (url, options) => {
      const path = new URL(url).pathname,
        id = options.headers["x-organization-selection"];
      calls.push({ path, id, data: options.data });
      if (path === "/identity/login")
        return ok({
          access_token: token,
          token_type: "Bearer",
          expires_at: "2099-01-01T00:00:00Z",
        });
      if (path === "/identity/logout") return ok({});
      if (path === "/licensing/context") {
        if (env.failContext)
          return { statusCode: 503, data: { error: { code: "LICENSE_UNAVAILABLE" } } };
        return ok({ owner: false, organizations: orgs, selectedId });
      }
      if (path === "/licensing/select") {
        if (options.data.organizationId === env.reloginFor)
          return { statusCode: 409, data: { error: { code: "ORGANIZATION_RELOGIN_REQUIRED" } } };
        selectedId = options.data.organizationId;
        return ok({ selectedId });
      }
      if (path === "/licensing/entry-code") {
        const o = orgs.find((v) => v.id === id);
        return options.method === "GET"
          ? ok({
              page: "pages/visitor/home/index",
              scene: o.slug,
              path: "/pages/visitor/home/index?slug=" + o.slug,
              officialCodeAvailable: !!env.officialImage,
            })
          : ok({ mimeType: "image/png", imageBase64: env.officialImage });
      }
      if (path === "/licensing/status") return ok(statuses.get(id));
      if (path === "/licensing/redeem") {
        statuses.set(id, license(orgs.find((o) => o.id === id)));
        return ok(statuses.get(id));
      }
      if (path === "/me")
        return ok({
          actor_id: "00000000-0000-4000-8000-000000000901",
          display_name: "模拟成员",
          memberships: orgs.map((o) => ({
            tenant_id: o.id,
            status: "ACTIVE",
            capabilities: capabilities[o.id],
          })),
        });
      if (env.deniedCode) return { statusCode: 403, data: { error: { code: env.deniedCode } } };
      return env.later ? env.later.pending : ok({ org: id });
    },
  });
  return {
    access,
    session,
    env,
    statuses,
    calls,
    orgs,
    get resets() {
      return resets;
    },
  };
}
test("single verified membership enters automatically and private identity uses only that organization's roles", async () => {
  const h = harness([orgB]);
  assert.deepEqual((await h.session.login("synth", "fixture")).roles, ["PARENT"]);
  assert.equal(h.access.state.selected.id, orgB.id);
  assert.deepEqual(await h.session.getAuthenticated("/parent/notices"), { org: orgB.id });
  assert.equal(h.calls.find((c) => c.path === "/me").id, orgB.id);
});
test("multiple or zero memberships have no default private workbench and no private request", async () => {
  for (const orgs of [[], [orgA, orgB]]) {
    const h = harness(orgs);
    const result = await h.session.login("synth", "fixture");
    assert.equal(result.status, "READY");
    assert.deepEqual(result.roles, []);
    assert.strictEqual(h.access.state.selected, null);
    await assert.rejects(h.session.getAuthenticated("/parent/notices"));
    assert.equal(
      h.calls.some((c) => c.path === "/me" || c.path === "/parent/notices"),
      false,
    );
  }
});
test("switch and logout discard old selection, requests, delayed forms, and mixed role identity", async () => {
  const h = harness();
  await h.session.login("synth", "fixture");
  await h.session.selectOrganization(orgA.id);
  assert.deepEqual(h.session.snapshot.roles, ["ADMIN"]);
  const page = h.session.bindOrganizationPage();
  const wait = delay();
  h.env.later = wait;
  const old = page.getAuthenticated("/admin/classes");
  h.env.later = undefined;
  await h.session.selectOrganization(orgB.id);
  assert.deepEqual(h.session.snapshot.roles, ["PARENT"]);
  const calls = h.calls.length;
  await assert.rejects(page.postAuthenticated("/identity/account", { old: "draft" }));
  assert.equal(h.calls.length, calls);
  wait.complete(ok({ note: "old" }));
  await assert.rejects(old);
  assert.ok(h.resets > 0);
  assert.deepEqual(await h.session.getAuthenticated("/parent/notices"), { org: orgB.id });
  await h.session.logout();
  assert.equal(h.access.state.selected, null);
  assert.equal(h.access.state.organizations.length, 0);
});
test("a refused switch preserves the current organization but invalidates old page requests", async () => {
  const h = harness();
  await h.session.login("synth", "fixture");
  await h.session.selectOrganization(orgA.id);
  const page = h.session.bindOrganizationPage();
  const pending = delay();
  h.env.later = pending;
  const late = page.getAuthenticated("/admin/classes");
  h.env.later = undefined;
  h.env.reloginFor = orgB.id;
  await assert.rejects(h.session.selectOrganization(orgB.id), {
    statusCode: 409,
    code: "ORGANIZATION_RELOGIN_REQUIRED",
  });
  pending.complete(ok({ org: orgA.id }));
  await assert.rejects(late);
  assert.equal(h.access.state.selected?.id, orgA.id);
  assert.deepEqual(h.session.snapshot.roles, ["ADMIN"]);
  assert.deepEqual(await h.session.getAuthenticated("/admin/classes"), { org: orgA.id });
  assert.equal(h.calls.some((call) => call.id === orgB.id), false);
  await h.session.logout();
  h.env.reloginFor = undefined;
  await h.session.login("synth", "fixture");
  await h.session.selectOrganization(orgB.id);
  assert.deepEqual(h.session.snapshot.roles, ["PARENT"]);
  assert.deepEqual(await h.session.getAuthenticated("/parent/notices"), { org: orgB.id });
});
test("restricted or unknown licensing blocks business and preserves recovery credentials", async () => {
  for (const state of ["UNACTIVATED", "EXPIRED", "SUSPENDED", "REVOKED", "UNAVAILABLE"]) {
    const org = state === "UNAVAILABLE" ? orgB : orgA;
    const h = harness([org]);
    h.statuses.set(org.id, license(org, state));
    assert.equal((await h.session.login("synth", "fixture")).status, "READY");
    await assert.rejects(h.session.getAuthenticated("/identity/account"));
    assert.equal(
      h.calls.some((c) => c.path === "/identity/account"),
      false,
    );
    if (["UNACTIVATED", "EXPIRED"].includes(state)) {
      await h.session.redeemOrganizationCode(
        "SYNTHETIC-ONLY",
        "00000000-0000-4000-8000-000000000111",
      );
      assert.equal(h.access.state.license.status, "ACTIVE");
    } else {
      await assert.rejects(
        h.session.redeemOrganizationCode("SYNTHETIC-ONLY", "00000000-0000-4000-8000-000000000111"),
      );
      assert.equal(
        h.calls.some((c) => c.path === "/licensing/redeem"),
        false,
      );
    }
  }
  const h = harness([orgA]);
  await h.session.login("synth", "fixture");
  h.env.failContext = true;
  await h.session.restore();
  await assert.rejects(h.session.getAuthenticated("/admin/classes"));
  assert.equal(h.access.state.problem, "UNVERIFIED");
});
test("range checks distinguish teacher attendance, fees and school care, including server denials", async () => {
  const h = harness([orgA]);
  h.statuses.set(orgA.id, license(orgA, "ACTIVE", ["core"]));
  await h.session.login("synth", "fixture");
  assert.equal(routeFeature("/staff/attendance-records"), "core");
  assert.equal(routeFeature("/admin/teacher-attendance/settings"), "attendance");
  assert.equal(routeFeature("/parent/fees/collections"), "fees");
  await assert.rejects(h.session.getAuthenticated("/admin/fees"));
  assert.equal(
    h.calls.some((c) => c.path === "/admin/fees"),
    false,
  );
  h.env.deniedCode = "ORGANIZATION_SUSPENDED";
  await assert.rejects(h.session.getAuthenticated("/admin/classes"));
  const count = h.calls.length;
  await assert.rejects(h.session.getAuthenticated("/admin/classes"));
  assert.equal(h.calls.length, count);
  assert.match(licenseErrorMessage("INVALID_CREDENTIAL"), /授权码/);
  assert.match(reminder(7), /7 天/);
  assert.equal(reminder(31), "");
});
test("stale identities and role capabilities cannot repopulate a removed organization", async () => {
  const h = harness();
  await h.session.login("synth", "fixture");
  await h.session.selectOrganization(orgA.id);
  h.orgs.splice(0, 1);
  await h.session.restore();
  assert.notEqual(h.access.state.selected?.id, orgA.id);
  assert.equal(h.session.snapshot.roles.includes("ADMIN"), false);
});
test("public entry treats scene, sharing, public refs and missing context separately; bad links never fall back", async () => {
  assert.deepEqual(entryFromQuery({ scene: "s%3Dcampus-b" }), { kind: "slug", value: "campus-b" });
  assert.deepEqual(entryFromQuery({ slug: "campus-b" }), { kind: "slug", value: "campus-b" });
  assert.equal(entryFromQuery({ scene: "%ZZ" }).kind, "invalid");
  assert.equal(entryFromQuery({ slug: "wrong!", public_ref: "first" }).kind, "invalid");
  assert.equal(entryFromQuery({ scene: "campus-a", slug: "campus-b" }).kind, "invalid");
  assert.equal(entryFromQuery({ public_ref: "public_a" }).kind, "ref");
  assert.equal(entryFromQuery({}).kind, "legacy");
  assert.deepEqual(officialEntryParameters("campus-b"), {
    scene: "campus-b",
    page: "pages/visitor/home/index",
  });
  assert.throws(() => officialEntryParameters("a".repeat(33)));
  assert.equal(sharePath("campus-b"), "/pages/visitor/home/index?slug=campus-b");
  const slow = delay(),
    paths = [];
  const pub = new PublicEntry(async (path) => {
    paths.push(path);
    if (path.endsWith("campus-a")) return slow.pending;
    return {
      ...orgB,
      available: false,
      brand: { phone: "模拟服务台", hero: "https://example.invalid/wrong.jpg" },
    };
  });
  const older = pub.open(entryFromQuery({ slug: "campus-a" }));
  await pub.open(entryFromQuery({ slug: "campus-b" }));
  slow.complete({ ...orgA, available: true, brand: {} });
  await older;
  assert.equal(pub.state.organization.id, orgB.id);
  assert.equal(pub.state.organization.available, false);
  assert.equal(pub.state.organization.brand.hero, undefined);
  await pub.open(entryFromQuery({ slug: "bad?" }));
  assert.equal(pub.state.organization, null);
  assert.equal(paths.length, 2);
});

test("Mini maps only server-approved public brand paths to the configured display origin", async () => {
  const { parseBrand } = await import("../src/organization/access.ts");
  const { brandAssetUrl } = await import("../src/organization/public-entry.ts");
  const brand = parseBrand({ logo: "/assets/org-b/logo.png", hero: "/private/student/file.jpg" });
  assert.equal(brand.logo, "/assets/org-b/logo.png");
  assert.equal(brand.hero, undefined);
  assert.equal(
    brandAssetUrl(brand.logo, "https://assets.example.invalid", false),
    "https://assets.example.invalid/assets/org-b/logo.png",
  );
  assert.equal(
    brandAssetUrl("/assets/org-b/logo.png", "http://127.0.0.1:44731", true),
    "http://127.0.0.1:44731/assets/org-b/logo.png",
  );
  assert.equal(
    brandAssetUrl("//other.invalid/logo.png", "https://assets.example.invalid", false),
    "",
  );
});
test("server feature and member-service codes remain blocked on repeated private calls", async () => {
  const h = harness([orgB]);
  await h.session.login("fixture", "fixture");
  h.env.deniedCode = "FEATURE_UNAVAILABLE";
  await assert.rejects(h.session.getAuthenticated("/parent/fees"));
  let calls = h.calls.length;
  await assert.rejects(h.session.getAuthenticated("/parent/fees"));
  assert.equal(calls, h.calls.length);
  h.env.deniedCode = "ORGANIZATION_UNAVAILABLE";
  await assert.rejects(h.session.getAuthenticated("/parent/notices"));
  calls = h.calls.length;
  await assert.rejects(h.session.getAuthenticated("/parent/notices"));
  assert.equal(calls, h.calls.length);
  assert.equal(h.access.state.license.status, "UNAVAILABLE");
});

test("official Mini code is shown only after the authenticated server returns the official image", async () => {
  const h = harness([orgA]);
  await h.session.login("synth", "fixture");
  const meta = await h.session.organizationEntryCode();
  assert.equal(meta.officialCodeAvailable, false);
  await assert.rejects(h.session.organizationEntryImage());
  assert.equal(h.calls.filter((x) => x.path === "/licensing/entry-code").length, 2);
  h.env.officialImage = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]).toString(
    "base64",
  );
  assert.match(await h.session.organizationEntryImage(), /^data:image\/png;base64,iVBOR/);
  h.env.officialImage = "YmFk";
  await assert.rejects(h.session.organizationEntryImage());
});

test("server verification controls license expiry and a changed feature can be used after rechecking", async () => {
  const h = harness([orgB]);
  await h.session.login("f", "f");
  h.env.deniedCode = "FEATURE_UNAVAILABLE";
  await assert.rejects(h.session.getAuthenticated("/parent/fees"));
  h.env.deniedCode = "";
  await h.session.restore();
  assert.equal((await h.session.getAuthenticated("/parent/fees")).org, orgB.id);
  const a = harness([orgA]);
  a.statuses.set(orgA.id, { ...license(orgA), endsAt: "2000-01-01T00:00:00Z" });
  await a.session.login("f", "f");
  a.env.deniedCode = "LICENSE_EXPIRED";
  await assert.rejects(a.session.getAuthenticated("/admin/classes"));
  assert.equal(a.calls.filter((c) => c.path === "/admin/classes").length, 1);
  assert.equal(a.access.state.license.status, "EXPIRED");
});

test("teacher workbench receives its attendance availability without requiring package details", async () => {
  const teacher = { ...orgB, role: "STAFF" };
  const access = new OrganizationAccess(() => {});
  const refresh = (organization, status, attendanceEnabled) => access.refresh(async path =>
    path === "/licensing/context"
      ? { organizations: [organization], selectedId: organization.id }
      : { ...license(organization, status), attendanceEnabled });
  await refresh(teacher, "ACTIVE", true);
  assert.equal(access.state.license?.attendanceEnabled, true);
  assert.equal(access.state.license?.features, undefined);
  await refresh(teacher, "ACTIVE", false);
  assert.equal(access.state.license?.attendanceEnabled, false);
  await refresh(teacher, "UNAVAILABLE", true);
  assert.equal(access.state.license?.attendanceEnabled, false);
  await refresh(orgB, "ACTIVE", true);
  assert.equal(access.state.license?.attendanceEnabled, undefined);
});

test("a page may finish its own logout but never log out a newer organization", async () => {
  const h = harness();
  await h.session.login("synth", "fixture");
  await h.session.selectOrganization(orgA.id);
  const previous = h.session.bindOrganizationPage();
  await h.session.selectOrganization(orgB.id);
  const calls = h.calls.length;
  await assert.rejects(previous.logout(), /机构已切换/u);
  assert.equal(h.calls.length, calls);
  assert.equal(h.access.state.selected.id, orgB.id);
  const current = h.session.bindOrganizationPage();
  const result = await current.logout();
  assert.equal(result.status, "SIGNED_OUT");
  assert.equal(h.access.state.selected, null);
  assert.equal(h.calls.filter((call) => call.path === "/identity/logout").length, 1);
  await assert.rejects(current.logout(), /机构已切换/u);
  await assert.rejects(current.getAuthenticated("/parent/notices"), /机构已切换/u);
});
