import assert from "node:assert/strict";
import test from "node:test";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import type { InviteAccountConfiguration } from "../src/nest/invite-auth.service.js";
import { PrismaInviteAccountStore } from "../src/nest/prisma-invite-account.store.js";

const ACTOR_ID = "00000000-0000-4000-8000-000000000103";
const TENANT_ID = "00000000-0000-4000-8000-000000000101";
const CAMPUS_ID = "00000000-0000-4000-8000-000000000102";
const WEST_CAMPUS_ID = "00000000-0000-4000-8000-000000000104";

type StoredRow = {
  userId: string;
  username: string;
  normalizedUsername: string;
  passwordHash: string;
  displayName: string;
  user: { status: string };
};

type MembershipRow = {
  id: string;
  tenantId: string;
  userId: string;
  status: string;
  role: string | null;
  campuses: { campusId: string }[];
};

class FakePrisma {
  public readonly accounts = new Map<string, StoredRow>();
  public readonly users = new Map<string, { status: string }>();
  public readonly memberships: MembershipRow[] = [];
  public readonly auditEvents: Record<string, unknown>[] = [];
  public readonly deletedSessionUsers: string[] = [];
  public readonly securityEvents: Record<string, unknown>[] = [];

  private accountWithMemberships(userId: string): (StoredRow & {
    user: { status: string; memberships: MembershipRow[] };
  }) | null {
    const account = this.accounts.get(userId);
    if (!account) return null;
    return {
      ...account,
      user: {
        status: this.users.get(userId)?.status ?? account.user.status,
        memberships: this.memberships.filter((membership) => membership.userId === userId),
      },
    };
  }

  public async $queryRaw(_query: TemplateStringsArray, name: string, exact: string) {
    const account = [...this.accounts.values()].find((row) =>
      row.normalizedUsername === name && row.normalizedUsername === exact);
    return account ? [{ user_id: account.userId }] : [];
  }

  public readonly inviteAuthAccount = {
    updateMany: async ({ where, data }: { where: { userId: string; user: { status: string } }; data: { displayName: string } }) => {
      const account = this.accounts.get(where.userId);
      if (!account || account.user.status !== where.user.status) return { count: 0 };
      account.displayName = data.displayName;
      return { count: 1 };
    },
    findUnique: async ({ where }: { where: { userId?: string; normalizedUsername?: string } }) => {
      const account = where.userId
        ? this.accounts.get(where.userId)
        : [...this.accounts.values()].find(
            (candidate) => candidate.normalizedUsername === where.normalizedUsername,
          );
      return account ? this.accountWithMemberships(account.userId) : null;
    },
    findMany: async ({ where }: { where: { user?: { memberships?: { some?: { tenantId: string; status: string } } } } }) => {
      const membership = where.user?.memberships?.some;
      return [...this.accounts.values()]
        .filter((account) => !membership || this.memberships.some((row) =>
          row.userId === account.userId && row.tenantId === membership.tenantId && row.status === membership.status))
        .map((account) => this.accountWithMemberships(account.userId));
    },
    create: async ({ data }: { data: Omit<StoredRow, "user"> }) => {
      if ([...this.accounts.values()].some((account) => account.normalizedUsername === data.normalizedUsername)) {
        throw Object.assign(new Error("Unique username"), { code: "P2002" });
      }
      const row: StoredRow = { ...data, user: { status: "ACTIVE" } };
      this.accounts.set(row.userId, row);
      return row;
    },
  };

  public readonly user = {
    create: async ({ data }: { data: { id: string; status: string } }) => {
      this.users.set(data.id, { status: data.status });
      return data;
    },
    update: async ({ where, data }: { where: { id: string }; data: { status: string } }) => {
      const user = this.users.get(where.id);
      if (!user) throw new Error("User not found");
      user.status = data.status;
      return { id: where.id, ...user };
    },
  };

  public readonly membership = {
    findMany: async ({ where }: { where: { tenantId?: string; userId?: string | { not: string }; status?: string } }) =>
      this.memberships.filter((row) =>
        (where.tenantId === undefined || row.tenantId === where.tenantId) &&
        (where.status === undefined || row.status === where.status) &&
        (typeof where.userId === "string" ? row.userId === where.userId :
          where.userId && "not" in where.userId ? row.userId !== where.userId.not : true)),
    create: async ({ data }: { data: Omit<MembershipRow, "campuses"> }) => {
      const row: MembershipRow = { ...data, campuses: [] };
      this.memberships.push(row);
      return row;
    },
  };

  public readonly membershipCampus = {
    createMany: async ({ data }: { data: { tenantId: string; membershipId: string; campusId: string }[] }) => {
      for (const value of data) {
        const membership = this.memberships.find((row) => row.id === value.membershipId && row.tenantId === value.tenantId);
        if (membership) membership.campuses.push({ campusId: value.campusId });
      }
      return { count: data.length };
    },
  };

  public readonly inviteAuthSession = {
    deleteMany: async ({ where }: { where: { userId: string } }) => {
      this.deletedSessionUsers.push(where.userId);
      return { count: 1 };
    },
  };

  public readonly managedAccountAuditEvent = {
    create: async ({ data }: { data: Record<string, unknown> }) => {
      this.auditEvents.push({ ...data });
      return data;
    },
  };

  public readonly identitySecurityEvent = {
    create: async ({ data }: { data: Record<string, unknown> }) => {
      this.securityEvents.push({ ...data });
      return { id: "event" };
    },
    count: async () => 0,
  };

  public async $transaction<T>(operation: (transaction: this) => Promise<T>): Promise<T> {
    return operation(this);
  }
}

function managerConfiguration(): InviteAccountConfiguration {
  return {
    username: "admin.demo",
    password_hash: "initial-hash",
    identity: { actor_id: ACTOR_ID, display_name: "模拟管理员" },
    memberships: [
      {
        tenant_id: TENANT_ID,
        campus_ids: [CAMPUS_ID],
        status: "ACTIVE",
        capabilities: ["identity:read", "memberships:manage"],
      },
    ],
  } as InviteAccountConfiguration;
}

test("invite account initialization is idempotent and preserves user changes", async () => {
  const prisma = new FakePrisma();
  const store = new PrismaInviteAccountStore(prisma as unknown as PrismaClient);
  const config = {
    username: "parent.demo",
    password_hash: "initial-hash",
    identity: { actor_id: ACTOR_ID, display_name: "模拟家长" },
    memberships: [
      {
        tenant_id: TENANT_ID,
        campus_ids: [CAMPUS_ID],
        status: "ACTIVE",
        capabilities: ["identity:read", "binding:apply"],
      },
    ],
  } as InviteAccountConfiguration;

  await store.initialize([config]);
  const row = prisma.accounts.get(ACTOR_ID);
  assert.ok(row);
  row.username = "parent.changed";
  row.normalizedUsername = "parent.changed";
  row.passwordHash = "updated-hash";
  row.displayName = "家长新名称";

  await store.initialize([config]);
  const account = await store.findByUsername("parent.changed");
  assert.equal(account?.actor_id, ACTOR_ID);
  assert.equal(account?.username, "parent.changed");
  assert.equal(account?.password_hash, "updated-hash");
  assert.equal(account?.display_name, "家长新名称");
  assert.equal(await store.findByUsername("parent.demo"), undefined);
});

test("persisted multi-campus membership preserves configured capabilities per campus", async () => {
  const prisma = new FakePrisma();
  const store = new PrismaInviteAccountStore(prisma as unknown as PrismaClient);
  const config = {
    username: "parent.campuses",
    password_hash: "initial-hash",
    identity: { actor_id: ACTOR_ID, display_name: "模拟家长" },
    memberships: [
      {
        tenant_id: TENANT_ID,
        campus_ids: [CAMPUS_ID],
        status: "ACTIVE",
        capabilities: ["identity:read", "binding:read"],
      },
      {
        tenant_id: TENANT_ID,
        campus_ids: [WEST_CAMPUS_ID],
        status: "ACTIVE",
        capabilities: ["identity:read"],
      },
    ],
  } as InviteAccountConfiguration;

  await store.initialize([config]);
  prisma.users.set(ACTOR_ID, { status: "ACTIVE" });
  prisma.memberships.push({
    id: "combined-campus-membership",
    tenantId: TENANT_ID,
    userId: ACTOR_ID,
    status: "ACTIVE",
    role: null,
    campuses: [{ campusId: WEST_CAMPUS_ID }, { campusId: CAMPUS_ID }],
  });

  const account = await store.findByUsername("parent.campuses");
  assert.deepEqual(
    account?.memberships.map(({ tenant_id, campus_ids, status, capabilities }) => ({
      tenant_id,
      campus_ids,
      status,
      capabilities,
    })),
    [
      {
        tenant_id: TENANT_ID,
        campus_ids: [CAMPUS_ID],
        status: "ACTIVE",
        capabilities: ["identity:read", "binding:read"],
      },
      {
        tenant_id: TENANT_ID,
        campus_ids: [WEST_CAMPUS_ID],
        status: "ACTIVE",
        capabilities: ["identity:read"],
      },
    ],
  );
});

test("self-service rename checks the account's active roles in every organization", async () => {
  const prisma = new FakePrisma();
  const store = new PrismaInviteAccountStore(prisma as unknown as PrismaClient);
  await store.initialize([managerConfiguration()]);
  const actor = prisma.accounts.get(ACTOR_ID)!;
  actor.displayName = "模拟原姓名";
  const other: MembershipRow = {
    id: "other-organization", tenantId: TENANT_ID, userId: ACTOR_ID,
    status: "ACTIVE", role: "STAFF", campuses: [{ campusId: CAMPUS_ID }],
  };
  prisma.memberships.push(
    { id: "selected-guardian", tenantId: "00000000-0000-4000-8000-000000000301", userId: ACTOR_ID,
      status: "ACTIVE", role: "GUARDIAN", campuses: [{ campusId: WEST_CAMPUS_ID }] },
    other,
  );

  // A null legacy role still has the administrator capabilities from the invite configuration.
  for (const role of ["STAFF", "INSTITUTION_ADMIN", null]) {
    other.role = role;
    assert.deepEqual(await store.updateProfile(ACTOR_ID, "模拟新姓名"), { ok: false, reason: "FORBIDDEN_SCOPE" });
    assert.equal(actor.displayName, "模拟原姓名");
    assert.deepEqual(prisma.securityEvents, []);
  }

  other.status = "SUSPENDED";
  prisma.memberships.push({ ...other, id: "another-actor", userId: "another-actor", status: "ACTIVE", role: "STAFF" });
  assert.deepEqual(await store.updateProfile(ACTOR_ID, "模拟家长新姓名"), { ok: true });
  assert.equal(actor.displayName, "模拟家长新姓名");
  assert.deepEqual(prisma.securityEvents, [{ userId: ACTOR_ID, eventType: "PROFILE_UPDATED", outcome: "SUCCESS" }]);
});

test("Prisma account management persists only scoped memberships and audit events", async () => {
  const prisma = new FakePrisma();
  const store = new PrismaInviteAccountStore(prisma as unknown as PrismaClient);
  await store.initialize([managerConfiguration()]);
  prisma.users.set(ACTOR_ID, { status: "ACTIVE" });
  prisma.memberships.push({
    id: "manager-membership",
    tenantId: TENANT_ID,
    userId: ACTOR_ID,
    status: "ACTIVE",
    role: "INSTITUTION_ADMIN",
    campuses: [{ campusId: CAMPUS_ID }],
  });
  const scope = {
    actor_id: ACTOR_ID,
    tenant_id: TENANT_ID,
    campus_ids: [CAMPUS_ID],
    capabilities: ["memberships:manage"],
  };
  const actorId = "00000000-0000-4000-8000-000000000201";

  const created = await store.createManagedAccount({
    actor_id: actorId,
    username: "staff.new",
    normalized_username: "staff.new",
    display_name: "合成员工",
    password_hash: "private-hash",
    role: "STAFF",
    scope,
    now: new Date("2026-11-23T01:00:00.000Z"),
  });
  assert.deepEqual(created.result, { ok: true });
  assert.deepEqual(created.account && Object.keys(created.account).sort(), [
    "account_status", "actor_id", "display_name", "role", "username",
  ]);
  assert.equal(JSON.stringify(created).includes("private-hash"), false);
  assert.deepEqual(prisma.memberships.find((row) => row.userId === actorId)?.campuses, [{ campusId: CAMPUS_ID }]);
  assert.equal(prisma.auditEvents[0]?.action, "CREATED");
  assert.equal(prisma.auditEvents[0]?.actorUserId, ACTOR_ID);
  assert.equal(prisma.auditEvents[0]?.subjectUserId, actorId);

  const listed = await store.listManagedAccounts(scope);
  assert.deepEqual(listed.map((item) => item.actor_id), [ACTOR_ID, actorId]);
  assert.equal(JSON.stringify(listed).includes("private-hash"), false);

  const suspended = await store.updateManagedAccountStatus({
    target_actor_id: actorId,
    status: "SUSPENDED",
    scope,
    now: new Date("2026-11-23T01:01:00.000Z"),
  });
  assert.deepEqual(suspended, { ok: true });
  assert.equal(prisma.users.get(actorId)?.status, "SUSPENDED");
  assert.deepEqual(prisma.deletedSessionUsers, [actorId]);

  const restored = await store.updateManagedAccountStatus({
    target_actor_id: actorId,
    status: "ACTIVE",
    scope,
    now: new Date("2026-11-23T01:02:00.000Z"),
  });
  assert.deepEqual(restored, { ok: true });
  assert.equal(prisma.users.get(actorId)?.status, "ACTIVE");
  assert.deepEqual(prisma.auditEvents.map((event) => event.action), ["CREATED", "SUSPENDED", "RESTORED"]);
});

test("Prisma account suspension refuses accounts with another active tenant membership", async () => {
  const prisma = new FakePrisma();
  const store = new PrismaInviteAccountStore(prisma as unknown as PrismaClient);
  await store.initialize([managerConfiguration()]);
  prisma.users.set(ACTOR_ID, { status: "ACTIVE" });
  prisma.memberships.push({
    id: "manager-membership",
    tenantId: TENANT_ID,
    userId: ACTOR_ID,
    status: "ACTIVE",
    role: "INSTITUTION_ADMIN",
    campuses: [{ campusId: CAMPUS_ID }],
  });
  const targetId = "00000000-0000-4000-8000-000000000202";
  prisma.users.set(targetId, { status: "ACTIVE" });
  await prisma.inviteAuthAccount.create({ data: {
    userId: targetId,
    username: "multi.tenant",
    normalizedUsername: "multi.tenant",
    passwordHash: "private-hash",
    displayName: "合成多机构员工",
  } });
  prisma.memberships.push(
    { id: "target-home", tenantId: TENANT_ID, userId: targetId, status: "ACTIVE", role: "STAFF", campuses: [{ campusId: CAMPUS_ID }] },
    { id: "target-other", tenantId: "00000000-0000-4000-8000-000000000301", userId: targetId, status: "ACTIVE", role: "STAFF", campuses: [] },
  );

  const result = await store.updateManagedAccountStatus({
    target_actor_id: targetId,
    status: "SUSPENDED",
    scope: {
      actor_id: ACTOR_ID,
      tenant_id: TENANT_ID,
      campus_ids: [CAMPUS_ID],
      capabilities: ["memberships:manage"],
    },
    now: new Date("2026-11-23T01:03:00.000Z"),
  });
  assert.deepEqual(result, { ok: false, reason: "ACCOUNT_SCOPE_CONFLICT" });
  assert.equal(prisma.users.get(targetId)?.status, "ACTIVE");
  assert.equal(prisma.auditEvents.length, 0);
});
