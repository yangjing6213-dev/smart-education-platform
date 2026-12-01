/* global document, window, innerWidth, getComputedStyle */
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import process from "node:process";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { URL, fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { startRoleSites } from "./helpers/website-role-fixture.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url)),
  run = resolve(root, "artifacts/rc-a1652/run/statistics");
const load = (name) =>
  import(pathToFileURL(resolve(root, "apps/api/.dist-a1652-statistics/src/" + name + ".js")).href);
const requireApi = createRequire(resolve(root, "apps/api/package.json"));
const { PrismaPg } = requireApi("@prisma/adapter-pg"),
  { chromium } = createRequire(resolve(root, "package.json"))("playwright");
const { PrismaClient } = await load("generated/prisma/client"),
  { createApiApp } = await load("nest/api-app"),
  { createProductionApiOptions } = await load("nest/production-api-options");
const { createInvitePasswordHash } = await load("nest/invite-auth.service"),
  { managedAccountCapabilities } = await load("nest/invite-account.store");

test(
  "statistics browser reads exact campus and class totals and leaves source records unchanged",
  { timeout: 240000 },
  async (t) => {
    const url = new URL(process.env.DATABASE_URL);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.port, "56524");
    const callbacks = [];
    const owner = { after: (fn) => callbacks.push(fn) };
    t.after(async () => {
      for (const fn of callbacks.reverse()) await fn();
    });
    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) });
    owner.after(() => db.$disconnect());
    const tenantId = randomUUID(),
      campusId = randomUUID(),
      west = randomUUID();
    const privateRoot = process.env.A1652_MANAGEMENT_PRIVATE;
    assert(privateRoot);
    assert.equal(
      dirname(resolve(privateRoot)),
      resolve(root, "artifacts/rc-a1652/run/statistics-private"),
    );
    const keyFile = resolve(privateRoot, "directory.key");
    await writeFile(keyFile, randomBytes(32).toString("base64") + "\n", { flag: "wx" });
    process.env.DIRECTORY_PRIVATE_KEY_FILE = keyFile;
    await db.tenant.create({
      data: {
        id: tenantId,
        slug: "browser-incident-" + tenantId,
        name: "虚构异常浏览器机构",
        status: "ACTIVE",
      },
    });
    await db.campus.createMany({
      data: [
        { id: campusId, tenantId, name: "四小校区", status: "ACTIVE" },
        { id: west, tenantId, name: "滨海校区", status: "ACTIVE" },
      ],
    });
    const password = randomBytes(20).toString("base64url") + "a1",
      passwordHash = await createInvitePasswordHash(password),
      accounts = [];
    const roleData = {};
    for (const [key, role] of [
      ["admin", "INSTITUTION_ADMIN"],
      ["teacher", "STAFF"],
      ["parent", "GUARDIAN"],
    ]) {
      const actor = randomUUID(),
        member = randomUUID(),
        campuses = key === "admin" ? [campusId, west] : [campusId];
      roleData[key] = { actor, member };
      await db.user.create({ data: { id: actor, status: "ACTIVE" } });
      await db.membership.create({
        data: { id: member, tenantId, userId: actor, status: "ACTIVE", role },
      });
      await db.membershipCampus.createMany({
        data: campuses.map((campusId) => ({ tenantId, campusId, membershipId: member })),
      });
      if (key === "teacher")
        await db.membershipClass.create({
          data: { tenantId, campusId, membershipId: member, classRef: "虚构一班" },
        });
      await db.inviteAuthAccount.create({
        data: {
          userId: actor,
          username: "statistics." + key,
          normalizedUsername: "statistics." + key,
          displayName: "虚构" + key,
          passwordHash,
        },
      });
      accounts.push({
        username: "statistics." + key,
        password_hash: passwordHash,
        identity: { actor_id: actor, display_name: "虚构" + key },
        memberships: [
          {
            tenant_id: tenantId,
            campus_ids: campuses,
            status: "ACTIVE",
            capabilities: managedAccountCapabilities(role),
          },
        ],
      });
    }
    const date = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10),
      beforeDate = new Date(Date.parse(date) - 86400000).toISOString().slice(0, 10),
      emptyDate = new Date(Date.parse(date) + 86400000).toISOString().slice(0, 10);
    const child = randomUUID(),
      otherClass = randomUUID(),
      westChild = randomUUID();
    for (const [target, cls] of [
      [campusId, "虚构一班"],
      [campusId, "虚构二班"],
      [west, "虚构一班"],
    ])
      await db.$executeRaw`INSERT INTO campus_classes(tenant_id,campus_id,class_ref) VALUES(${tenantId}::uuid,${target}::uuid,${cls})`;
    const secondActor = randomUUID(),
      secondMember = randomUUID(),
      westActor = randomUUID(),
      westMember = randomUUID();
    for (const [actor, member, target, cls] of [
      [secondActor, secondMember, campusId, "虚构二班"],
      [westActor, westMember, west, "虚构一班"],
    ]) {
      await db.user.create({ data: { id: actor, status: "ACTIVE" } });
      await db.membership.create({
        data: { tenantId, id: member, userId: actor, role: "STAFF", status: "ACTIVE" },
      });
      await db.membershipCampus.create({
        data: { tenantId, campusId: target, membershipId: member },
      });
      await db.membershipClass.create({
        data: { tenantId, campusId: target, membershipId: member, classRef: cls },
      });
    }
    for (const [id, target, cls, member] of [
      [child, campusId, "虚构一班", roleData.teacher.member],
      [otherClass, campusId, "虚构二班", secondMember],
      [westChild, west, "虚构一班", westMember],
    ]) {
      await db.student.create({
        data: {
          tenantId,
          campusId: target,
          id,
          classRef: cls,
          displayRef: "虚构统计学生",
          status: "ACTIVE",
        },
      });
      await db.attendanceRecord.create({
        data: {
          tenantId,
          campusId: target,
          studentId: id,
          classRef: cls,
          serviceDate: new Date(date + "T00:00:00.000Z"),
          status: "ARRIVED",
          arrivalTime: "09:00",
          recordedByMembershipId: member,
          updatedByMembershipId: member,
        },
      });
      await db.workTask.create({
        data: {
          tenantId,
          campusId: target,
          classRef: cls,
          code: "DAILY_CHECK",
          targetType: "CLASS",
          targetRef: cls,
          dueDate: new Date(date + "T00:00:00.000Z"),
          priority: "NORMAL",
          createdByMembershipId: target === campusId ? roleData.admin.member : westMember,
          assigneeMembershipId: member,
          updatedByMembershipId: member,
        },
      });
    }
    await db.workTask.create({
      data: {
        tenantId,
        campusId,
        classRef: "虚构一班",
        code: "DAILY_CHECK",
        targetType: "CLASS",
        targetRef: "虚构一班",
        dueDate: new Date(beforeDate + "T00:00:00.000Z"),
        priority: "NORMAL",
        createdByMembershipId: roleData.admin.member,
        assigneeMembershipId: roleData.teacher.member,
        updatedByMembershipId: roleData.admin.member,
      },
    });
    await db.pickupException.create({
      data: {
        tenantId,
        campusId,
        studentId: child,
        classRef: "虚构一班",
        date: new Date(date + "T00:00:00.000Z"),
        category: "OVERDUE",
        createdByMembershipId: roleData.teacher.member,
      },
    });
    const application = await db.bindingApplication.create({
      data: {
        tenantId,
        campusId,
        applicantUserId: roleData.parent.actor,
        onboardingScopeRef: randomUUID(),
        studentCandidateRef: child,
        status: "APPROVED",
        reviewedByMembershipId: roleData.admin.member,
        reviewedAt: new Date(),
      },
    });
    const binding = await db.guardianRelationship.create({
      data: {
        tenantId,
        campusId,
        bindingApplicationId: application.id,
        guardianUserId: roleData.parent.actor,
        studentId: child,
        approvedByMembershipId: roleData.admin.member,
        approvedAt: new Date(),
      },
    });
    const healthInstant = new Date(Date.parse(date + "T00:00:00.000Z") - 8 * 3600000 + 5 * 60000);
    await db.healthIncident.create({
      data: {
        tenantId,
        campusId,
        studentId: child,
        guardianRelationshipId: binding.id,
        guardianUserId: roleData.parent.actor,
        guardianRelationshipVersion: 1,
        observationCode: "ROUTINE_OBSERVATION",
        dispositionCode: "OBSERVATION_RECHECKED",
        createdByMembershipId: roleData.teacher.member,
        updatedByMembershipId: roleData.teacher.member,
        createdAt: new Date(healthInstant.getTime() - 60000),
        updatedAt: healthInstant,
      },
    });
    const snapshot = async () =>
        JSON.stringify(
          await Promise.all([
            db.workTask.findMany({ where: { tenantId } }),
            db.attendanceRecord.findMany({ where: { tenantId } }),
            db.pickupException.findMany({ where: { tenantId } }),
            db.healthIncident.findMany({ where: { tenantId } }),
          ]),
        ),
      initial = await snapshot();
    const options = createProductionApiOptions(db, accounts, {
        tenant_id: tenantId,
        actor_id: roleData.admin.actor,
      }),
      api = await createApiApp(options);
    await api.listen(0, "127.0.0.1");
    owner.after(() => api.close());
    const origin = await startRoleSites(
      owner,
      "http://127.0.0.1:" + api.getHttpServer().address().port,
      {
        root,
        run,
        distDirs: { user: ".next-a1652-statistics-user", admin: ".next-a1652-statistics-admin" },
      },
    );
    const browser = await chromium.launch({
      executablePath:
        process.env.USER_WEB_BROWSER ??
        "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
      headless: true,
      args: ["--no-proxy-server"],
    });
    owner.after(() => browser.close());
    const contexts = await Promise.all(
      [1, 2, 3].map(() => browser.newContext({ viewport: { width: 1366, height: 900 } })),
    );
    owner.after(() => Promise.all(contexts.map((c) => c.close())));
    const [admin, teacher, parent] = await Promise.all(contexts.map((c) => c.newPage())),
      errors = [];
    for (const page of [admin, teacher, parent]) {
      page.setDefaultTimeout(15000);
      page.on("pageerror", (e) => errors.push(e.message));
    }
    owner.after(async () => {
      await writeFile(
        resolve(run, "browser-diagnostic.json"),
        JSON.stringify(
          {
            path: new URL(admin.url()).pathname,
            text: await admin
              .locator("body")
              .innerText()
              .catch(() => ""),
            errors,
          },
          null,
          2,
        ) + "\n",
      );
    });
    async function login(page, key) {
      await page.goto(origin + "/web/login");
      await page.getByLabel("受邀账号", { exact: true }).fill("statistics." + key);
      await page.getByLabel("密码", { exact: true }).fill(password);
      await page.locator("[data-invite-submit]").click();
      await page.locator("[data-invite-state=READY]").waitFor();
    }
    async function total(n) {
      await admin.waitForFunction(
        (n) =>
          document.querySelector('[data-statistics-total="total"]')?.textContent?.trim() ===
          String(n),
        n,
      );
    }
    await login(admin, "admin");
    await admin.goto(origin + "/admin/statistics");
    const campus = admin.getByLabel("当前校区", { exact: true });
    await campus.waitFor();
    if ((await campus.inputValue()) !== campusId) {
      await campus.selectOption(campusId);
      await admin.waitForLoadState("domcontentloaded");
    }
    await total(6);
    for (const [kind, n] of [
      ["TASK", 2],
      ["ATTENDANCE", 2],
      ["PICKUP_EXCEPTION", 1],
      ["HEALTH_INCIDENT", 1],
    ])
      assert.equal(
        (await admin.locator('[data-statistics-total="' + kind + '"]').innerText()).trim(),
        String(n),
      );
    assert.equal(await admin.locator("[data-statistics-source]").count(), 6);
    const group = admin.locator("[data-statistics-group]").first();
    await group.locator("summary").click();
    assert(await group.locator("[data-statistics-source]").first().isVisible());
    await admin.getByLabel("班级筛选", { exact: true }).selectOption("虚构二班");
    await admin.getByRole("button", { name: "应用筛选", exact: true }).click();
    await total(2);
    assert.equal(await admin.locator("[data-statistics-source]").count(), 2);
    await admin.getByLabel("开始日期", { exact: true }).fill(emptyDate);
    await admin.getByLabel("结束日期", { exact: true }).fill(emptyDate);
    await admin.getByRole("button", { name: "应用筛选", exact: true }).click();
    await total(0);
    await admin.getByText("当前筛选条件下暂无统计。", { exact: true }).waitFor();
    await admin.getByLabel("当前校区", { exact: true }).selectOption(west);
    await total(2);
    assert.equal(await admin.locator("[data-statistics-source]").count(), 2);
    for (const [page, key] of [
      [teacher, "teacher"],
      [parent, "parent"],
    ]) {
      await login(page, key);
      assert.equal((await page.request.get(origin + "/api/admin/campus-statistics")).status(), 403);
      await page.goto(origin + "/admin/statistics");
      assert(!new URL(page.url()).pathname.startsWith("/admin/"));
    }
    await admin.setViewportSize({ width: 390, height: 844 });
    await admin.waitForFunction(
      () => getComputedStyle(document.querySelector(".admin-sidebar")).visibility === "hidden",
    );
    await admin.getByRole("button", { name: "打开菜单", exact: true }).click();
    assert.equal(
      await admin
        .getByRole("button", { name: "关闭菜单", exact: true })
        .getAttribute("aria-expanded"),
      "true",
    );
    await admin.keyboard.press("Escape");
    await admin.waitForFunction(
      () => getComputedStyle(document.querySelector(".admin-sidebar")).visibility === "hidden",
    );
    assert(
      await admin
        .getByRole("button", { name: "打开菜单", exact: true })
        .evaluate((el) => el === document.activeElement),
    );
    await admin.evaluate(() => window.scrollTo(0, 0));
    assert(await admin.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.equal(await snapshot(), initial);
    assert.deepEqual(errors, []);
    const out = resolve(run, "browser");
    await mkdir(out, { recursive: true });
    await admin.screenshot({ path: resolve(out, "admin-390.png"), fullPage: true });
    await writeFile(
      resolve(out, "result.json"),
      JSON.stringify(
        {
          status: "PASS_REAL_DATABASE_STATISTICS_BROWSER",
          fourKinds: { TASK: 2, ATTENDANCE: 2, PICKUP_EXCEPTION: 1, HEALTH_INCIDENT: 1, total: 6 },
          otherClass: 2,
          otherCampus: 2,
          emptyDate: 0,
          sourceVersionsVisible: true,
          businessRecordsUnchanged: true,
          rolesDenied: ["staff", "parent"],
          mobileWidths: [390],
          errors,
          remoteWrites: false,
        },
        null,
        2,
      ) + "\n",
    );
  },
);
