/* global document, innerWidth */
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
  run = resolve(root, "artifacts/rc-a1652/run/management");
const load = (name) =>
  import(pathToFileURL(resolve(root, "apps/api/.dist-a1652-management/src/" + name + ".js")).href);
const requireApi = createRequire(resolve(root, "apps/api/package.json"));
const { PrismaPg } = requireApi("@prisma/adapter-pg"),
  { chromium } = createRequire(resolve(root, "package.json"))("playwright");
const { PrismaClient } = await load("generated/prisma/client"),
  { createApiApp } = await load("nest/api-app"),
  { createProductionApiOptions } = await load("nest/production-api-options");
const { createInvitePasswordHash } = await load("nest/invite-auth.service"),
  { managedAccountCapabilities } = await load("nest/invite-account.store");

test(
  "three browser roles report and manually resolve a campus-isolated pickup incident",
  { timeout: 240000 },
  async (t) => {
    const url = new URL(process.env.DATABASE_URL);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.port, "56520");
    const callbacks = [];
    const owner = { after: (fn) => callbacks.push(fn) };
    t.after(async () => {
      for (const fn of callbacks.reverse()) await fn();
    });
    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) });
    owner.after(() => db.$disconnect());
    const tenantId = randomUUID(),
      campusId = randomUUID(),
      west = randomUUID(),
      studentId = randomUUID();
    const privateRoot = process.env.A1652_MANAGEMENT_PRIVATE;
    assert(privateRoot);
    assert.equal(dirname(resolve(privateRoot)), resolve(root, "artifacts/rc-a1652/run/management-private"));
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
          username: "incident." + key,
          normalizedUsername: "incident." + key,
          displayName: "虚构" + key,
          passwordHash,
        },
      });
      accounts.push({
        username: "incident." + key,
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
    await db.student.create({
      data: {
        id: studentId,
        tenantId,
        campusId,
        classRef: "虚构一班",
        displayRef: "虚构接送异常学生",
        status: "ACTIVE",
      },
    });
    const options = createProductionApiOptions(db, accounts, {
      tenant_id: tenantId,
      actor_id: roleData.admin.actor,
    });
    const api = await createApiApp(options);
    await api.listen(0, "127.0.0.1");
    owner.after(() => api.close());
    const origin = await startRoleSites(
      owner,
      "http://127.0.0.1:" + api.getHttpServer().address().port,
      {
        root,
        run,
        distDirs: { user: ".next-a1652-management-user", admin: ".next-a1652-management-admin" },
      },
    );
    const browser = await chromium.launch({
      executablePath:
        process.env.USER_WEB_BROWSER ??
        "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
      headless: true,
    });
    owner.after(() => browser.close());
    const contexts = await Promise.all(
      [1, 2, 3].map(() => browser.newContext({ viewport: { width: 1366, height: 900 } })),
    );
    owner.after(() => Promise.all(contexts.map((context) => context.close())));
    const [admin, teacher, parent] = await Promise.all(
        contexts.map((context) => context.newPage()),
      ),
      errors = [];
    const incidentResponses = [];
    for (const page of [admin, teacher, parent]) {
      page.setDefaultTimeout(15000);
      page.on("pageerror", (error) => errors.push(error.message));
    }
    teacher.on("response", (response) => {
      if (new URL(response.url()).pathname.includes("pickup-exceptions"))
        incidentResponses.push({
          path: new URL(response.url()).pathname,
          status: response.status(),
        });
    });
    owner.after(async () => {
      const visible = await teacher
        .locator("body")
        .innerText()
        .catch(() => "unavailable");
      const probe = await teacher.request
        .get(origin + "/api-local/staff/pickup-exceptions")
        .catch(() => null);
      const payload = await probe?.json().catch(() => null);
      await writeFile(
        resolve(run, "pickup-browser-diagnostic.json"),
        JSON.stringify(
          {
            page: new URL(teacher.url()).pathname,
            visibleText: visible,
            incidentResponses,
            apiStatus: probe?.status(),
            apiErrorCode: payload?.error?.code,
            errors,
          },
          null,
          2,
        ) + "\n",
      );
    });
    async function login(page, key) {
      await page.goto(origin + "/web/login");
      await page.getByLabel("受邀账号", { exact: true }).fill("incident." + key);
      await page.getByLabel("密码", { exact: true }).fill(password);
      await page.locator("[data-invite-submit]").click();
      await page.locator("[data-invite-state=READY]").waitFor();
    }
    await login(teacher, "teacher");
    await teacher.goto(origin + "/web/staff/pickup");
    const teacherPanel = teacher.locator("[data-pickup-incidents]");
    await teacherPanel.getByLabel("学生", { exact: true }).selectOption(studentId);
    await teacherPanel.getByLabel("异常类别", { exact: true }).selectOption("OVERDUE");
    await teacherPanel.getByRole("checkbox").check();
    const submitted = teacher.waitForResponse(
      (response) =>
        response.url().endsWith("/api-local/staff/pickup-exceptions") &&
        response.request().method() === "POST",
    );
    await teacherPanel.getByRole("button", { name: "登记异常", exact: true }).click();
    const response = await submitted;
    assert.equal(response.status(), 201);
    const recordId = (await response.json()).data.id;
    await teacher
      .locator(`[data-pickup-incident="${recordId}"]`)
      .getByText(/待处理/u)
      .waitFor();
    await login(admin, "admin");
    await admin.goto(origin + "/admin/pickup-review");
    await admin.getByLabel("当前校区", { exact: true }).waitFor();
    if ((await admin.getByLabel("当前校区", { exact: true }).inputValue()) !== campusId) {
      await admin.getByLabel("当前校区", { exact: true }).selectOption(campusId);
      await admin.waitForLoadState("domcontentloaded");
    }
    const item = admin.locator(`[data-pickup-exception="${recordId}"]`);
    await item.waitFor();
    await item.getByLabel("处理方式", { exact: true }).selectOption("CONTACT_GUARDIAN");
    await item.getByRole("checkbox").check();
    const followed = admin.waitForResponse(
      (response) =>
        response.url().endsWith(`/pickup-exceptions/${recordId}/review`) &&
        response.request().method() === "POST",
    );
    await item.getByRole("button", { name: "记录跟进", exact: true }).click();
    assert.equal((await followed).status(), 200);
    await item.getByText("跟进中", { exact: true }).waitFor();
    await item.getByLabel("处理方式", { exact: true }).selectOption("INFORMATION_RECHECKED");
    await item.getByRole("checkbox").check();
    const resolved = admin.waitForResponse(
      (response) =>
        response.url().endsWith(`/pickup-exceptions/${recordId}/review`) &&
        response.request().method() === "POST",
    );
    await item.getByRole("button", { name: "确认结案", exact: true }).click();
    assert.equal((await resolved).status(), 200);
    await item.getByText("已结案", { exact: true }).waitFor();
    await admin.reload();
    await admin
      .locator(`[data-pickup-exception="${recordId}"]`)
      .getByText("已结案", { exact: true })
      .waitFor();
    const replay = await admin.request.post(
      origin + `/api/admin/pickup-exceptions/${recordId}/review`,
      { headers: { origin }, data: { version: 3, action: "RESOLVE", outcome: "CONTACT_GUARDIAN" } },
    );
    assert.equal(replay.status(), 409);
    await teacherPanel.getByRole("button", { name: "刷新异常记录", exact: true }).click();
    await teacher
      .locator(`[data-pickup-incident="${recordId}"]`)
      .getByText(/已结案/u)
      .waitFor();
    await admin.getByLabel("当前校区", { exact: true }).selectOption(west);
    await admin.getByText("当前校区暂无接送异常。", { exact: true }).waitFor();
    assert.equal(await admin.locator("[data-pickup-exception]").count(), 0);
    await login(parent, "parent");
    assert.equal(
      (await parent.request.get(origin + "/api-local/staff/pickup-exceptions")).status(),
      403,
    );
    assert.equal((await parent.request.get(origin + "/api/admin/pickup-exceptions")).status(), 403);
    const out = resolve(run, "pickup-browser");
    await mkdir(out, { recursive: true });
    for (const [name, page] of [
      ["admin", admin],
      ["teacher", teacher],
    ]) {
      await page.setViewportSize({ width: 390, height: 844 });
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.screenshot({ path: resolve(out, name + "-390.png"), fullPage: true });
    }
    const events =
      await db.$queryRaw`SELECT action,version FROM pickup_exception_events WHERE tenant_id=${tenantId}::uuid AND exception_id=${recordId}::uuid ORDER BY version`;
    assert.deepEqual(events, [
      { action: "REPORTED", version: 1 },
      { action: "FOLLOWED", version: 2 },
      { action: "RESOLVED", version: 3 },
    ]);
    assert.deepEqual(errors, []);
    await writeFile(
      resolve(out, "result.json"),
      JSON.stringify(
        {
          status: "PASS_REAL_PRISMA_THREE_BROWSER_ROLES",
          recordId,
          campusIsolation: true,
          parentDenied: true,
          terminalReplay: 409,
          auditEvents: events.length,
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
