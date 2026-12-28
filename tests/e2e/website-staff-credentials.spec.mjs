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
  run = resolve(root, "artifacts/rc-a1652/run/staff-credentials");
const load = (name) =>
  import(pathToFileURL(resolve(root, "apps/api/.dist-a1652-credentials/src/" + name + ".js")).href);
const requireApi = createRequire(resolve(root, "apps/api/package.json"));
const { PrismaPg } = requireApi("@prisma/adapter-pg"),
  { chromium } = createRequire(resolve(root, "apps/admin-web/package.json"))("playwright");
const { PrismaClient } = await load("generated/prisma/client"),
  { createApiApp } = await load("nest/api-app"),
  { createProductionApiOptions } = await load("nest/production-api-options");
const { createInvitePasswordHash } = await load("nest/invite-auth.service"),
  { managedAccountCapabilities } = await load("nest/invite-account.store");

test(
  "credential browser supports manual versions and rejects role or campus mixing",
  { timeout: 240000 },
  async (t) => {
    const url = new URL(process.env.DATABASE_URL);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.port, "56526");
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
      resolve(root, "artifacts/rc-a1652/run/credentials-private"),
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
          username: "credentials." + key,
          normalizedUsername: "credentials." + key,
          displayName: "虚构" + key,
          passwordHash,
        },
      });
      accounts.push({
        username: "credentials." + key,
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
    const { PrismaStaffCredentialsService } = await load(
      "modules/staff-credentials/prisma-staff-credentials.service",
    );
    const service = new PrismaStaffCredentialsService(db),
      date = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10),
      shift = (n) => new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10),
      context = {
        tenantId,
        campusId,
        actorId: roleData.admin.actor,
        capabilities: ["memberships:manage"],
      };
    for (const [category, offset] of [
      ["TEACHING_QUALIFICATION", 31],
      ["FIRST_AID_TRAINING", 30],
      ["CHILDCARE_TRAINING", -1],
    ])
      await service.create(context, {
        staffId: roleData.teacher.member,
        category,
        issueDate: shift(-365),
        expiryDate: shift(offset),
        responsibleRole: "CAMPUS_OWNER",
      });
    await service.create(
      { ...context, campusId: west },
      {
        staffId: roleData.admin.member,
        category: "TEACHING_QUALIFICATION",
        issueDate: shift(-365),
        expiryDate: shift(60),
        responsibleRole: "CAMPUS_OWNER",
      },
    );
    const membershipsBefore = JSON.stringify(
      await db.membership.findMany({ where: { tenantId }, orderBy: { id: "asc" } }),
    );
    await db.organizationLicense.create({
      data: {
        tenantId,
        features: ["core", "fees", "attendance"],
        startsAt: new Date(Date.now() - 60_000),
        endsAt: new Date(Date.now() + 3_600_000),
      },
    });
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
        distDirs: { user: ".next-a1652-credentials-user", admin: ".next-a1652-credentials-admin" },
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
      page.on("dialog", (d) => d.accept());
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
      await page.getByLabel("账号", { exact: true }).fill("credentials." + key);
      await page.getByLabel("密码", { exact: true }).fill(password);
      await page.locator("[data-invite-submit]").click();
      await page.locator("[data-invite-state=READY]").waitFor();
    }
    await login(admin, "admin");
    await admin.goto(origin + "/admin/staff-credentials");
    const campus = admin.getByLabel("当前校区", { exact: true });
    await campus.waitFor();
    if ((await campus.inputValue()) !== campusId) await campus.selectOption(campusId);
    await admin.locator("[data-credential-id]").nth(2).waitFor();
    for (const status of ["VALID", "EXPIRING_SOON", "EXPIRED"])
      assert.equal(
        (await admin.locator('[data-credential-count="' + status + '"]').innerText()).trim(),
        "1",
      );
    const register = admin.locator('summary[data-action-kind="primary"]').filter({ hasText: "登记资格材料" });
    const create = admin.locator("[data-credential-create]");
    await register.waitFor();
    assert.equal(await create.isVisible(), false);
    await register.press("Enter");
    await create.waitFor();
    await create.getByRole("combobox", { name: "所属老师", exact: true }).selectOption(roleData.admin.member);
    await create.getByLabel("签发日期", { exact: true }).fill(shift(-30));
    await create.getByLabel("到期日期", { exact: true }).fill(shift(90));
    const createdResponse = admin.waitForResponse(
      (r) => r.url().endsWith("/api/admin/staff-credentials") && r.request().method() === "POST",
    );
    await create.getByRole("button", { name: "登记材料", exact: true }).click();
    assert.equal((await createdResponse).status(), 201);
    const record = (await service.list(context)).records.find(
      (r) => r.staffId === roleData.admin.member,
    );
    assert(record);
    const row = admin.locator('[data-credential-id="' + record.id + '"]');
    await row.waitFor();
    const stale = await contexts[0].newPage();
    stale.on("dialog", (d) => d.accept());
    await stale.goto(origin + "/admin/staff-credentials");
    const staleRow = stale.locator('[data-credential-id="' + record.id + '"]');
    await staleRow.waitFor();
    await staleRow.locator(":scope > details > summary").click();
    await row.locator(":scope > details > summary").click();
    await staleRow.locator("summary").filter({ hasText: "编辑资格材料" }).click();
    await row.locator("summary").filter({ hasText: "编辑资格材料" }).click();
    await row.getByLabel("到期日期", { exact: true }).fill(shift(120));
    const editResponse = admin.waitForResponse((r) => r.url().endsWith("/" + record.id + "/edit"));
    await row.getByRole("button", { name: "保存修改", exact: true }).click();
    assert.equal((await editResponse).status(), 200);
    async function checkHistory() {
      const summary = row.locator("summary").filter({ hasText: "修改历史（2）" });
      await summary.waitFor({ state: "attached" });
      await row.locator(":scope > details > summary").click();
      await summary.click();
      const entries = await row.locator("ol li").allInnerTexts();
      assert.equal(entries.length, 2);
      assert.ok(entries.some((entry) => entry.includes("登记") && entry.includes(shift(90))));
      assert.ok(entries.some((entry) => entry.includes("修改") && entry.includes(shift(120))));
      assert.doesNotMatch(await row.innerText(), /第\s*\d+\s*版|版本\s*\d+/u);
    }
    const updated = (await service.list(context)).records.find((r) => r.id === record.id);
    assert.equal(updated.version, 2);
    assert.equal(updated.expiryDate, shift(120));
    await checkHistory();
    const duplicate = stale.waitForResponse((r) => r.url().endsWith("/" + record.id + "/edit"));
    await staleRow.getByRole("button", { name: "保存修改", exact: true }).click();
    assert.equal((await duplicate).status(), 409);
    await stale
      .getByText("材料已更新或已有同类材料，请刷新后编辑现有记录。", { exact: true })
      .waitFor();
    await admin.reload();
    await checkHistory();
    await admin.getByLabel("当前校区", { exact: true }).selectOption(west);
    await admin.waitForFunction(
      () => document.querySelectorAll("[data-credential-id]").length === 1,
    );
    assert.equal(await admin.locator('[data-credential-id="' + record.id + '"]').count(), 0);
    await admin.getByLabel("当前校区", { exact: true }).selectOption(campusId);
    await checkHistory();
    for (const [page, key] of [
      [teacher, "teacher"],
      [parent, "parent"],
    ]) {
      await login(page, key);
      assert.equal((await page.request.get(origin + "/api/admin/staff-credentials")).status(), 403);
      await page.goto(origin + "/admin/staff-credentials");
      assert(!new URL(page.url()).pathname.startsWith("/admin/"));
    }
    assert.equal((await teacher.request.get(origin + "/api-local/staff/tasks")).status(), 200);
    assert.equal(
      JSON.stringify(await db.membership.findMany({ where: { tenantId }, orderBy: { id: "asc" } })),
      membershipsBefore,
    );
    const publicPage = await contexts[2].newPage();
    await publicPage.goto(origin + "/web/visitor/institution/teachers");
    assert(!(await publicPage.locator("body").innerText()).includes(record.id));
    assert.equal(
      (await service.list(context)).records.find((r) => r.id === record.id).history.length,
      2,
    );
    await admin.setViewportSize({ width: 390, height: 844 });
    await admin.waitForFunction(
      () => getComputedStyle(document.querySelector(".admin-sidebar")).visibility === "hidden",
    );
    await admin.getByRole("button", { name: "打开菜单", exact: true }).click();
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
    assert.deepEqual(errors, []);
    const out = resolve(run, "browser");
    await mkdir(out, { recursive: true });
    await admin.screenshot({ path: resolve(out, "admin-390.png"), fullPage: true });
    await writeFile(
      resolve(out, "result.json"),
      JSON.stringify(
        {
          status: "PASS_REAL_DATABASE_CREDENTIAL_BROWSER",
          versions: 2,
          staleWrite: 409,
          campusIsolation: true,
          rolesDenied: ["teacher", "parent"],
          expiredTeacherStillHasTasks: true,
          membershipsUnchanged: true,
          publicPageDoesNotExposeCredential: true,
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
