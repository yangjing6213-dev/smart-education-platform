/* global document, innerWidth, getComputedStyle */
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import process from "node:process";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { URL, fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { startRoleSites } from "./helpers/website-role-fixture.mjs";
import { browserApiModuleUrl, resolveReleaseBrowserPaths } from "./helpers/release-browser-paths.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url)),
  builds = process.env.TASK20_BROWSER_ARTIFACT_ROOT ? resolveReleaseBrowserPaths(root) : undefined,
  run = builds ? resolve(builds.artifactRoot, "supplies") : resolve(root, "artifacts/rc-a1652/run/supplies");
const load = (name) =>
  import(builds ? browserApiModuleUrl(root, name + ".js") : pathToFileURL(resolve(root, "apps/api/.dist-a1652-supplies/src/" + name + ".js")).href);
const requireApi = createRequire(resolve(root, "apps/api/package.json"));
const { PrismaPg } = requireApi("@prisma/adapter-pg"),
  { chromium } = createRequire(resolve(root, "apps/admin-web/package.json"))("playwright");
const { PrismaClient } = await load("generated/prisma/client"),
  { createApiApp } = await load("nest/api-app"),
  { createProductionApiOptions } = await load("nest/production-api-options");
const { PrismaSupplyRequestService } = await load("modules/supplies/prisma-supply-request.service");
const { createInvitePasswordHash } = await load("nest/invite-auth.service"),
  { managedAccountCapabilities } = await load("nest/invite-account.store");

test(
  "three browser roles submit, return, approve and claim a campus-isolated supply request",
  { timeout: 240000 },
  async (t) => {
    const url = new URL(process.env.DATABASE_URL);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.port, "56522");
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
      resolve(builds?.artifactRoot ?? resolve(root, "artifacts/rc-a1652/run"), "supplies-private"),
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
    for (const [key, role] of [
      ["admin", "INSTITUTION_ADMIN"],
      ["teacher", "STAFF"],
      ["parent", "GUARDIAN"],
    ]) {
      const actor = randomUUID(),
        member = randomUUID(),
        campuses = key === "admin" ? [campusId, west] : [campusId];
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
          username: "supply." + key,
          normalizedUsername: "supply." + key,
          displayName: "虚构" + key,
          passwordHash,
        },
      });
      accounts.push({
        username: "supply." + key,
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
    for (const target of [campusId, west])
      await db.$executeRaw`INSERT INTO campus_classes(tenant_id,campus_id,class_ref) VALUES(${tenantId}::uuid,${target}::uuid,'虚构一班')`;
    const writer = randomUUID(),
      writerMember = randomUUID();
    await db.user.create({ data: { id: writer, status: "ACTIVE" } });
    await db.membership.create({
      data: { tenantId, id: writerMember, userId: writer, role: "STAFF", status: "ACTIVE" },
    });
    await db.membershipCampus.create({
      data: { tenantId, campusId: west, membershipId: writerMember },
    });
    await db.membershipClass.create({
      data: { tenantId, campusId: west, membershipId: writerMember, classRef: "虚构一班" },
    });
    const service = new PrismaSupplyRequestService(db),
      westScope = {
        tenantId,
        campusId: west,
        actorId: writer,
        capabilities: managedAccountCapabilities("STAFF"),
      };
    let westRow = await service.create(westScope, {
      classRef: "虚构一班",
      catalog: "CLEANING_SET",
      quantity: 1,
      purpose: "DAILY_OPERATION",
    });
    westRow = await service.command(westScope, westRow.id, { version: 1, action: "SUBMIT" });
    await db.organizationLicense.create({
      data: { tenantId, features: ["core", "fees", "attendance"],
        startsAt: new Date(Date.now() - 60_000), endsAt: new Date(Date.now() + 3_600_000) },
    });
    const options = createProductionApiOptions(db, accounts);
    const api = await createApiApp(options);
    await api.listen(0, "127.0.0.1");
    owner.after(() => api.close());
    const origin = await startRoleSites(
      owner,
      "http://127.0.0.1:" + api.getHttpServer().address().port,
      {
        root,
        run: builds?.artifactRoot ?? run,
        distDirs: builds ? { user: builds.userDistDirectory, admin: builds.adminDistDirectory }
          : { user: ".next-a1652-supplies-user", admin: ".next-a1652-supplies-admin" },
        ...(builds ? {adminTsconfig: "next.tsconfig.json"} : {}),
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
            teacherPath: new URL(teacher.url()).pathname,
            teacherText: await teacher
              .locator("body")
              .innerText()
              .catch(() => ""),
            adminPath: new URL(admin.url()).pathname,
            adminText: await admin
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
      await page.getByLabel("账号", { exact: true }).fill("supply." + key);
      await page.getByLabel("密码", { exact: true }).fill(password);
      await page.locator("[data-invite-submit]").click();
      await page.locator("[data-invite-state=READY]").waitFor();
    }
    async function click(page, item, name, suffix) {
      await item.getByRole("checkbox").check();
      const response = page.waitForResponse(
        (r) => r.url().endsWith(suffix) && r.request().method() === "POST",
      );
      await item.getByRole("button", { name, exact: true }).click();
      assert.equal((await response).status(), 200);
    }
    await login(teacher, "teacher");
    await teacher.goto(origin + "/web/staff/workbench");
    await teacher
      .getByRole("navigation", { name: "老师任务" })
      .getByRole("link", { name: "物资申请", exact: true })
      .click();
    const panel = teacher.locator("[data-supply-panel]"),
      form = panel.locator("form");
    const classes = form.getByLabel("班级", { exact: true });
    await classes.waitFor();
    assert.deepEqual(await classes.locator("option").allTextContents(), ["虚构一班", "校区共用"]);
    assert.equal(await form.getByText("申请内容", { exact: true }).count(), 0);
    const openOptions = type => picker(type).selectOption("__manage");
    const dialog = teacher.getByRole("dialog");
    const picker = type => form.getByLabel(type, { exact: true });
    await mkdir(resolve(run, "browser"), { recursive: true });
    for (const width of [1366, 390, 320]) {
      await teacher.setViewportSize({ width, height: 890 });
      assert.ok(await teacher.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await classes.blur();
      await classes.scrollIntoViewIfNeeded();
      if (width === 320) await classes.selectOption({ label: "校区共用" });
      await classes.focus();
      assert.equal(await classes.locator("option[value=__manage]").count(), 0);
      assert.equal(await teacher.getByRole("button", {name: "自定义选项", exact: true}).count(), 0);
      for (const type of ["物资", "用途"]) {
        const select = picker(type);
        assert.equal(await select.locator("option").last().getAttribute("value"), "__manage");
        await openOptions(type);
        await dialog.getByLabel("新增" + type).waitFor();
        assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
        await dialog.getByRole("button", {name: "关闭"}).click();
      }
      await classes.blur();
      await form.screenshot({ path: resolve(run, "browser", "form-" + width + ".png") });
    }
    await classes.focus();
    for (const type of ["物资", "用途"]) {
      await openOptions(type);
      await dialog.getByLabel("新增" + type).fill("模拟" + type);
      if (type === "用途") await dialog.getByLabel("用途分类").selectOption("DAILY_OPERATION");
      await dialog.getByRole("button", { name: "添加", exact: true }).click();
      assert.equal(await picker(type).locator("option:checked").innerText(), "模拟" + type);
      await openOptions(type);
      await dialog.getByLabel("新增" + type).fill("模拟" + type);
      await dialog.getByRole("button", { name: "添加", exact: true }).click();
      await dialog.getByRole("alert").filter({ hasText: "同名" }).waitFor();
      assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
      await teacher.keyboard.press("Escape");
    }
    await teacher.reload();
    await classes.selectOption({ label: "校区共用" });
    for (const type of ["物资", "用途"]) await picker(type).selectOption({ label: "模拟" + type });
    await form.getByLabel("采购金额（元）").fill("12.34");
    await form.getByRole("checkbox").check();
    await form.getByRole("button", { name: "保存草稿", exact: true }).click();
    const shared = teacher.locator("[data-supply-request]").filter({ hasText: "模拟物资" });
    await shared.getByText("校区共用 · 1 份 · 模拟用途（日常运营）").waitFor();
    await shared.getByText(/采购金额：¥12\.34/).waitFor();
    const sharedId = await shared.getAttribute("data-supply-request");
    for (const type of ["物资", "用途"]) {
      await openOptions(type);
      const remove = dialog.getByRole("button", { name: "删除模拟" + type });
      await remove.waitFor();
      if (type === "用途") await dialog.screenshot({ path: resolve(run, "browser", "options-320.png") });
      await remove.click();
      assert.equal(await remove.count(), 0);
      await dialog.getByRole("button", { name: "关闭" }).click();
    }
    await teacher.reload();
    await shared.waitFor();
    for (const type of ["物资", "用途"]) {
      assert.ok(!(await picker(type).locator("option").allTextContents()).includes("模拟" + type));
    }
    await shared.getByRole("button", { name: "修改申请" }).click();
    assert.equal(await picker("用途").locator("option:checked").innerText(), "模拟用途");
    const oldSubmit = shared.getByRole("button", { name: "提交审核", exact: true });
    const submitChanges = form.getByRole("button", { name: "保存并送审", exact: true });
    const amount = form.getByLabel("采购金额（元）");
    await form.getByLabel("数量（份）", { exact: true }).fill("3");
    await amount.fill("0");
    await form.getByText("采购金额：0.00 元（免费）", {exact:true}).waitFor();
    await amount.fill("");
    await form.getByText("采购金额：待核价", {exact:true}).waitFor();
    await form.getByRole("checkbox").check();
    assert.ok(await submitChanges.isEnabled());
    assert.ok(await oldSubmit.isDisabled());
    await amount.fill("15.67");
    assert.ok(await submitChanges.isDisabled());
    await form.getByRole("checkbox").check();
    let preview;
    teacher.once("dialog", async dialog => { preview = dialog.message(); await dialog.dismiss(); });
    await submitChanges.click();
    assert.match(preview, /3 份/);
    assert.match(preview, /15\.67 元/);
    assert.equal(await amount.inputValue(), "15.67");
    await shared.getByText(/采购金额：¥12\.34/).waitFor();
    assert.ok(await oldSubmit.isDisabled());
    await form.getByRole("button", { name: "取消修改" }).click();
    await click(teacher, shared, "提交审核", "/" + sharedId + "/command");
    await shared.getByText("待审核", { exact: true }).waitFor();
    await teacher.setViewportSize({ width: 1366, height: 900 });
    await classes.selectOption("虚构一班");
    await form.getByLabel("数量（份）", { exact: true }).fill("2");
    await form.getByLabel("采购金额（元）").fill("12.34");
    await form.getByRole("checkbox").check();
    const creation = teacher.waitForResponse(
      (r) =>
        r.url().endsWith("/api-local/staff/supply-requests") && r.request().method() === "POST",
    );
    await form.getByRole("button", { name: "保存草稿", exact: true }).click();
    const created = await creation;
    assert.equal(created.status(), 201);
    const receipt = (await created.json()).data;
    assert.equal(receipt.purchaseAmountCents, 1234);
    const recordId = receipt.id;
    let item = teacher.locator('[data-supply-request="' + recordId + '"]');
    await item.getByText("草稿", { exact: true }).waitFor();
    await click(teacher, item, "提交审核", "/" + recordId + "/command");
    await item.getByText("待审核", { exact: true }).waitFor();
    await login(admin, "admin");
    await admin.goto(origin + "/admin/supply-request-review");
    const campus = admin.getByLabel("当前校区", { exact: true });
    await campus.waitFor();
    if ((await campus.inputValue()) !== campusId) {
      await campus.selectOption(campusId);
      await admin.waitForLoadState("domcontentloaded");
    }
    let reviewed = admin.locator('[data-supply-request="' + recordId + '"]');
    await reviewed.getByText("待审核", { exact: true }).waitFor();
    const sharedReview = admin.locator('[data-supply-request="' + sharedId + '"]');
    await sharedReview.getByText("校区共用 · 1 份 · 模拟用途（日常运营）").waitFor();
    await click(admin, sharedReview, "不通过", "/" + sharedId + "/review");
    await sharedReview.getByText("待审核", { exact: true }).waitFor({ state: "hidden" });
    await panel.getByRole("button", { name: "刷新物资申请", exact: true }).click();
    await shared.getByText("待审核", { exact: true }).waitFor({ state: "hidden" });
    assert.deepEqual(
      [await sharedReview.locator("strong").innerText(), await shared.locator("strong").innerText()],
      ["审核未通过", "审核未通过"],
      "管理端和老师端都应显示审核结果，不能把不通过一律解释为缺货。",
    );
    assert.doesNotMatch(await admin.locator("[data-supply-panel] header").first().innerText(), /标记缺货/);
    assert.equal(await shared.getByRole("button", { name: "确认领取" }).count(), 0);
    await click(admin, reviewed, "退回修改", "/" + recordId + "/review");
    await reviewed.getByText("已退回", { exact: true }).waitFor();
    await panel.getByRole("button", { name: "刷新物资申请", exact: true }).click();
    await item.getByText("已退回", { exact: true }).waitFor();
    await item.getByRole("button", { name: "修改申请", exact: true }).click();
    await form.getByLabel("数量（份）", { exact: true }).fill("3");
    await form.getByLabel("采购金额（元）").fill("12.34");
    await form.getByRole("checkbox").check();
    const edit = teacher.waitForResponse(
      (r) => r.url().endsWith("/" + recordId + "/edit") && r.request().method() === "POST",
    );
    await form.getByRole("button", { name: "保存修改", exact: true }).click();
    assert.equal((await edit).status(), 200);
    await item.getByText("草稿", { exact: true }).waitFor();
    await click(teacher, item, "提交审核", "/" + recordId + "/command");
    await item.getByText("待审核", { exact: true }).waitFor();
    await admin.getByRole("button", { name: "刷新物资申请", exact: true }).click();
    await reviewed.getByText("待审核", { exact: true }).waitFor();
    await reviewed.getByText(/采购金额：¥12\.34/).waitFor();
    await click(admin, reviewed, "通过", "/" + recordId + "/review");
    await reviewed.getByText("可领取", { exact: true }).waitFor();
    await panel.getByRole("button", { name: "刷新物资申请", exact: true }).click();
    await item.getByText("可领取", { exact: true }).waitFor();
    await click(teacher, item, "确认领取", "/" + recordId + "/command");
    await item.getByText("已领取", { exact: true }).waitFor();
    assert.equal(await item.getByRole("button", { name: "确认领取", exact: true }).count(), 0);
    await teacher.reload();
    await teacher
      .locator('[data-supply-request="' + recordId + '"]')
      .getByText("已领取", { exact: true })
      .waitFor();
    const replay = await teacher.request.post(
      origin + "/api-local/staff/supply-requests/" + recordId + "/command",
      { headers: { origin }, data: { version: 7, action: "CLAIM" } },
    );
    assert.equal(replay.status(), 409);
    await admin.reload();
    await admin
      .locator('[data-supply-request="' + recordId + '"]')
      .getByText("已领取", { exact: true })
      .waitFor();
    await admin.getByLabel("当前校区", { exact: true }).selectOption(west);
    await admin.locator('[data-supply-request="' + westRow.id + '"]').waitFor();
    assert.equal(await admin.locator('[data-supply-request="' + recordId + '"]').count(), 0);
    assert.equal(await admin.locator('[data-supply-request="' + sharedId + '"]').count(), 0);
    await login(parent, "parent");
    assert.equal(
      (await parent.request.get(origin + "/api-local/staff/supply-requests")).status(),
      403,
    );
    assert.equal((await parent.request.get(origin + "/api/admin/supply-requests")).status(), 403);
    const events =
      await db.$queryRaw`SELECT action,version FROM supply_request_events WHERE tenant_id=${tenantId}::uuid AND request_id=${recordId}::uuid ORDER BY version`;
    assert.deepEqual(
      events.map((e) => e.action),
      ["CREATED", "SUBMIT", "RETURN", "EDITED", "SUBMIT", "CONFIRM", "CLAIM"],
    );
    assert.deepEqual(
      events.map((e) => e.version),
      [1, 2, 3, 4, 5, 6, 7],
    );
    assert.deepEqual(errors, []);
    const out = resolve(run, "browser");
    await mkdir(out, { recursive: true });
    for (const [name, page] of [
      ["teacher", teacher],
      ["admin", admin],
    ]) {
      await page.setViewportSize({ width: 390, height: 844 });
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if(name==="admin"){
        await page.waitForFunction(()=>getComputedStyle(document.querySelector(".admin-sidebar")).visibility==="hidden");
        await page.getByRole("button",{name:"打开菜单",exact:true}).click();
        assert.equal(await page.getByRole("button",{name:"关闭菜单",exact:true}).getAttribute("aria-expanded"),"true");
        await page.keyboard.press("Escape");
        await page.waitForFunction(()=>getComputedStyle(document.querySelector(".admin-sidebar")).visibility==="hidden");
        assert(await page.getByRole("button",{name:"打开菜单",exact:true}).evaluate(el=>el===document.activeElement));
      }
      await page.screenshot({ path: resolve(out, name + "-390.png"), fullPage: true });
    }
    await admin.setViewportSize({ width: 1366, height: 900 });
    await admin.goto(origin + "/admin/audit-logs");
    await campus.waitFor();
    if ((await campus.inputValue()) !== campusId) await campus.selectOption(campusId);
    const supplyActions = admin.locator("[data-audit-record] strong").filter({ hasText: "物资申请" });
    await supplyActions.filter({ hasText: "领取" }).first().waitFor();
    const labels = await supplyActions.allTextContents();
    assert.equal(labels.filter((label) => label === "物资申请 · 审核未通过").length, 1);
    assert.doesNotMatch(labels.join("\n"), /缺货/);
    assert.deepEqual(errors, []);
    await writeFile(
      resolve(out, "result.json"),
      JSON.stringify(
        {
          status: "PASS_REAL_PRISMA_THREE_ROLE_SUPPLY_FLOW",
          recordId,
          campusIsolation: true,
          parentDenied: true,
          terminalReplay: 409,
          auditEvents: 7,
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
