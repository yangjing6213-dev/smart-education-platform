import process from "node:process";
import { Buffer } from "node:buffer";
import console from "node:console";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url)),
  root = resolve(dir, "../..");
const argv = process.argv.slice(2);
function option(name) {
  const i = argv.indexOf(name);
  if (i < 0 || !argv[i + 1] || argv[i + 1].startsWith("--"))
    throw new Error("缺少必填参数 " + name);
  return argv[i + 1];
}
const pgBin = resolve(option("--pg-bin")),
  apiDist = resolve(option("--api-output")),
  evidenceRoot = resolve(option("--output")),
  runtimeRole = option("--runtime-role");
assert.match(runtimeRole, /^[a-z_][a-z0-9_]{0,62}$/);
if (
  !argv.includes("--synthetic-rehearsal") ||
  process.env.PGHOST !== "127.0.0.1" ||
  process.env.PGDATABASE !== "licensing_synthetic" ||
  !process.env.PGUSER ||
  !/^\d{2,5}$/.test(process.env.PGPORT ?? "")
)
  throw new Error(
    "需要显式设置本机专用合成数据库 PGHOST、PGPORT、PGUSER 与 PGDATABASE=licensing_synthetic。",
  );
const env = { ...process.env, PGCLIENTENCODING: "UTF8" };
const require = createRequire(join(root, "apps/api/package.json"));
const { PrismaPg } = require("@prisma/adapter-pg");
const mod = (name) => import(pathToFileURL(join(apiDist, "src", name + ".js")).href);
const { PrismaClient } = await mod("generated/prisma/client");
const { LicensingStore } = await mod("modules/licensing/store");
const { createInvitePasswordHash } = await mod("nest/invite-auth.service");
const { PrivateCampusMedia, inspectCampusMedia } = await mod(
  "modules/campus-content/private-media",
);
const extension = process.platform === "win32" ? ".exe" : "";
function pg(tool, database, args, input) {
  return execFileSync(join(pgBin, tool + extension), args, {
    env: { ...env, PGDATABASE: database },
    encoding: "utf8",
    input,
    stdio: ["pipe", "pipe", "pipe"],
    maxBuffer: 24 * 1024 * 1024,
  });
}
function psql(database, args, input) {
  return pg("psql", database, ["-X", "-qAt", "-v", "ON_ERROR_STOP=1", ...args], input);
}
const marker = psql("licensing_synthetic", [
  "-c",
  "select shobj_description(oid,'pg_database') from pg_database where datname=current_database()",
]).trim();
assert.equal(
  marker,
  "SYNTHETIC_ONLY: dedicated licensing rehearsal",
  "必须使用特意标记的新建独立测试集群",
);
mkdirSync(evidenceRoot, { recursive: true });
const output = mkdtempSync(join(evidenceRoot, "licensing-"));
const token = randomBytes(5).toString("hex"),
  base = "licensing_synthetic_" + token;
const source = base + "_source",
  recovered = base + "_restore",
  rollback = base + "_prior";
const migrationDir = join(root, "apps/api/prisma/migrations"),
  target = "202612100010_multi_org_licensing";
const createDb = (name) => pg("createdb", "licensing_synthetic", ["--template=template0", name]);
const runSql = (database, file, args = {}) =>
  psql(database, [
    ...Object.entries(args).flatMap(([key, v]) => ["-v", key + "=" + v]),
    "-f",
    file,
  ]);
const digest = (buffer) => createHash("sha256").update(buffer).digest("hex");
const fixture = {
  org: randomUUID(),
  campus: randomUUID(),
  member: randomUUID(),
  admin: randomUUID(),
  owner: randomUUID(),
  student: randomUUID(),
  file: randomUUID(),
  activity: randomUUID(),
};
const password = "Synthetic9-" + randomBytes(20).toString("base64url"),
  key = randomBytes(32);
const bytes = Buffer.from(
    "UklGRjAAAABXRUJQVlA4ICQAAABQAQCdASoCAAMAAUAmJQBOgC6gAP77LkvF3YjjJ4dVU9ffoAA=",
    "base64",
  ),
  checksum = inspectCampusMedia("image/webp", bytes).checksum;
const media = new PrivateCampusMedia(key);
const fileScope = { tenantId: fixture.org, campusId: fixture.campus, fileId: fixture.file };
function connect(database) {
  return new PrismaClient({
    adapter: new PrismaPg({
      host: "127.0.0.1",
      port: Number(env.PGPORT),
      user: env.PGUSER,
      password: env.PGPASSWORD,
      database,
      options: "-c timezone=UTC",
    }),
  });
}
async function connected(database, fn) {
  const db = connect(database);
  try {
    return await fn(db);
  } finally {
    await db.$disconnect();
  }
}
const syntheticCampus = "synthetic-old-campus";
async function seed(db) {
  const f = fixture,
    passwordHash = await createInvitePasswordHash(password);
  await db.$transaction(async (tx) => {
    await tx.tenant.create({
      data: { id: f.org, name: "模拟旧机构", slug: "syn-legacy", status: "ACTIVE" },
    });
    await tx.campus.create({
      data: {
        tenantId: f.org,
        id: f.campus,
        name: "模拟旧校区",
        status: "ACTIVE",
        publicProfileRef: syntheticCampus,
      },
    });
    for (const [id, username] of [
      [f.owner, "synthetic-global-owner"],
      [f.admin, "synthetic-legacy-admin"],
    ]) {
      await tx.user.create({
        data: {
          id,
          status: "ACTIVE",
          inviteAuthAccount: {
            create: {
              displayName: "模拟验证账号",
              username,
              normalizedUsername: username,
              passwordHash,
            },
          },
        },
      });
    }
    await tx.membership.create({
      data: {
        id: f.member,
        tenantId: f.org,
        userId: f.admin,
        status: "ACTIVE",
        role: "INSTITUTION_ADMIN",
      },
    });
    await tx.membership.create({
      data: {
        id: randomUUID(),
        tenantId: f.org,
        userId: f.admin,
        status: "REVOKED",
        role: "STAFF",
      },
    });
    await tx.membershipCampus.create({
      data: { tenantId: f.org, campusId: f.campus, membershipId: f.member },
    });
    await tx.student.create({
      data: {
        tenantId: f.org,
        campusId: f.campus,
        id: f.student,
        classRef: "SYNTHETIC",
        displayRef: "模拟学生",
        status: "ACTIVE",
      },
    });
    const doc = await tx.feeDocument.create({
      data: {
        tenantId: f.org,
        campusId: f.campus,
        studentId: f.student,
        documentType: "BILL",
        title: "模拟账单",
        period: "2026-12",
        amountMinor: 4200n,
        validFrom: new Date("2026-12-01T00:00:00Z"),
        validTo: new Date("2026-12-31T00:00:00Z"),
        summary: "模拟数据",
        createdByMembershipId: f.member,
      },
    });
    await tx.feeLedgerEntry.create({
      data: {
        tenantId: f.org,
        campusId: f.campus,
        studentId: f.student,
        documentId: doc.id,
        entryType: "CHARGE",
        amountMinor: 4200n,
        period: "2026-12",
        occurredOn: new Date("2026-12-01T00:00:00Z"),
        createdByMembershipId: f.member,
      },
    });
    const payload = media.seal(bytes, fileScope, checksum);
    await tx.$executeRaw`INSERT INTO campus_media_assets(tenant_id,campus_id,id,title,mime,size_bytes,checksum,encrypted_payload,uploaded_by_membership_id) VALUES (${f.org}::uuid,${f.campus}::uuid,${f.file}::uuid,'Synthetic draft image','image/webp',${bytes.length},${checksum},${payload},${f.member}::uuid)`;
    await tx.$executeRaw`INSERT INTO campus_activities(tenant_id,campus_id,id,draft_json,updated_by_membership_id) VALUES (${f.org}::uuid,${f.campus}::uuid,${f.activity}::uuid,'{}',${f.member}::uuid)`;
    await tx.$executeRaw`INSERT INTO campus_media_references(tenant_id,campus_id,id,asset_id,kind,usage,activity_id) VALUES (${f.org}::uuid,${f.campus}::uuid,${randomUUID()}::uuid,${f.file}::uuid,'ACTIVITY','DRAFT',${f.activity}::uuid)`;
  });
}
function inventory(database, filename) {
  const result = runSql(database, join(dir, "reconcile.sql"), { tenant_id: fixture.org }).trim();
  assert.ok(result.includes("fee_ledger_amount_minor|CNY|CHARGE|4200"));
  assert.ok(result.includes("campus_media_references|1|"));
  assert.ok(result.includes("memberships|2|"));
  writeFileSync(join(output, filename), result + "\n");
  return result;
}
async function verifyMedia(db, deniedOrg) {
  const [r] =
    await db.$queryRaw`SELECT a.encrypted_payload,a.checksum FROM campus_media_assets a JOIN campus_media_references r ON (r.tenant_id,r.campus_id,r.asset_id)=(a.tenant_id,a.campus_id,a.id)
    WHERE a.id=${fixture.file}::uuid AND a.tenant_id=${fixture.org}::uuid AND r.activity_id=${fixture.activity}::uuid`;
  assert.deepEqual(media.open(r.encrypted_payload, fileScope, r.checksum), bytes);
  assert.throws(() =>
    media.open(r.encrypted_payload, { ...fileScope, tenantId: deniedOrg }, r.checksum),
  );
}
const include = (file) => "\\i '" + file.replaceAll("\\", "/").replaceAll("'", "''") + "'";
function cutover(database, publicRef, expected) {
  const gate = () =>
    psql(
      database,
      [
        "-v",
        "runtime_role=" + runtimeRole,
        "-v",
        "tenant_id=" + fixture.org,
        "-v",
        "owner_id=" + fixture.owner,
        "-v",
        "public_ref=" + publicRef,
      ],
      'SET ROLE :"runtime_role";\n' + include(join(dir, "cutover-check.sql")) + "\n",
    );
  if (expected === "PASS") gate();
  else
    assert.throws(
      gate,
      (e) =>
        e.status === 3 &&
        String(e.stderr).includes("explicitly approved current license was not verified"),
    );
  return expected;
}
async function exercise() {
  createDb(source);
  const older = readdirSync(migrationDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name < target)
    .map((d) => d.name)
    .sort();
  psql(
    source,
    [],
    older.map((name) => include(join(migrationDir, name, "migration.sql"))).join("\n") + "\n",
  );
  await connected(source, seed);
  const before = inventory(source, "before.txt");
  runSql(source, join(dir, "preflight.sql"));
  const first = join(output, "single-organization-before.dump"),
    second = join(output, "two-organizations-after.dump");
  pg("pg_dump", source, ["-Fc", "-f", first, source]);
  runSql(source, join(migrationDir, target, "migration.sql"));
  assert.equal(inventory(source, "after-extension.txt"), before);
  await connected(source, async (db) => {
    const s = new LicensingStore(db);
    assert.equal((await s.effect(fixture.org)).status, "UNACTIVATED");
    assert.equal(await s.isOwner(fixture.owner), false);
  });
  const params = { actor_id: fixture.owner, request_id: randomUUID() };
  runSql(source, join(dir, "bind-owner.sql"), params);
  runSql(source, join(dir, "bind-owner.sql"), params);
  runSql(source, join(dir, "runtime-grants.sql"), { runtime_role: runtimeRole });
  const checks = { beforeApprovedGrant: cutover(source, syntheticCampus, "DENIED") };
  const terms = {
    tenant_id: fixture.org,
    expected_slug: "syn-legacy",
    owner_id: fixture.owner,
    request_id: randomUUID(),
    starts_at: new Date(Date.now() - 30000).toISOString(),
    ends_at: new Date(Date.now() + 30 * 86400000).toISOString(),
    features: "core,fees",
  };
  runSql(source, join(dir, "initial-grant.sql"), terms);
  runSql(source, join(dir, "initial-grant.sql"), terms);
  checks.afterApprovedGrant = cutover(source, syntheticCampus, "PASS");
  assert.throws(() =>
    runSql(source, join(dir, "initial-grant.sql"), { ...terms, features: "core" }),
  );
  let other, otherAdmin;
  await connected(source, async (db) => {
    const s = new LicensingStore(db);
    assert.deepEqual(await s.listMemberships(fixture.owner), []);
    assert.equal(
      (await s.ownerHistory(fixture.owner, fixture.org)).filter((e) => e.action === "INITIAL_GRANT")
        .length,
      1,
    );
    other = await s.createOrganization(fixture.owner, {
      slug: "syn-second",
      name: "模拟第二机构",
      requestId: randomUUID(),
    });
    const invitation = await s.issueInvite(fixture.owner, other.id, { requestId: randomUUID() });
    otherAdmin = (
      await s.acceptInvite(null, {
        token: invitation.token,
        username: "synthetic-new-admin",
        password,
        displayName: "模拟第二机构管理员",
        requestId: randomUUID(),
      })
    ).userId;
    const grant = await s.issueCode(fixture.owner, other.id, {
      kind: "ACTIVATE",
      days: 3,
      redeemBy: new Date(Date.now() + 86400000).toISOString(),
      features: ["core"],
      requestId: randomUUID(),
    });
    await s.redeem(otherAdmin, other.id, { code: grant.code, requestId: randomUUID() });
    await s.manage(fixture.owner, other.id, {
      action: "SUSPEND",
      reason: "模拟回退状态",
      requestId: randomUUID(),
    });
    await verifyMedia(db, other.id);
  });
  assert.equal(inventory(source, "after-second-organization.txt"), before);
  checks.otherOrganizationsExistingCampus = cutover(source, other.publicRef, "DENIED");
  pg("pg_dump", source, ["-Fc", "-f", second, source]);
  createDb(recovered);
  pg("pg_restore", recovered, ["--exit-on-error", "-d", recovered, second]);
  assert.equal(inventory(recovered, "after-full-restore.txt"), before);
  checks.approvedEntryAfterFullRestore = cutover(recovered, syntheticCampus, "PASS");
  checks.otherOrganizationsCampusAfterFullRestore = cutover(recovered, other.publicRef, "DENIED");
  await connected(recovered, async (db) => {
    const s = new LicensingStore(db);
    assert.equal((await s.effect(fixture.org)).status, "ACTIVE");
    assert.equal((await s.effect(other.id)).status, "SUSPENDED");
    await assert.rejects(s.status(otherAdmin, fixture.org), (e) => e.code === "FORBIDDEN");
    assert.equal((await s.publicByRef(syntheticCampus)).id, fixture.org);
    assert.equal(await db.student.count({ where: { tenantId: other.id, id: fixture.student } }), 0);
    await verifyMedia(db, other.id);
  });
  createDb(rollback);
  pg("pg_restore", rollback, ["--exit-on-error", "-d", rollback, first]);
  assert.equal(inventory(rollback, "prior-backup-restored.txt"), before);
  // An old single-tenant backup is never put in front of multi-organization traffic.
  // Restore to a fresh database and reapply fail-closed guards before any application could use it.
  runSql(rollback, join(migrationDir, target, "migration.sql"));
  runSql(rollback, join(dir, "runtime-grants.sql"), { runtime_role: runtimeRole });
  checks.previousBackupAfterGuardRestored = cutover(rollback, syntheticCampus, "DENIED");
  await connected(rollback, async (db) => {
    const s = new LicensingStore(db);
    assert.equal((await s.effect(fixture.org)).status, "UNACTIVATED");
    assert.equal(await s.isOwner(fixture.owner), false);
    assert.deepEqual(await s.listMemberships(otherAdmin), []);
    await assert.rejects(s.status(otherAdmin, fixture.org), (e) => e.code === "FORBIDDEN");
  });
  const report = {
    status: "PASS",
    oldMigrations: older.length,
    oldInventoryRows: before.split(/\r?\n/).length,
    oldInventorySha256: digest(before),
    existingInstitutions: 1,
    institutionsAfter: 2,
    syntheticInvoiceMinor: 4200,
    syntheticLedgerMinor: 4200,
    restoredPrivateFileReferences: 1,
    ownerMemberships: 0,
    initialGrantAfterReplay: 1,
    newerOrganizationStateAfterRestore: "SUSPENDED",
    previousBackupStateWithGuard: "UNACTIVATED",
    cutoverChecks: checks,
    databases: [source, recovered, rollback],
  };
  writeFileSync(join(output, "result.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ ...report, evidence: output }, null, 2));
}
try {
  await exercise();
} catch (e) {
  // Avoid printing SQL bound values, credentials, fixture hashes or complete tokens on an error.
  console.error(
    "合成恢复演练未通过。",
    e instanceof Error && e.name === "AssertionError"
      ? "验收断言失败"
      : (e?.code ?? e?.name ?? "ERROR"),
  );
  if (e?.stderr)
    console.error(
      String(e.stderr)
        .split(/\r?\n/)
        .filter((line) => /\bERROR:\s+(?!.*(?:password|token|digest|secret))/i.test(line))
        .slice(0, 1)
        .join(""),
    );
  process.exitCode = 1;
}
