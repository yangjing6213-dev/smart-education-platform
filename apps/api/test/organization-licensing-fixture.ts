import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { createInvitePasswordHash } from "../src/nest/invite-auth.service.js";
import { LicensingStore } from "../src/modules/licensing/store.js";

export function syntheticDatabase(url: string) {
  const target = new URL(url);
  if (
    !["postgres:", "postgresql:"].includes(target.protocol) ||
    target.hostname !== "127.0.0.1" ||
    target.port !== "56598" ||
    !/^\/licensing_synthetic(?:_[a-z0-9_]+)?$/.test(target.pathname) ||
    target.search
  )
    throw new Error("Dedicated loopback licensing fixture required");
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: url, options: "-c timezone=UTC" }),
  });
}
export async function createSyntheticLicensingFixture(db: PrismaClient) {
  const store = new LicensingStore(db);
  function credentials() {
    return { username: "qa-" + randomUUID().slice(0, 14), password: "Local9-" + randomUUID() };
  }
  async function user() {
    const keys = credentials(),
      id = randomUUID(),
      hash = await createInvitePasswordHash(keys.password);
    await db.user.create({
      data: {
        id,
        status: "ACTIVE",
        inviteAuthAccount: {
          create: {
            username: keys.username,
            normalizedUsername: keys.username,
            passwordHash: hash,
            displayName: "模拟验收成员",
          },
        },
      },
    });
    return { id, ...keys };
  }
  const owner = await user();
  await db.licensingPlatformOwner.create({ data: { userId: owner.id } });
  async function organization(label: string) {
    const o = await store.createOrganization(owner.id, {
      name: "模拟" + label + "机构",
      slug: "qa-" + randomUUID().slice(0, 12),
      contact: "模拟接待处",
      requestId: randomUUID(),
    });
    const invite = await store.issueInvite(owner.id, o.id, { requestId: randomUUID() });
    const keys = credentials();
    const admin = await store.acceptInvite(null, {
      ...keys,
      displayName: "模拟机构管理员",
      token: invite.token,
      requestId: randomUUID(),
    });
    const license = await store.issueCode(owner.id, o.id, {
      requestId: randomUUID(),
      kind: "ACTIVATE",
      days: 30,
      redeemBy: new Date(Date.now() + 3600000).toISOString(),
      features: ["core", "fees", "attendance"],
    });
    await store.redeem(admin.userId, o.id, { requestId: randomUUID(), code: license.code });
    const campus = await db.campus.findFirstOrThrow({
      where: { tenantId: o.id, status: "ACTIVE" },
    });
    return { ...o, campusId: campus.id, admin: { ...keys, id: admin.userId } };
  }
  const a = await organization("甲"),
    b = await organization("乙");
  async function join(id: string, org: typeof a, role: "STAFF" | "GUARDIAN" | "INSTITUTION_ADMIN") {
    const m = await db.membership.create({
      data: { tenantId: org.id, id: randomUUID(), userId: id, status: "ACTIVE", role },
    });
    await db.membershipCampus.create({
      data: { tenantId: org.id, campusId: org.campusId, membershipId: m.id },
    });
  }
  const multi = await user(),
    teacher = await user(),
    parent = await user();
  await join(multi.id, a, "INSTITUTION_ADMIN");
  await join(multi.id, b, "GUARDIAN");
  await join(teacher.id, a, "STAFF");
  await join(parent.id, b, "GUARDIAN");
  return { owner, a, b, teacher, parent, multi };
}
