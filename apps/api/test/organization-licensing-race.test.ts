import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { LicensingStore } from "../src/modules/licensing/store.js";
import { LicensingError, type LicenseStatus } from "../src/modules/licensing/types.js";
import {
  createSyntheticLicensingFixture,
  syntheticDatabase,
} from "./organization-licensing-fixture.js";

const bootstrapUrl = process.env.LICENSING_TEST_DATABASE_URL;
const runtimeUrl = process.env.LICENSING_TEST_RUNTIME_DATABASE_URL;
const days = 7;
const dayMs = 86_400_000;

type Operation = { pid: number; run: () => Promise<LicenseStatus> };

function singleSession(url: string) {
  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString: url,
      max: 1,
      idleTimeoutMillis: 0,
      options: "-c timezone=UTC",
    }),
  });
}

async function pid(db: PrismaClient) {
  const [row] = await db.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`;
  return row!.pid;
}

async function waitForBlock(db: PrismaClient, waiter: number, blocker: number) {
  const until = performance.now() + 5000;
  do {
    const [row] = await db.$queryRaw<
      { waiting: boolean }[]
    >`SELECT ${blocker}::int=ANY(pg_blocking_pids(${waiter}::int)) AS waiting`;
    if (row!.waiting) return;
    await delay(15);
  } while (performance.now() < until);
  assert.fail("Expected PostgreSQL lock queue was not observed");
}

async function runInOrder(
  monitor: PrismaClient,
  holder: PrismaClient,
  org: string,
  first: Operation,
  second: Operation,
): Promise<PromiseSettledResult<LicenseStatus>[]> {
  const pending: Promise<PromiseSettledResult<LicenseStatus>>[] = [];
  let outcomes: PromiseSettledResult<LicenseStatus>[];
  function start(op: Operation) {
    pending.push(
      op.run().then(
        (value) => ({ status: "fulfilled", value }),
        (reason) => ({ status: "rejected", reason }),
      ),
    );
  }
  try {
    await holder.$transaction(
      async (tx) => {
        const [gate] = await tx.$queryRaw<
          { pid: number }[]
        >`SELECT pg_backend_pid() AS pid FROM organization_licenses WHERE tenant_id=${org}::uuid FOR UPDATE`;
        assert.ok(gate);
        assert.equal(new Set([gate.pid, first.pid, second.pid]).size, 3);
        start(first);
        await waitForBlock(monitor, first.pid, gate.pid);
        start(second);
        // The second operation is queued behind the first on this row before the holder commits.
        await waitForBlock(monitor, second.pid, first.pid);
      },
      { timeout: 15_000 },
    );
  } finally {
    outcomes = await Promise.all(pending);
  }
  return outcomes;
}

function committed(result: PromiseSettledResult<LicenseStatus>): LicenseStatus {
  if (result.status === "rejected") throw result.reason;
  return result.value;
}

function isDenied(error: unknown, code: string) {
  return error instanceof LicensingError && error.status === 403 && error.code === code;
}

test(
  "restricted PostgreSQL sessions serialize renewal with suspension and revocation",
  {
    skip: !bootstrapUrl || !runtimeUrl,
  },
  async (t) => {
    const setup = syntheticDatabase(bootstrapUrl!);
    const monitor = syntheticDatabase(runtimeUrl!);
    const setupTarget = new URL(bootstrapUrl!),
      runtimeTarget = new URL(runtimeUrl!);
    assert.equal(runtimeTarget.host, setupTarget.host);
    assert.equal(runtimeTarget.pathname, setupTarget.pathname);
    assert.notEqual(runtimeTarget.username, setupTarget.username);
    const holder = singleSession(runtimeUrl!),
      ownerSession = singleSession(runtimeUrl!),
      adminSession = singleSession(runtimeUrl!);
    t.after(async () => {
      await Promise.all(
        [setup, monitor, holder, ownerSession, adminSession].map((db) => db.$disconnect()),
      );
    });
    const [privileges] = await monitor.$queryRaw<
      { superuser: boolean; grant_owner: boolean }[]
    >`SELECT r.rolsuper AS superuser,has_any_column_privilege(current_user,'licensing_platform_owners','INSERT,UPDATE') AS grant_owner FROM pg_roles r WHERE r.rolname=current_user`;
    assert.deepEqual(privileges, { superuser: false, grant_owner: false });
    const platform = new LicensingStore(ownerSession),
      institution = new LicensingStore(adminSession);
    const [ownerPid, adminPid] = await Promise.all([pid(ownerSession), pid(adminSession)]);

    for (const action of ["SUSPEND", "REVOKE"] as const) {
      const fixture = await createSyntheticLicensingFixture(setup);
      const disabled = action === "SUSPEND" ? "SUSPENDED" : "REVOKED";
      const errorCode = "ORGANIZATION_" + disabled;
      const owner = fixture.owner.id;
      const issue = (org: string) =>
        platform.issueCode(owner, org, {
          kind: "RENEW",
          days,
          redeemBy: new Date(Date.now() + 3_600_000).toISOString(),
          requestId: randomUUID(),
        });

      if (action === "SUSPEND")
        await t.test("voiding an unused renewal preserves the active license", async () => {
          const org = fixture.a.id;
          const before = await platform.ownerDetail(owner, org);
          const token = await issue(org);
          const command = { requestId: randomUUID() };
          const first = await platform.voidCode(owner, org, token.id, command);
          assert.deepEqual(await platform.voidCode(owner, org, token.id, command), first);
          assert.equal(first.status, "VOID");
          await assert.rejects(
            institution.redeem(fixture.a.admin.id, org, {
              code: token.code,
              requestId: randomUUID(),
            }),
            (e) => e instanceof LicensingError && e.code === "INVALID_CREDENTIAL",
          );
          assert.deepEqual(await platform.ownerDetail(owner, org), before);
          const code = await monitor.organizationLicenseCode.findFirstOrThrow({
            where: { tenantId: org, id: token.id },
            select: { state: true, redeemedBy: true, redeemedAt: true },
          });
          assert.deepEqual(code, { state: "VOID", redeemedBy: null, redeemedAt: null });
        });

      for (const renewalFirst of [true, false]) {
        await t.test(
          renewalFirst ? "renewal commits before " + action : action + " commits before renewal",
          async () => {
            const target = renewalFirst ? fixture.a : fixture.b;
            const org = target.id,
              admin = target.admin.id;
            const before = await platform.ownerDetail(owner, org);
            assert.equal(before.status, "ACTIVE");
            const token = await issue(org);
            const purchase = { code: token.code, requestId: randomUUID() };
            const instruction = { action, reason: "模拟并发顺序验收", requestId: randomUUID() };
            const renew: Operation = {
              pid: adminPid,
              run: () => institution.redeem(admin, org, purchase),
            };
            const disable: Operation = {
              pid: ownerPid,
              run: () => platform.manage(owner, org, instruction),
            };
            const ordered = await runInOrder(
              monitor,
              holder,
              org,
              renewalFirst ? renew : disable,
              renewalFirst ? disable : renew,
            );
            const change = committed(ordered[renewalFirst ? 1 : 0]!);
            const result = ordered[renewalFirst ? 0 : 1]!;
            const expectedEnd = new Date(
              Date.parse(before.endsAt!) + (renewalFirst ? days * dayMs : 0),
            ).toISOString();
            assert.equal(change.status, disabled);
            assert.equal(change.endsAt, expectedEnd);
            if (renewalFirst) {
              const purchaseReceipt = committed(result);
              assert.equal(purchaseReceipt.status, "ACTIVE");
              assert.equal(purchaseReceipt.endsAt, expectedEnd);
              assert.deepEqual(await renew.run(), purchaseReceipt);
              await assert.rejects(
                platform.voidCode(owner, org, token.id, { requestId: randomUUID() }),
                (e) => e instanceof LicensingError && e.code === "INVALID_STATE",
              );
            } else {
              assert.equal(result.status, "rejected");
              assert.ok(result.status === "rejected" && isDenied(result.reason, errorCode));
              await assert.rejects(renew.run(), (e) => isDenied(e, errorCode));
            }
            assert.deepEqual(await disable.run(), change);
            const after = await platform.ownerDetail(owner, org);
            assert.equal(after.status, disabled);
            assert.equal(after.startsAt, before.startsAt);
            assert.equal(after.endsAt, expectedEnd);
            assert.equal(after.version, before.version + (renewalFirst ? 2 : 1));
            const stored = await monitor.organizationLicenseCode.findFirstOrThrow({
              where: { tenantId: org, id: token.id },
              select: { state: true, redeemedBy: true, redeemedAt: true },
            });
            assert.equal(stored.state, renewalFirst ? "REDEEMED" : "UNUSED");
            assert.equal(stored.redeemedBy, renewalFirst ? admin : null);
            assert.equal(stored.redeemedAt !== null, renewalFirst);
            const audit = await platform.ownerHistory(owner, org);
            assert.equal(
              audit.filter(
                (e) =>
                  e.action === action &&
                  e.requestId === instruction.requestId &&
                  e.result === "SUCCESS",
              ).length,
              1,
            );
            assert.equal(
              audit.filter(
                (e) =>
                  e.action === "RENEW" &&
                  e.requestId === purchase.requestId &&
                  e.result === "SUCCESS",
              ).length,
              renewalFirst ? 1 : 0,
            );
            if (!renewalFirst)
              assert.equal(
                audit.filter(
                  (e) =>
                    e.action === "REDEEM" &&
                    e.requestId === purchase.requestId &&
                    e.result === "DENIED",
                ).length,
                2,
              );
          },
        );
      }
    }
  },
);
