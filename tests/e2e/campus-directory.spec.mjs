/* global document,innerWidth,performance */
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import process from "node:process";
import { fileURLToPath, URL } from "node:url";
import test from "node:test";
import { WEBSITE_CAMPUS_COOKIE } from "../../packages/contracts/src/website-campus.ts";
import {
  browserApiModuleUrl,
  resolveLocalTestDatabase,
  resolveReleaseBrowserPaths,
} from "./helpers/release-browser-paths.mjs";
import { startRoleSites } from "./helpers/website-role-fixture.mjs";
const root = fileURLToPath(new URL("../..", import.meta.url)),
  builds = process.env.TASK20_BROWSER_ARTIFACT_ROOT ? resolveReleaseBrowserPaths(root) : undefined,
  run = builds?.artifactRoot ?? resolve(root, "artifacts/rc-a1652/run"),
  config = resolveLocalTestDatabase();
assert.equal(config.port, "56452");
assert.equal(config.username, "a1652_web_e2e");
const { PrismaPg } = createRequire(resolve(root, "apps/api/package.json"))("@prisma/adapter-pg");
const { chromium } = createRequire(resolve(root, "apps/admin-web/package.json"))("playwright");
const { PrismaClient } = await import(browserApiModuleUrl(root, "generated/prisma/client.js"));
const { createApiApp } = await import(browserApiModuleUrl(root, "nest/api-app.js"));
const { createProductionApiOptions } = await import(
  browserApiModuleUrl(root, "nest/production-api-options.js")
);
const { createInvitePasswordHash } = await import(
  browserApiModuleUrl(root, "nest/invite-auth.service.js")
);
const { managedAccountCapabilities } = await import(
  browserApiModuleUrl(root, "nest/invite-account.store.js")
);
const { PrismaCampusDirectory } = await import(
  browserApiModuleUrl(root, "modules/directory/prisma-campus-directory.js")
);
const { PrivateDirectory } = await import(
  browserApiModuleUrl(root, "modules/directory/private-directory.js")
);
test(
  "three real browser roles create linked accounts, edit assigned rosters and switch isolated campuses",
  { timeout: 240000 },
  async (t) => {
    const out = resolve(run, "directory-browser");
    await mkdir(out, { recursive: true });
    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: config.href }) });
    t.after(() => db.$disconnect());
    const tenant = randomUUID(),
      campus = randomUUID(),
      west = randomUUID(),
      adminId = randomUUID(),
      teacherId = randomUUID(),
      adminMember = randomUUID(),
      teacherMember = randomUUID();
    await db.tenant.create({
      data: {
        id: tenant,
        slug: "directory-browser-" + tenant,
        name: "虚构浏览器名单机构",
        status: "ACTIVE",
      },
    });
    await db.campus.createMany({
      data: [
        { id: campus, tenantId: tenant, name: "四小校区", status: "ACTIVE" },
        { id: west, tenantId: tenant, name: "滨海校区", status: "ACTIVE" },
      ],
    });
    await db.user.createMany({
      data: [adminId, teacherId].map((id) => ({ id, status: "ACTIVE" })),
    });
    await db.membership.createMany({
      data: [
        {
          tenantId: tenant,
          id: adminMember,
          userId: adminId,
          status: "ACTIVE",
          role: "INSTITUTION_ADMIN",
        },
        { tenantId: tenant, id: teacherMember, userId: teacherId, status: "ACTIVE", role: "STAFF" },
      ],
    });
    await db.membershipCampus.createMany({
      data: [
        { tenantId: tenant, membershipId: adminMember, campusId: campus },
        { tenantId: tenant, membershipId: adminMember, campusId: west },
        { tenantId: tenant, membershipId: teacherMember, campusId: campus },
      ],
    });
    await db.membershipClass.create({
      data: {
        tenantId: tenant,
        membershipId: teacherMember,
        campusId: campus,
        classRef: "虚构一班",
      },
    });
    await db.organizationLicense.create({
      data: {
        tenantId: tenant,
        features: ["core", "fees", "attendance"],
        startsAt: new Date(Date.now() - 60_000),
        endsAt: new Date(Date.now() + 3_600_000),
      },
    });
    const directoryKey = randomBytes(32),
      ops = new PrismaCampusDirectory(db, new PrivateDirectory(directoryKey)),
      password = "Synthetic2026",
      hash = await createInvitePasswordHash(password);
    const accounts = [
      { key: "admin", id: adminId, role: "INSTITUTION_ADMIN", campuses: [campus, west] },
      { key: "teacher", id: teacherId, role: "STAFF", campuses: [campus] },
    ].map((a) => ({
      username: "directory." + a.key,
      password_hash: hash,
      identity: { actor_id: a.id, display_name: "虚构" + a.key },
      memberships: [
        {
          tenant_id: tenant,
          campus_ids: a.campuses,
          status: "ACTIVE",
          capabilities: a.role === "STAFF"
            ? [...managedAccountCapabilities(a.role), "notice:create", "notice:submit"]
            : managedAccountCapabilities(a.role),
        },
      ],
    }));
    const ctx = { tenantId: tenant, campusId: campus, actorId: adminId, role: "admin" };
    await ops.createClass(ctx, "虚构一班");
    await ops.createClass(ctx, "虚构二班");
    await ops.createClass({ ...ctx, campusId: west }, "虚构一班");
    const input = {
      name: "虚构同名学生",
      age: 9,
      gender: "UNDISCLOSED",
      school: "虚构学校",
      grade: "三年级",
      class_ref: "虚构一班",
      care_type: "LUNCH",
      contacts: [],
      emergency_contact: { name: "", phone: "" },
      record_status: "ACTIVE",
      version: 0,
    };
    const student = randomUUID();
    await ops.student(ctx, student, input);
    const otherAssigned = randomUUID(),
      removable = randomUUID();
    await ops.student(ctx, otherAssigned, { ...input, name: "虚构另一名学生" });
    const westStudent = randomUUID(), secondStudent = randomUUID();
    await ops.student({ ...ctx, campusId: west }, westStudent, { ...input, name: "虚构滨海学生" });
    await ops.student(ctx, secondStudent, { ...input, name: "虚构二班学生", class_ref: "虚构二班" });
    await ops.student(ctx, removable, { ...input, name: "虚构同名学生" });
    // Use the same encrypted directory for setup and for the authenticated application.
    const keyPath = resolve(run, "tls", "directory-" + randomUUID() + ".key");
    await writeFile(keyPath, directoryKey.toString("base64"), { flag: "wx", mode: 0o600 });
    let api;
    try {
      process.env.DIRECTORY_PRIVATE_KEY_FILE = keyPath;
      api = await createApiApp(createProductionApiOptions(db, accounts));
    } finally {
      delete process.env.DIRECTORY_PRIVATE_KEY_FILE;
      await unlink(keyPath);
    }
    await api.listen(0, "127.0.0.1");
    t.after(() => api.close());
    const origin = await startRoleSites(
      t,
      "http://127.0.0.1:" + api.getHttpServer().address().port,
      {
        root,
        run,
        ...(builds
          ? {
              distDirs: { user: builds.userDistDirectory, admin: builds.adminDistDirectory },
              adminTsconfig: "next.tsconfig.json",
            }
          : {}),
      },
    );
    const browser = await chromium.launch({
      headless: true,
      executablePath: process.env.USER_WEB_BROWSER,
    });
    t.after(() => browser.close());
    const contexts = await Promise.all([1, 2, 3].map(() => browser.newContext()));
    t.after(() => Promise.all(contexts.map((c) => c.close())));
    const [admin, teacher, parent] = await Promise.all(contexts.map((c) => c.newPage())),
      errors = [];
    for (const p of [admin, teacher, parent]) {
      p.setDefaultTimeout(12000);
      p.on("pageerror", (e) => errors.push(e.message));
    }
    assert.equal((await parent.request.get(origin + "/api/admin/me")).status(), 401);
    const login = async (p, username) => {
      await p.goto(origin + "/web/login");
      await p.getByLabel("账号", { exact: true }).fill(username);
      await p.getByLabel("密码", { exact: true }).fill(password);
      await p.locator("[data-invite-submit]").click();
      await p.locator("[data-invite-state=READY]").waitFor();
    };
    await login(admin, "directory.admin");
    await admin.goto(origin + "/admin/campus-people");
    await admin.locator("[data-directory-state=READY]").waitFor();
    const current = admin.getByLabel("当前校区", { exact: true });
    const studentHeading = (page, name, id) =>
      page.getByRole("heading", { name: name + " · " + id.slice(-6), exact: true });
    async function checkCampus(id, label, studentLabel) {
      await studentHeading(admin, studentLabel, id === west ? westStudent : secondStudent).waitFor();
      await current.waitFor();
      assert.equal(await current.inputValue(), id);
      assert.equal(await current.locator("option:checked").innerText(), label);
    }
    if ((await current.inputValue()) !== campus) {
      await current.selectOption(campus);
      await admin.waitForLoadState("domcontentloaded");
      await admin.locator("[data-directory-state=READY]").waitFor();
    }
    await checkCampus(campus, "四小校区", "虚构二班学生");
    assert.equal(await studentHeading(admin, "虚构滨海学生", westStudent).count(), 0);
    await current.selectOption(west);
    await admin.waitForLoadState("domcontentloaded");
    await checkCampus(west, "滨海校区", "虚构滨海学生");
    assert.equal(
      await studentHeading(admin, "虚构二班学生", secondStudent).count(),
      0,
    );
    await admin.getByLabel("当前校区", { exact: true }).selectOption(campus);
    await admin.waitForLoadState("domcontentloaded");
    await checkCampus(campus, "四小校区", "虚构二班学生");
    await admin.goto(origin + "/admin/accounts");
    await admin.getByRole("heading", { name: "创建账号", exact: true }).waitFor();
    await admin.getByLabel("所属校区", { exact: true }).selectOption(campus);
    await admin.getByLabel("登录用户名", { exact: true }).fill("directory.parent");
    await admin.getByLabel("显示姓名", { exact: true }).fill("虚构测试家长");
    await admin.getByLabel("初始密码", { exact: true }).fill(password);
    await admin.getByLabel("绑定学生", { exact: true }).selectOption(student);
    await admin.getByLabel("与学生的关系（可自定义）", { exact: true }).fill("母亲");
    await admin.getByLabel("家长联系电话", { exact: true }).fill("00000000000");
    const approved = admin.getByLabel("我已核对学生与监护人关系，并已取得所需授权。", { exact: true });
    await approved.check();
    const choose = admin.getByLabel("绑定学生", { exact: true });
    await choose.selectOption(otherAssigned);
    assert.equal(await approved.isChecked(), false);
    assert.equal(await admin.getByRole("button", { name: "创建账号", exact: true }).isEnabled(), false);
    await choose.selectOption(student);
    assert.equal(await approved.isChecked(), false);
    await approved.check();
    const created = admin.waitForResponse(
      (r) => r.url().includes("/identity/managed-accounts?") && r.request().method() === "POST",
    );
    await admin.getByRole("button", { name: "创建账号", exact: true }).click();
    const result = await created;
    assert.equal(result.status(), 201, JSON.stringify(await result.json()));
    const guardianRow = admin.locator("[data-managed-account]").filter({hasText:"directory.parent"});
    await guardianRow.getByText("虚构同名学生（虚构一班）", {exact:true}).waitFor({timeout:5000});
    await login(parent, "directory.parent");
    await parent.goto(origin + "/web/parent/home");
    await parent.getByRole("heading", {name:"学园消息", exact:true}).waitFor();
    assert.equal(await parent.getByRole("heading",{name:/^(我的)?联系电话$/}).count(), 0);
    assert.equal(await parent.locator("[data-directory-state]").count(), 0);
    await parent.goto(origin + "/web/account");
    await parent.getByText(/虚构同名学生/).first().waitFor();
    assert.equal(
      await parent.getByRole("heading", { name: "虚构二班学生", exact: true }).count(),
      0,
    );
    const contact = parent.getByRole("region", { name: "联系电话", exact: true });
    await contact.getByRole("heading", { name: "联系电话", exact: true }).waitFor();
    assert.equal(await parent.getByRole("heading", { name: "我的联系电话" }).count(), 0);
    const cardStyle = (el) => {
      const s = el.ownerDocument.defaultView.getComputedStyle(el);
      return [s.backgroundColor, s.borderRadius, s.borderTopWidth, s.paddingLeft];
    };
    const profileCard = parent.getByRole("region", { name: "账号资料", exact: true });
    const style = await contact.evaluate(cardStyle);
    assert.deepEqual(style, await profileCard.evaluate(cardStyle));
    assert.ok(parseFloat(style[2]) > 0 && parseFloat(style[3]) >= 12);
    const phoneInput = contact.getByLabel("联系电话", { exact: true });
    const savePhone = contact.getByRole("button", { name: "保存联系方式", exact: true });
    async function checkStackedControls(page, input) {
      const viewport = page.viewportSize();
      for (const width of [320, 390, 768, 1365]) {
        await page.setViewportSize({ width, height: 900 });
        await input.focus();
        // Measure in one frame so scrolling cannot shift one rectangle between reads.
        const { gap, inside } = await input.evaluate((field) => {
          const bounds = field.form.getBoundingClientRect();
          const box = field.getBoundingClientRect();
          const button = field.form.querySelector("button").getBoundingClientRect();
          return {
            gap: button.top - box.bottom,
            inside: [box, button].every(
              (r) => r.width > 0 && r.height > 0 && r.left >= bounds.left && r.right <= bounds.right + 1,
            ),
          };
        });
        assert.ok(gap >= 12, "输入框与按钮间距不足 " + width + "px，实测 " + gap + "px");
        assert.ok(inside);
      }
      await page.setViewportSize(viewport);
    }
    await checkStackedControls(parent, phoneInput);
    await checkStackedControls(parent, contact.getByLabel("紧急联系电话", {exact:true}));
    const originalSize = parent.viewportSize();
    await parent.setViewportSize({ width: 390, height: 660 });
    await parent.locator("[data-member-inbox] .website-inbox-trigger").waitFor();
    assert.equal(await parent.locator(".website-inbox-trigger").count(), 1);
    assert.equal(await parent.locator(".website-inbox-trigger").evaluate(el => getComputedStyle(el).position), "static");
    const clearance = await phoneInput.evaluate((input) => {
      const inbox = document.querySelector(".website-inbox-trigger");
      const initialTop = inbox.getBoundingClientRect().top;
      input.scrollIntoView({ block: "center", behavior: "instant" });
      input.focus();
      const box = input.getBoundingClientRect();
      const message = inbox.getBoundingClientRect();
      return {
        inHeader: !!inbox.closest(".site-header"),
        startedAbove: initialTop < innerHeight,
        focused: document.activeElement === input,
        safe: message.bottom + 8 <= box.top || message.top >= box.bottom + 8,
        clickable: document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2) === input,
      };
    });
    assert.deepEqual(clearance, { inHeader: true, startedAbove: true, focused: true, safe: true, clickable: true });
    await parent.setViewportSize(originalSize);
    await phoneInput.fill("00000000001");
    await contact.getByLabel("紧急联系人", {exact:true}).fill("虚构应急联系人");
    await savePhone.click();
    await contact.getByText("请同时填写紧急联系人和电话，或同时留空。").waitFor();
    await contact.getByLabel("紧急联系电话", {exact:true}).fill("00000000002");
    await savePhone.click();
    await contact.getByText("联系方式已保存。", {exact:true}).waitFor();
    await parent.reload();
    await contact.getByLabel("紧急联系电话", {exact:true}).waitFor();
    assert.equal(await contact.getByLabel("紧急联系人", {exact:true}).inputValue(), "虚构应急联系人");
    assert.equal(await contact.getByLabel("紧急联系电话", {exact:true}).inputValue(), "00000000002");
    // Exercise the real invite, session proxy and approved directory binding with the isolated API.
    await parent.goto(origin + "/web/parent/pickup");
    const direct = parent.locator("[data-parent-pickup-self]");
    await direct.waitFor();
    const displayed = parent.locator("[data-parent-pickup-credential]");
    for (const count of [1, 2]) {
      const issuance = parent.waitForResponse(r =>
        r.request().method() === "POST" && r.url() === origin + "/api-local/parent/pickup/self-credential");
      await direct.click();
      assert.equal((await issuance).status(), 200);
      await displayed.locator("svg path").waitFor();
      const seconds = Number((await displayed.getByRole("timer").innerText()).match(/[0-9]+/)[0]);
      assert.ok(seconds > 0 && seconds <= 300);
      assert.equal(await db.pickupCredential.count({ where: {tenantId: tenant, campusId: campus} }), count);
      assert.equal(await db.pickupCredential.count({ where: {
        tenantId: tenant, campusId: campus, consumedAt: null, invalidatedAt: null,
      }}), 1);
      await displayed.locator("[data-parent-pickup-hide-credential]").click();
      await displayed.waitFor({state: "detached"});
    }
    await parent.goto(origin + "/web/account");
    await login(teacher, "directory.teacher");
    await teacher.setViewportSize({ width: 1365, height: 850 });
    await teacher.goto(origin + "/web/staff/workbench");
    const menu = teacher.locator("#staff-task-links");
    await menu.getByRole("link", { name: "班级名单", exact: true }).waitFor();
    const documentStart = await teacher.evaluate(() => performance.timeOrigin);
    await teacher.evaluate(() => document.fonts.ready.then(() => true));
    const rows = await menu.locator("a").evaluateAll(links => new Set(links.map(link => link.offsetTop)).size);
    assert.ok(rows >= 1 && rows <= 2, "Desktop staff menu should fit within two rows");
    await teacher.screenshot({path:resolve(out, "workbench.png")});
    {
      const author = teacher.locator("[data-notice-author]");
      const save = author.getByRole("button", { name: "保存草稿", exact: true });
      const requests = [];
      function recordDraft(request) {
        if (request.method() === "POST" && request.url().endsWith("/staff/notices")) {
          requests.push(request.postDataJSON().draftId);
        }
      }
      teacher.on("request", recordDraft);
      await author.locator("select").selectOption({ index: 1 });
      await save.evaluate(button => { button.click(); button.click(); });
      const another = author.getByRole("button", { name: "另建一份", exact: true });
      await another.waitFor();
      assert.equal(requests.length, 1);
      assert.equal(await save.count(), 0);
      await author.locator('[data-notice-id="' + requests[0] + '"]').getByText("本次保存的草稿").waitFor();
      await author.evaluate(panel => panel.addEventListener("submit", () => {
        panel.dataset.autoSubmitted = "yes";
      }, { capture: true, once: true }));
      await another.click();
      await save.waitFor();
      assert.equal(await author.getAttribute("data-auto-submitted"), null);
      assert.equal(requests.length, 1);
      await save.click();
      await another.waitFor();
      assert.equal(requests.length, 2);
      assert.notEqual(requests[1], requests[0]);
      await author.locator('[data-notice-id="' + requests[1] + '"]').getByText("本次保存的草稿").waitFor();
      teacher.off("request", recordDraft);
    }
    assert.equal(await teacher.locator(".site-header nav, .site-header button:not(.website-inbox-trigger, [aria-label='关闭站内消息']), .site-header a:not(.brand)").count(), 0);
    await menu.getByRole("link", {name:"我的账号", exact:true}).click();
    await teacher.locator("#account-title").waitFor();
    assert.equal(await teacher.locator(".site-header nav, .site-header button:not(.website-inbox-trigger, [aria-label='关闭站内消息']), .site-header a:not(.brand)").count(), 0);
    assert.deepEqual(await menu.locator('a[aria-current="page"]').allTextContents(), ["我的账号"]);
    await menu.getByRole("link", {name:"老师工作台", exact:true}).click();
    await menu.getByRole("link", {name:"班级名单", exact:true}).click();
    await teacher.waitForURL(origin + "/web/staff/students");
    assert.equal(await teacher.evaluate(() => performance.timeOrigin), documentStart);
    await teacher.locator("[data-directory-state=READY]").waitFor();
    assert.equal(
      await studentHeading(teacher, "虚构二班学生", secondStudent).count(),
      0,
    );
    const card = teacher.locator("[data-student-id='" + student + "']");
    await card.getByText(/00000000001/u).waitFor();
    assert.equal(await card.getByRole("button", { name: "登记到校", exact: true }).count(), 0);
    assert.equal(await teacher.getByRole("button", {name:"刷新名单"}).count(), 0);
    assert.equal(await teacher.getByText("名单已更新。", {exact:true}).count(), 0);
    await teacher.getByRole("heading", {name:"班级名单", exact:true}).waitFor();
    await teacher.getByRole("button", {name:"新增学生", exact:true}).waitFor();
    const previousSize = teacher.viewportSize();
    await teacher.evaluate(() => document.fonts.ready.then(() => true));
    for (const width of [320, 390, 1365]) {
      await teacher.setViewportSize({width, height: 850});
      await card.screenshot({path:resolve(out, "student-card-" + width + ".png")});
      const taskToggle = teacher.locator('button[aria-controls="staff-task-links"]');
      if (width < 860) {
        assert.equal(await menu.isVisible(), false);
        await taskToggle.click();
        await menu.waitFor();
      }
      await menu.screenshot({path:resolve(out, "staff-menu-" + width + ".png")});
      if (width < 860) await taskToggle.click();
      const searchRect = await teacher.getByRole("searchbox", {name:"查找学生"}).boundingBox();
      const filterRect = await teacher.getByRole("combobox", {name:"按班级筛选"}).boundingBox();
      assert.ok(searchRect && filterRect && Math.abs(searchRect.width - filterRect.width) <= 1);
      assert.ok(Math.abs(searchRect.x - filterRect.x) <= 1);
      const rect = await card.boundingBox();
      const leave = await card.getByRole("button", {name:"办理退园"}).boundingBox();
      const remove = await card.getByRole("button", {name:"删除资料"}).boundingBox();
      assert.ok(leave && remove && rect);
      assert.ok(remove.x >= leave.x + leave.width + 10 || remove.y >= leave.y + leave.height + 10);
      assert.ok([leave, remove].every(b => b.x >= rect.x - 1 && b.x + b.width <= rect.x + rect.width + 1));
    }
    await teacher.setViewportSize(previousSize);
    const duplicate = teacher.locator("[data-student-id='" + removable + "']");
    await card.locator("summary").click();
    await card.getByText("虚构一班 · 虚构同名学生 · " + student.slice(-6), { exact: true }).waitFor();
    const changeStudent = card.getByLabel("姓名", { exact: true });
    await changeStudent.fill("虚构编辑中");
    const searchList = teacher.getByRole("searchbox", {name:"查找学生"});
    for (const attempt of [
      () => duplicate.locator("summary").click(),
      () => card.getByRole("button", { name:"返回名单" }).click(),
      () => searchList.fill("虚构二班"),
      () => card.locator("summary").click(),
    ]) {
      let question;
      teacher.once("dialog", async dialog => { question = dialog.message(); await dialog.dismiss(); });
      await attempt();
      assert.match(question ?? "", /放弃.*未保存/);
      assert.equal(await changeStudent.inputValue(), "虚构编辑中");
      assert.equal(await searchList.inputValue(), "");
    }
    teacher.once("dialog", async dialog => { await dialog.accept(); });
    await duplicate.locator("summary").click();
    await duplicate.getByText("虚构一班 · 虚构同名学生 · " + removable.slice(-6), { exact: true }).waitFor();
    assert.equal(await card.locator("details[open]").count(), 0);
    assert.equal(await teacher.locator("[data-student-id][data-editing]").count(), 1);
    await duplicate.getByRole("button", { name: "返回名单" }).click();
    assert.equal(await teacher.locator("[data-student-id][data-editing]").count(), 0);
    let removalPrompt;
    teacher.once("dialog", async (dialog) => { removalPrompt = dialog.message(); await dialog.accept(); });
    await duplicate.getByRole("button", { name: "删除资料" }).click();
    assert.ok(removalPrompt.includes("虚构一班 · 虚构同名学生 · " + removable.slice(-6)));
    await teacher.getByText("学生资料已从名单删除，历史记录已保留。", { exact: true }).waitFor();
    assert.equal(await duplicate.count(), 0);
    assert.equal(
      (
        await db.student.findFirstOrThrow({
          where: { tenantId: tenant, campusId: campus, id: removable },
        })
      ).status,
      "REMOVED",
    );
    await menu.getByRole("link", {name:"登记到校", exact:true}).click();
    await teacher.waitForURL(origin + "/web/staff/arrivals");
    assert.equal(await teacher.evaluate(() => performance.timeOrigin), documentStart);
    const arrivals = teacher.getByRole("region", { name: "今日到校名单" });
    await arrivals.locator("[data-student-id='" + student + "']").waitFor();
    assert.equal(await arrivals.locator("[data-student-id]").count(), 2);
    assert.equal(await arrivals.getByText(/虚构二班学生/u).count(), 0);
    for (const width of [390, 1280]) {
      await teacher.setViewportSize({ width, height: 900 });
      await teacher.screenshot({
        path: resolve(out, "arrivals-" + width + ".png"),
        fullPage: true,
      });
      assert.equal(
        await teacher.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
        false,
      );
    }
    const all = arrivals.getByRole("checkbox", { name: /全选可登记学生/u });
    await all.check();
    const register = arrivals.getByRole("button", { name: /一键登记到校/u });
    await register.click();
    assert.equal(
      await db.attendanceRecord.count({ where: { tenantId: tenant } }),
      0,
      "opening confirmation does not write",
    );
    const confirm = arrivals.getByRole("button", { name: "确认到校", exact: true });
    await confirm.click();
    await arrivals.getByText("登记成功 2 人。", { exact: true }).waitFor();
    const arrived = arrivals.locator("[data-arrival-state=ARRIVED]");
    assert.equal(await arrived.count(), 2);
    assert.equal(await register.isDisabled(), true);
    await teacher.reload();
    await arrived.first().waitFor();
    const attendance = await db.attendanceRecord.findMany({ where: { tenantId: tenant } });
    assert.equal(attendance.length, 2);
    assert.deepEqual(
      attendance.map((row) => row.studentId).sort(),
      [student, otherAssigned].sort(),
    );
    assert.ok(attendance.every((row) => row.campusId === campus && row.status === "ARRIVED"));
    await card.getByRole("button", { name: "撤回到校", exact: true }).click();
    await arrivals.getByRole("button", { name: "确认撤回", exact: true }).click();
    await arrivals.getByText("撤回成功 1 人。", { exact: true }).waitFor();
    assert.equal(await arrived.count(), 1);
    assert.equal(await card.getAttribute("data-arrival-state"), "NOT_ARRIVED");
    await card.getByRole("checkbox").check();
    await register.click();
    await confirm.click();
    await arrivals.getByText("登记成功 1 人。", { exact: true }).waitFor();
    assert.equal(await arrived.count(), 2);
    assert.equal(await db.attendanceRecord.count({ where: { tenantId: tenant } }), 2);
    await teacher.goto(origin + "/web/staff/students");
    await teacher.locator("[data-directory-state=READY]").waitFor();
    assert.equal(
      (
        await parent.request.get(
          origin + "/api-local/staff/attendance-records?service_date=2026-12-01",
        )
      ).status(),
      403,
    );
    await card.locator("summary").click();
    await card.getByLabel("学校", { exact: true }).fill("虚构更新学校");
    await card.getByRole("button", { name: "保存学生资料", exact: true }).click();
    await teacher.getByText("已保存，相关名单已同步。", { exact: true }).waitFor();
    await parent.reload();
    await parent.getByText(/虚构同名学生/).first().waitFor();
    const familyDirectory = await parent.request.get(origin + "/api-local/parent/directory");
    assert.equal(familyDirectory.status(), 200);
    const authorizedStudents = (await familyDirectory.json()).data.students;
    assert.deepEqual(authorizedStudents.map(row => [row.id, row.school, row.grade]), [[student, "虚构更新学校", "三年级"]]);
    for (const [path, status] of [
      ["/api/admin/directory", 403],
      ["/api-local/parent/directory", 403],
    ])
      assert.equal((await teacher.request.get(origin + path)).status(), status);
    assert.equal((await parent.request.get(origin + "/api-local/staff/directory")).status(), 403);
    await admin.goto(origin + "/admin/campus-people");
    await admin.locator("[data-directory-state=READY]").waitFor();
    await admin.getByRole("button", { name: "老师名单", exact: true }).click();
    const staffSelector = "[data-directory-staff='" + teacherId + "']";
    const staffCard = admin.locator("[data-class-group='虚构一班'] " + staffSelector);
    const extra = admin.locator("[data-class-group='虚构二班'] " + staffSelector);
    await staffCard.getByLabel("虚构二班", { exact: true }).check();
    await staffCard.getByRole("button", { name: "保存老师资料", exact: true }).click();
    await admin.getByText("已保存，相关名单已同步。", { exact: true }).waitFor();
    await teacher.reload();
    await studentHeading(teacher, "虚构二班学生", secondStudent).waitFor();
    assert.equal(await extra.count(), 1);
    assert.equal(await extra.getByLabel("虚构二班", { exact: true }).isChecked(), true);
    await staffCard.getByLabel("虚构二班", { exact: true }).uncheck();
    await staffCard.getByRole("button", { name: "保存老师资料", exact: true }).click();
    await admin.getByText("已保存，相关名单已同步。", { exact: true }).waitFor();
    await teacher.reload();
    await teacher.locator("[data-directory-state=READY]").waitFor();
    assert.equal(
      await studentHeading(teacher, "虚构二班学生", secondStudent).count(),
      0,
    );
    assert.equal(await extra.count(), 0);
    const draft = teacher.locator("[data-student-create]").getByLabel("姓名", { exact: true });
    await draft.fill("虚构未提交草稿");
    const search = teacher.getByRole("searchbox", {name:"查找学生"});
    await search.fill("虚构新增");
    const addedId = randomUUID();
    await ops.student(ctx, addedId, { ...input, name: "虚构新增学生" });
    await studentHeading(teacher, "虚构新增学生", addedId).waitFor({timeout: 22000});
    assert.equal(await draft.inputValue(), "虚构未提交草稿");
    assert.equal(await search.inputValue(), "虚构新增");
    await search.fill("");
    assert.equal(await teacher.getByText("名单已更新。", {exact:true}).count(), 0);
    const expected = await menu.locator("a").evaluateAll(links => links.map(link => link.pathname));
    assert.ok(expected.includes("/web/staff/learning"));
    for (const href of expected.filter(url => url !== "/web/staff/workbench")) {
      await menu.locator('a[href="' + href + '"]').click();
      await teacher.waitForURL(origin + href);
      if (href === "/web/staff/learning") {
        const date = teacher.getByLabel("学习跟进日期", { exact: true });
        const refresh = teacher.getByRole("button", { name: "刷新学习跟进", exact: true });
        await refresh.waitFor();
        await checkStackedControls(teacher, date);
      }
      await menu.locator('a[aria-current="page"][href="' + href + '"]').waitFor();
      assert.deepEqual(await menu.locator("a").evaluateAll(links => links.map(link => link.pathname)), expected, href);
      assert.equal(await teacher.locator("main").evaluate(main => {
        const crumb = main.querySelector(".site-page-breadcrumb");
        const nav = main.querySelector("#staff-task-links");
        const heading = main.querySelector("h1");
        return !!(crumb && nav && heading && crumb.getBoundingClientRect().bottom <= nav.getBoundingClientRect().top &&
          nav.getBoundingClientRect().bottom <= heading.getBoundingClientRect().top);
      }), true, href);
    }
    const before = await contexts[0].cookies();
    const selectedCampus = before.find((c) => c.name === WEBSITE_CAMPUS_COOKIE);
    assert.ok(selectedCampus);
    assert.equal(selectedCampus.httpOnly, true);
    assert.equal(selectedCampus.sameSite, "Lax");
    assert.ok(selectedCampus.value === campus);
    for (const width of [390, 1280]) {
      await admin.setViewportSize({ width, height: 900 });
      await admin.goto(origin + "/admin/campus-people");
      await admin.locator("[data-directory-state=READY]").waitFor();
      assert.equal(
        await admin.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
        false,
      );
      const people = admin.getByRole("search", { name: "搜索校区人员" });
      const query = await people.getByRole("searchbox").boundingBox();
      const submit = await people.getByRole("button").boundingBox();
      assert.ok(query && submit && submit.x - (query.x + query.width) >= 10);
      await admin.screenshot({ path: resolve(out, "admin-" + width + ".png"), fullPage: true });
    }
    assert.deepEqual(errors, []);
    await writeFile(
      resolve(out, "result.json"),
      JSON.stringify(
        {
          status: "PASS",
          roles: 3,
          campuses: 2,
          linkedAccount: true,
          teacherAssignedClassOnly: true,
          parentOwnChildOnly: true,
          contactSynced: true,
          teacherArrivalConfirmedAndPersistent: true,
          removedStudentArchived: true,
          batchArrivalCount: 2,
          withdrawalAndReregistration: true,
          reassignmentCheckedInBothGroups: true,
          campusSwitchClearsPage: true,
          automaticRosterRefresh: true,
          staffMenuPaths: expected,
          mobileWidths: [390, 1280],
          runtimeErrors: errors,
        },
        null,
        2,
      ),
    );
  },
);
