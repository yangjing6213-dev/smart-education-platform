import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { LicensingStore, lockLicenseForBusiness } from "../src/modules/licensing/store.js";
import { PrismaInviteSessionStore } from "../src/nest/prisma-invite-session.store.js";
import { LicensingError } from "../src/modules/licensing/types.js";

const connectionString = process.env.LICENSING_TEST_DATABASE_URL;
const rejects = (p: Promise<unknown>, code: string) =>
  assert.rejects(p, (e: unknown) => e instanceof LicensingError && e.code === code);
const request = () => ({ requestId: randomUUID() });
const deadline = () => new Date(Date.now() + 3600_000).toISOString();
const account = () => ({
  username: "synthetic-" + randomUUID(),
  password: "Synthetic9-" + randomUUID(),
  displayName: "模拟授权管理员",
});

test(
  "isolated PostgreSQL enforces organization licensing, one-time credentials and independent identities",
  { skip: !connectionString },
  async (t) => {
    const target = new URL(connectionString!);
    assert.equal(target.hostname, "127.0.0.1");
    assert.match(target.pathname, /^\/licensing_synthetic(?:_[a-z0-9_]+)?$/);
    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
    t.after(() => db.$disconnect());
    const store = new LicensingStore(db);
    const owner = randomUUID();
    await db.user.create({ data: { id: owner, status: "ACTIVE" } });
    await db.$executeRaw`INSERT INTO licensing_platform_owners(user_id) VALUES (${owner}::uuid)`;
    assert.equal(await store.isOwner(owner), true);
    assert.deepEqual(await store.listMemberships(owner), []);
    const org = async () =>
      store.createOrganization(owner, {
        name: "模拟机构",
        slug: "syn-" + randomUUID().slice(0, 16),
        contact: "模拟开通联系人",
        ...request(),
      });
    const a = await org(),
      b = await org();
    assert.equal((await store.ownerDetail(owner, a.id)).canIssueInitialInvite, true);
    const one = await store.issueInvite(owner, a.id, request());
    const two = await store.issueInvite(owner, b.id, request());
    const signup = { ...request(), token: one.token, ...account() };
    const joined = await store.acceptInvite(null, signup);
    assert.equal((await store.ownerDetail(owner, a.id)).canIssueInitialInvite, false);
    assert.deepEqual(await store.acceptInvite(null, signup), joined);
    await rejects(store.acceptInvite(null, { ...signup, ...request() }), "INVITE_USED");
    const actor = joined.userId;
    assert.equal(await store.isOwner(actor), false);
    await store.acceptInvite(actor, { token: two.token, ...request() });
    assert.equal((await store.listMemberships(actor)).length, 2);
    assert.equal((await store.effect(a.id)).status, "UNACTIVATED");
    await rejects(store.ownerDetail(actor, a.id), "FORBIDDEN");
    const issue = (id: string, kind: "ACTIVATE" | "RENEW", days: number) =>
      store.issueCode(owner, id, {
        kind,
        days,
        redeemBy: deadline(),
        features: ["core", "fees"],
        ...request(),
      });
    const issued = {
      ...request(),
      kind: "ACTIVATE",
      days: 30,
      redeemBy: deadline(),
      features: ["core", "fees"],
    };
    const opened = await store.issueCode(owner, a.id, issued);
    assert.ok(opened.code);
    assert.deepEqual(await store.issueCode(owner, a.id, issued), { id: opened.id, replayed: true });
    await rejects(
      store.redeem(actor, b.id, { code: opened.code, ...request() }),
      "INVALID_CREDENTIAL",
    );
    const command = { code: opened.code, ...request() };
    const twins = await Promise.all([
      store.redeem(actor, a.id, command),
      store.redeem(actor, a.id, command),
    ]);
    assert.deepEqual(twins[0], twins[1]);
    const start = Date.parse(twins[0].startsAt!);
    const firstEnd = Date.parse(twins[0].endsAt!);
    assert.equal(firstEnd - start, 30 * 86400000);
    await rejects(store.redeem(actor, a.id, { ...command, ...request() }), "CODE_USED");
    const c1 = await issue(a.id, "RENEW", 7),
      c2 = await issue(a.id, "RENEW", 11);
    await Promise.all(
      [c1, c2].map((c) => store.redeem(actor, a.id, { code: c.code, ...request() })),
    );
    const renewed = await store.ownerDetail(owner, a.id);
    assert.equal(Date.parse(renewed.endsAt!) - firstEnd, 18 * 86400000);
    await rejects(
      db.$transaction((tx) => lockLicenseForBusiness(tx, a.id, "attendance")),
      "FEATURE_DISABLED",
    );
    await db.$transaction((tx) => lockLicenseForBusiness(tx, a.id, "fees"));
    await store.brand(actor, a.id, { name: "模拟甲机构", color: "#173B42", phone: "010-00000000" });
    assert.equal((await store.publicBySlug(a.slug)).brand.name, "模拟甲机构");
    assert.equal((await store.publicBySlug(b.slug)).brand.phone, undefined);
    await store.manage(owner, a.id, { action: "SUSPEND", reason: "模拟暂停", ...request() });
    const old = await store.listCodes(owner, a.id);
    assert.ok(old.every((row) => !("code" in row)));
    await rejects(
      db.$transaction((tx) => lockLicenseForBusiness(tx, a.id, "core")),
      "ORGANIZATION_SUSPENDED",
    );
    const restored = await store.manage(owner, a.id, {
      action: "RESUME",
      reason: "模拟恢复",
      ...request(),
    });
    assert.equal(restored.endsAt, renewed.endsAt);
    const stale = await issue(a.id, "RENEW", 12);
    await store.manage(owner, a.id, { action: "REVOKE", reason: "模拟撤销", ...request() });
    await rejects(
      store.redeem(actor, a.id, { code: stale.code, ...request() }),
      "ORGANIZATION_REVOKED",
    );
    const fresh = await store.manage(owner, a.id, {
      action: "REAUTHORIZE",
      reason: "模拟重新授权",
      ...request(),
    });
    assert.equal(fresh.status, "UNACTIVATED");
    assert.equal(fresh.generation, renewed.generation + 1);
    await rejects(
      store.redeem(actor, a.id, { code: stale.code, ...request() }),
      "INVALID_CREDENTIAL",
    );
    assert.ok(
      (await store.ownerHistory(owner, b.id)).some(
        (e) => e.action === "REDEEM" && e.result === "DENIED",
      ),
    );
    assert.ok(!(await store.history(actor, a.id)).some((e) => e.result === "DENIED"));
  },
);
test(
  "database lock ordering, expiration, business rollback and limited runtime grants",
  { skip: !connectionString },
  async (t) => {
    const target = new URL(connectionString!);
    assert.equal(target.hostname, "127.0.0.1");
    assert.match(target.pathname, /^\/licensing_synthetic(?:_[a-z0-9_]+)?$/);
    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
    const runtime = process.env.LICENSING_TEST_RUNTIME_DATABASE_URL;
    if (runtime) {
      const restricted = new URL(runtime);
      assert.equal(restricted.host, target.host);
      assert.equal(restricted.pathname, target.pathname);
      assert.notEqual(restricted.username, target.username);
    }
    const application = runtime
      ? new PrismaClient({ adapter: new PrismaPg({ connectionString: runtime }) })
      : db;
    t.after(async () => {
      if (application !== db) await application.$disconnect();
      await db.$disconnect();
    });
    const store = new LicensingStore(application),
      owner = randomUUID();
    await db.user.create({ data: { id: owner, status: "ACTIVE" } });
    await db.licensingPlatformOwner.create({ data: { userId: owner } });
    const makeOrg = () =>
      store.createOrganization(owner, {
        name: "模拟测试机构",
        slug: "test-" + randomUUID().slice(0, 16),
        ...request(),
      });
    const a = await makeOrg(),
      b = await makeOrg();
    const inv = await store.issueInvite(owner, a.id, request());
    const actor = (await store.acceptInvite(null, { token: inv.token, ...account(), ...request() }))
      .userId;
    const open = (org: string, kind: "ACTIVATE" | "RENEW", days = 1) =>
      store.issueCode(owner, org, {
        kind,
        days,
        features: ["core", "fees"],
        redeemBy: deadline(),
        ...request(),
      });
    const redeem = (org: string, code: string | undefined) =>
      store.redeem(actor, org, { code, ...request() });
    const first = await open(a.id, "ACTIVATE");

    await t.test(
      "issued credentials cannot substitute for each other or reveal another tenant's records",
      async () => {
        await rejects(redeem(a.id, inv.token), "INVALID_CREDENTIAL");
        await rejects(
          store.acceptInvite(actor, { token: first.code, ...request() }),
          "INVALID_CREDENTIAL",
        );
        await rejects(store.status(actor, b.id), "FORBIDDEN");
        await rejects(store.history(actor, b.id), "FORBIDDEN");
        await rejects(store.brand(actor, b.id, { name: "模拟跨机构" }), "FORBIDDEN");
        await rejects(store.voidCode(owner, b.id, first.id, request()), "NOT_FOUND");
        await rejects(store.voidInvite(owner, b.id, inv.id, request()), "NOT_FOUND");
        const bi = await store.issueInvite(owner, b.id, request());
        await store.voidInvite(owner, b.id, bi.id, request());
        await rejects(
          store.acceptInvite(actor, { token: bi.token, ...request() }),
          "INVALID_CREDENTIAL",
        );
        const late = await store.issueInvite(owner, b.id, request());
        await db.$executeRaw`UPDATE organization_admin_invitations SET expires_at=clock_timestamp() WHERE id=${late.id}::uuid`;
        await rejects(
          store.acceptInvite(actor, { token: late.token, ...request() }),
          "INVALID_CREDENTIAL",
        );
      },
    );
    await t.test(
      "database rolls the authorization and credential back if the audit insert fails",
      async () => {
        const name = "fixture_licensing_" + randomUUID().replaceAll("-", "");
        // Both generated identifiers and the validated test database are private to this synthetic test.
        await db.$executeRawUnsafe(
          "ALTER TABLE organization_authorization_events ADD CONSTRAINT " +
            name +
            " CHECK (tenant_id <> '" +
            a.id +
            "'::uuid OR action <> 'ACTIVATE') NOT VALID",
        );
        try {
          await assert.rejects(redeem(a.id, first.code));
        } finally {
          await db.$executeRawUnsafe(
            "ALTER TABLE organization_authorization_events DROP CONSTRAINT " + name,
          );
        }
        assert.equal((await store.effect(a.id)).status, "UNACTIVATED");
        assert.equal((await store.listCodes(owner, a.id))[0]?.status, "UNUSED");
        const normalized = " " + first.code!.toLowerCase().replaceAll("-", "") + " ";
        const results = await Promise.allSettled([
          redeem(a.id, normalized),
          redeem(a.id, first.code),
        ]);
        assert.equal(results.filter((v) => v.status === "fulfilled").length, 1);
        const denied = results.find((v) => v.status === "rejected");
        assert.equal(denied?.reason.code, "CODE_USED");
        const detail = await store.ownerDetail(owner, a.id);
        assert.ok(Math.abs(Date.parse(detail.startsAt!) - Date.now()) < 15_000);
        assert.equal(
          (await store.ownerHistory(owner, a.id)).filter((e) => e.action === "ACTIVATE").length,
          1,
        );
      },
    );
    await t.test(
      "authorization deadline is checked after waiting for the organization lock",
      async () => {
        const waiting = await open(a.id, "RENEW");
        let release!: () => void, started!: () => void;
        const held = new Promise<void>((r) => {
            started = r;
          }),
          gate = new Promise<void>((r) => {
            release = r;
          });
        const holder = db.$transaction(
          async (tx) => {
            await tx.$queryRaw`SELECT tenant_id FROM organization_licenses WHERE tenant_id=${a.id}::uuid FOR UPDATE`;
            await tx.$executeRaw`UPDATE organization_license_codes SET redeem_by=clock_timestamp()+interval '250 milliseconds' WHERE id=${waiting.id}::uuid`;
            started();
            await gate;
            await tx.$queryRaw`SELECT pg_sleep(GREATEST(0,extract(epoch from (redeem_by-clock_timestamp())))::double precision)::text FROM organization_license_codes WHERE id=${waiting.id}::uuid`;
          },
          { timeout: 10000 },
        );
        await held;
        const queued = redeem(a.id, waiting.code);
        const limit = Date.now() + 3500;
        let observed = false;
        try {
          while (!observed && Date.now() < limit) {
            const [r] = await db.$queryRaw<
              { blocked: boolean }[]
            >`SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND cardinality(pg_blocking_pids(pid))>0 AND query LIKE '%organization_licenses%FOR UPDATE%') AS blocked`;
            observed = r!.blocked;
            if (!observed) await new Promise((r) => setTimeout(r, 15));
          }
        } finally {
          release();
        }
        await holder;
        await rejects(queued, "INVALID_CREDENTIAL");
        assert.equal(observed, true);
        assert.equal(
          (await store.listCodes(owner, a.id)).find((v) => v.id === waiting.id)?.status,
          "EXPIRED",
        );
        assert.equal(
          (await db.organizationLicenseCode.findUniqueOrThrow({ where: { id: waiting.id } })).state,
          "UNUSED",
        );
      },
    );
    await t.test(
      "ordinary business and licensing take the organization lock before a membership row",
      async () => {
        const c = await open(a.id, "RENEW");
        let start!: () => void, release!: () => void;
        const locked = new Promise<void>((r) => {
            start = r;
          }),
          gate = new Promise<void>((r) => {
            release = r;
          });
        const business = application.$transaction(
          async (tx) => {
            await lockLicenseForBusiness(tx, a.id, "core");
            start();
            await gate;
            assert.equal(await tx.$executeRaw`UPDATE memberships
              SET version = version + 1, updated_at = clock_timestamp()
              WHERE tenant_id = ${a.id}::uuid AND user_id = ${actor}::uuid AND status = 'ACTIVE'`, 1);
            await lockLicenseForBusiness(tx, a.id, "core");
          },
          { timeout: 10000 },
        );
        await locked;
        const purchase = redeem(a.id, c.code);
        let waiting = false;
        try {
          const until = Date.now() + 2000;
          while (!waiting && Date.now() < until) {
            const [r] = await db.$queryRaw<
              { blocked: boolean }[]
            >`SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND cardinality(pg_blocking_pids(pid))>0 AND query LIKE '%organization_licenses%FOR UPDATE%') AS blocked`;
            waiting = r!.blocked;
            if (!waiting) await new Promise((r) => setTimeout(r, 15));
          }
        } finally {
          release();
        }
        const outcomes = await Promise.allSettled([business, purchase]);
        assert.equal(waiting, true);
        assert.deepEqual(
          outcomes.map((r) => r.status),
          ["fulfilled", "fulfilled"],
        );
      },
    );
    await t.test(
      "expired renewal starts now; concurrent suspension cannot be reversed by a previous redemption",
      async () => {
        const c = await open(a.id, "RENEW", 3);
        await db.$executeRaw`UPDATE organization_licenses SET starts_at=clock_timestamp()-interval '5 days', ends_at=clock_timestamp() WHERE tenant_id=${a.id}::uuid`;
        assert.equal((await store.effect(a.id)).status, "EXPIRED");
        const before = Date.now(),
          renewed = await redeem(a.id, c.code),
          after = Date.now();
        const end = Date.parse(renewed.endsAt!);
        assert.ok(end >= before + 3 * 86400000 - 1000 && end <= after + 3 * 86400000 + 1000);
        const next = await open(a.id, "RENEW", 5);
        const race = await Promise.allSettled([
          redeem(a.id, next.code),
          store.manage(owner, a.id, { action: "SUSPEND", reason: "模拟并发暂停", ...request() }),
        ]);
        assert.equal(race[1].status, "fulfilled");
        const detail = await store.ownerDetail(owner, a.id);
        assert.equal(detail.status, "SUSPENDED");
        assert.equal(
          Date.parse(detail.endsAt!),
          end + (race[0].status === "fulfilled" ? 5 * 86400000 : 0),
        );
        assert.equal(
          (await store.listCodes(owner, a.id)).find((v) => v.id === next.id)?.status,
          race[0].status === "fulfilled" ? "REDEEMED" : "UNUSED",
        );
        await db.$executeRaw`UPDATE organization_licenses SET ends_at=clock_timestamp() WHERE tenant_id=${a.id}::uuid`;
        assert.equal(
          (await store.manage(owner, a.id, { action: "RESUME", reason: "模拟恢复", ...request() }))
            .status,
          "EXPIRED",
        );
      },
    );
    await t.test(
      "one session cannot select an unjoined tenant; role removal applies to an existing session",
      async () => {
        const session = randomUUID().replaceAll("-", "") + randomUUID().replaceAll("-", "");
        await db.$executeRaw`INSERT INTO invite_auth_sessions(token_hash,user_id,expires_at) VALUES (${session},${actor}::uuid,clock_timestamp()+interval '1 hour')`;
        assert.equal(await store.getSelection(actor, session), null);
        await rejects(store.select(actor, session, b.id), "FORBIDDEN");
        await store.select(actor, session, a.id);
        assert.equal(await store.getSelection(actor, session), a.id);
        // The restricted application role may read memberships, not private audit history.
        for (const status of ["SUSPENDED", "ACTIVE"] as const) {
          assert.equal(await db.$executeRaw`UPDATE memberships
            SET status = ${status}::membership_status, version = version + 1, updated_at = clock_timestamp()
            WHERE tenant_id = ${a.id}::uuid AND user_id = ${actor}::uuid`, 1);
        }
        await rejects(store.select(actor, session, a.id), "ORGANIZATION_RELOGIN_REQUIRED");
        const fresh = randomUUID().replaceAll("-", "") + randomUUID().replaceAll("-", "");
        const sessions = new PrismaInviteSessionStore(db);
        assert.equal(
          await sessions.create({ tokenHash: fresh, actorId: actor, expiresAt: new Date(Date.now() + 3600000) }),
          true,
        );
        await store.select(actor, fresh, a.id);
        assert.equal(await store.getSelection(actor, fresh), a.id);
        const [ma] = await db.membership.findMany({
          where: { tenantId: a.id, userId: actor, status: "ACTIVE" },
        });
        const [bc] = await db.campus.findMany({ where: { tenantId: b.id } });
        await assert.rejects(
          db.membershipCampus.create({
            data: { tenantId: a.id, membershipId: ma!.id, campusId: bc!.id },
          }),
        );
        await db.membership.updateMany({
          where: { tenantId: a.id, userId: actor },
          data: { role: "STAFF" },
        });
        const member = await store.status(actor, a.id);
        assert.equal(member.status, "UNAVAILABLE");
        assert.equal("endsAt" in member, false);
        assert.equal("contact" in member, false);
        await rejects(store.redeem(actor, a.id, { code: first.code, ...request() }), "FORBIDDEN");
        await db.membership.updateMany({
          where: { tenantId: a.id, userId: actor },
          data: { status: "REVOKED" },
        });
        assert.deepEqual(await store.listMemberships(actor), []);
        await rejects(store.status(actor, a.id), "FORBIDDEN");
        await db.$executeRaw`UPDATE invite_auth_sessions SET expires_at=clock_timestamp() WHERE token_hash=${session}`;
        await rejects(store.getSelection(actor, session), "SESSION_INVALID");
      },
    );
    if (runtime)
      await t.test(
        "application database role cannot grant itself platform ownership or alter audit history",
        async () => {
          assert.equal(await store.isOwner(actor), false);
          await assert.rejects(
            application.$executeRaw`INSERT INTO licensing_platform_owners(user_id) VALUES (${actor}::uuid)`,
          );
          await assert.rejects(
            application.$executeRaw`UPDATE licensing_platform_owners SET created_at=created_at WHERE user_id=${owner}::uuid`,
          );
          await assert.rejects(
            application.$executeRaw`DELETE FROM organization_authorization_events WHERE actor_id=${actor}::uuid`,
          );
          assert.equal(await store.isOwner(actor), false);
        },
      );
  },
);
