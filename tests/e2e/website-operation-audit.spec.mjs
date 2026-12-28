/* global document, window, innerWidth, getComputedStyle, fetch */
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import process from "node:process";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { URL, fileURLToPath } from "node:url";
import { browserApiModuleUrl, resolveReleaseBrowserPaths } from "./helpers/release-browser-paths.mjs";
import test from "node:test";
import { startRoleSites } from "./helpers/website-role-fixture.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const dirs = resolveReleaseBrowserPaths(root);
const run = dirs.artifactRoot;
const load = (name) => import(browserApiModuleUrl(root, name + ".js"));
const requireApi = createRequire(resolve(root, "apps/api/package.json"));
const { PrismaPg } = requireApi("@prisma/adapter-pg"),
  { chromium } = createRequire(resolve(root, "apps/admin-web/package.json"))("playwright");
const { PrismaClient } = await load("generated/prisma/client"),
  { createApiApp } = await load("nest/api-app"),
  { createProductionApiOptions } = await load("nest/production-api-options");
const { createInvitePasswordHash } = await load("nest/invite-auth.service"),
  { managedAccountCapabilities } = await load("nest/invite-account.store");

test(
  "audit browser paginates real events and completes inactive/public credential isolation",
  { timeout: 240000 },
  async (t) => {
    const url = new URL(process.env.DATABASE_URL);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.port, "56530");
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
      resolve(run, "supplies-private"),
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
    await db.organizationLicense.create({
      data: {
        tenantId,
        features: ["core", "fees", "attendance"],
        startsAt: new Date(Date.now() - 60_000),
        endsAt: new Date(Date.now() + 3_600_000),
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

    const date = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10),
      filter = { from: date, to: date },
      context = {
        tenantId,
        campusId,
        actorId: roleData.admin.actor,
        capabilities: ["memberships:manage"],
      };
    const { PrismaOperationAuditService } = await load(
        "modules/audit/prisma-operation-audit.service",
      ),
      service = new PrismaOperationAuditService(db);
    const { PrismaStaffCredentialsService } = await load(
        "modules/staff-credentials/prisma-staff-credentials.service",
      ),
      credentialService = new PrismaStaffCredentialsService(db);
    const input = {
      staffId: roleData.teacher.member,
      category: "TEACHING_QUALIFICATION",
      issueDate: "2026-01-01",
      expiryDate: "2027-12-31",
      responsibleRole: "CAMPUS_OWNER",
    };
    const mainCredential = (await credentialService.create(context, input)).records[0];
    const inactiveActor = randomUUID(),
      inactiveMember = randomUUID();
    await db.user.create({ data: { id: inactiveActor, status: "ACTIVE" } });
    await db.membership.create({
      data: {
        id: inactiveMember,
        tenantId,
        userId: inactiveActor,
        role: "STAFF",
        status: "ACTIVE",
      },
    });
    await db.membershipCampus.create({
      data: { tenantId, campusId, membershipId: inactiveMember },
    });
    await db.inviteAuthAccount.create({
      data: {
        userId: inactiveActor,
        username: "inactive.audit.teacher",
        normalizedUsername: "inactive.audit.teacher",
        passwordHash: "synthetic-unused",
        displayName: "虚构停用历史老师",
      },
    });
    const inactiveCredential = (
      await credentialService.create(context, { ...input, staffId: inactiveMember })
    ).records.find((r) => r.staffId === inactiveMember);
    await db.membership.update({
      where: { tenantId_id: { tenantId, id: inactiveMember } },
      data: { status: "SUSPENDED" },
    });
    const publicRef = "a1652-audit-public-" + randomUUID(),
      publicTeacherId = randomUUID();
    await db.campus.update({
      where: { tenantId_id: { tenantId, id: campusId } },
      data: { publicProfileRef: publicRef },
    });
    const { PrismaWebsiteCommunityOperations } = await load("nest/website-community.module"),
      community = new PrismaWebsiteCommunityOperations(db);
    await community.teacher(
      { actorId: roleData.admin.actor, role: "admin", scopes: [{ tenantId, campusId }] },
      publicTeacherId,
      campusId,
      {
        name: "虚构teacher",
        education: "虚构本科学历",
        position: "虚构老师",
        specialties: "虚构数学教学",
        status: "PUBLISHED",
        version: 0,
      },
    );
    for (let n = 0; n < 70; n++)
      await db.$executeRaw`INSERT INTO campus_directory_events(tenant_id,campus_id,id,actor_id,subject_id,action,record_version,occurred_at,details) VALUES(${tenantId}::uuid,${campusId}::uuid,${randomUUID()}::uuid,${roleData.admin.actor}::uuid,${"synthetic-audit-" + n},'CLASS_CREATED',1,${date + "T08:00:00.123456+08:00"}::timestamptz,'{"phone":"private-not-for-display"}'::jsonb)`;
    await db.$executeRaw`INSERT INTO campus_directory_events(tenant_id,campus_id,id,actor_id,subject_id,action,record_version) VALUES(${tenantId}::uuid,${west}::uuid,${randomUUID()}::uuid,${roleData.admin.actor}::uuid,'synthetic-west','CLASS_CREATED',1)`;
    const baseline = await db.$queryRaw`SELECT count(*)::int AS n FROM campus_directory_events`;
    const options = createProductionApiOptions(db, accounts, {
        tenant_id: tenantId,
        actor_id: roleData.admin.actor,
      }),
      api = await createApiApp({
      ...options,
      licensingEntries: { ...options.licensingEntries, legacyPublicRef: publicRef },
    });
    await api.listen(0, "127.0.0.1");
    owner.after(() => api.close());
    const origin = await startRoleSites(
      owner,
      "http://127.0.0.1:" + api.getHttpServer().address().port,
      {
        root,
        run,
        publicRef,
        adminTsconfig: "next.tsconfig.json",
        distDirs: { user: dirs.userDistDirectory, admin: dirs.adminDistDirectory },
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
      [1, 2, 3, 4].map(() => browser.newContext({ viewport: { width: 1366, height: 900 } })),
    );
    owner.after(() => Promise.all(contexts.map((c) => c.close())));
    const [admin, teacher, parent, publicPage] = await Promise.all(
        contexts.map((c) => c.newPage()),
      ),
      errors = [];
    for (const page of [admin, teacher, parent, publicPage]) {
      page.setDefaultTimeout(15000);
      page.on("pageerror", (e) => errors.push(e.message));
    }
    async function login(page, key) {
      await page.goto(origin + "/web/login");
      await page.getByLabel("账号", { exact: true }).fill("credentials." + key);
      await page.getByLabel("密码", { exact: true }).fill(password);
      await page.locator("[data-invite-submit]").click();
      await page.locator("[data-invite-state=READY]").waitFor();
    }
    const query = "?from=" + date + "&to=" + date;
    await login(admin, "admin");
    await admin.goto(origin + "/admin/audit-logs");
    const campus = admin.getByLabel("当前校区", { exact: true });
    await campus.waitFor();
    if ((await campus.inputValue()) !== campusId) await campus.selectOption(campusId);
    await admin.locator("[data-audit-record]").nth(49).waitFor();
    await admin.route(url=>url.pathname==="/api/admin/operation-audit",route=>route.abort("failed"),{times:1});
    await admin.getByRole("button",{name:"应用筛选",exact:true}).click();
    await writeFile(resolve(run, "audit-network-state.json"),
      JSON.stringify({ messages: await admin.getByRole("status").allTextContents() }, null, 2) + "\n");
    await admin.getByText("审计记录暂时无法读取，请检查网络后重试。",{exact:true}).waitFor();
    assert.equal(await admin.locator("[data-audit-record]").count(),0);
    await admin.getByRole("button",{name:"刷新记录",exact:true}).click();
    await admin.locator("[data-audit-record]").nth(49).waitFor();
    for(const [status,body,message] of [
      [400,'{}',"查询条件无效，请核对校区和日期后重试。"],
      [403,'{}',"当前账号无权查看所选校区的审计记录。"],
      [401,'{}',"登录已过期，请重新登录。"],
      [503,'{}',"审计记录暂时无法读取，请稍后重试。"],
      [200,'{bad',"审计响应未能读取，请刷新后重试。"],
      [200,'{"data":{}}',"查询响应不正确，请刷新核对。"]
    ]){
      await admin.route(url=>url.pathname==="/api/admin/operation-audit",route=>route.fulfill({status,body,contentType:"application/json"}),{times:1});
      await admin.getByRole("button",{name:"刷新记录",exact:true}).click();
      await admin.getByText(message,{exact:true}).waitFor();assert.equal(await admin.locator("[data-audit-record]").count(),0);
    }
    await admin.getByRole("button",{name:"刷新记录",exact:true}).click();await admin.locator("[data-audit-record]").nth(49).waitFor();
    const first = await service.list(context, filter);
    assert.deepEqual(
      await admin
        .locator("[data-audit-record]")
        .evaluateAll((els) => els.map((e) => e.getAttribute("data-audit-record"))),
      first.records.map((r) => r.id),
    );
    assert(first.nextCursor);
    await admin.getByRole("button", { name: "下一页", exact: true }).click();
    const next = await service.list(context, { ...filter, cursor: first.nextCursor });
    await admin.waitForFunction(
      (n) => document.querySelectorAll("[data-audit-record]").length === n,
      next.records.length,
    );
    assert.deepEqual(
      await admin
        .locator("[data-audit-record]")
        .evaluateAll((els) => els.map((e) => e.getAttribute("data-audit-record"))),
      next.records.map((r) => r.id),
    );
    await admin.getByRole("button", { name: "刷新记录", exact: true }).click();
    await admin.locator("[data-audit-record]").nth(49).waitFor();
    await admin.getByRole("combobox", { name:"业务", exact: true }).selectOption("CREDENTIAL");
    await admin.getByRole("button", { name: "应用筛选", exact: true }).click();
    await admin.waitForFunction(
      () => document.querySelectorAll("[data-audit-record]").length === 2,
    );
    assert(!(await admin.locator("body").innerText()).includes("private-not-for-display"));
    await campus.selectOption(west);
    const westRecords = (await service.list({ ...context, campusId: west }, filter)).records;
    const events = westRecords.map(row => row.source + "/" + row.action);
    assert.equal(events.filter(name => name === "DIRECTORY/CLASS_CREATED").length, 1);
    assert.ok(events.includes("ACCOUNT/SESSION_STARTED"));
    assert.ok(events.every(name => name === "DIRECTORY/CLASS_CREATED" || name === "ACCOUNT/SESSION_STARTED"));
    await admin.waitForFunction(ids => {
      const visible = Array.from(document.querySelectorAll("[data-audit-record]"),
        row => row.getAttribute("data-audit-record"));
      return visible.length === ids.length && ids.every((id, i) => visible[i] === id);
    }, westRecords.map(row => row.id));
    assert.equal(await campus.inputValue(), west);
    assert.equal(await admin.getByRole("combobox", { name: "业务", exact: true }).inputValue(), "");
    await campus.selectOption(campusId);
    await admin.locator("[data-audit-record]").nth(49).waitFor();
    await admin.reload();
    await admin.locator("[data-audit-record]").nth(49).waitFor();
    await admin.getByLabel("开始日期", { exact: true }).fill("2026-12-02");
    await admin.getByLabel("结束日期", { exact: true }).fill("2026-12-01");
    await admin.getByRole("button", { name: "应用筛选", exact: true }).click();
    await admin.getByText("请选择有效日期，含首尾最多31天。", { exact: true }).waitFor();
    assert.equal(await admin.locator("[data-audit-record]").count(), 0);
    await admin.reload();
    await admin.locator("[data-audit-record]").nth(49).waitFor();
    for (const [page, key] of [
      [teacher, "teacher"],
      [parent, "parent"],
    ]) {
      await login(page, key);
      assert.equal(
        (await page.request.get(origin + "/api/admin/operation-audit" + query)).status(),
        403,
      );
      await page.goto(origin + "/admin/audit-logs");
      assert(!new URL(page.url()).pathname.startsWith("/admin/"));
    }
    assert.equal(
      (await publicPage.request.get(origin + "/api/admin/operation-audit" + query)).status(),
      401,
    );
    assert.equal((await teacher.request.get(origin + "/api-local/staff/tasks")).status(), 200);
    await admin.goto(origin + "/admin/staff-credentials");
    const inactiveRow = admin.locator('[data-credential-id="' + inactiveCredential.id + '"]');
    const record = inactiveRow.locator("details.workspace-disclosure");
  await record.locator(":scope > summary").click();
  assert.equal(await record.evaluate((node) => node.open), true);
  await inactiveRow.getByText("所属人员当前未启用，保留历史供核对。", { exact: true }).waitFor();
    assert.equal(
      await inactiveRow.getByRole("button", { name: "保存修改", exact: true }).count(),
      0,
    );
    await inactiveRow.getByText("修改历史（1）", { exact: true }).click();
    const history = inactiveRow.getByRole("listitem");
  await history.filter({ hasText: "登记 · " + input.issueDate + " 至 " + input.expiryDate }).waitFor();
  assert.equal(await history.count(), 1);
  assert.equal((await credentialService.list(context)).records.find((r) => r.id === inactiveCredential.id).history[0].version, 1);
    const denied = await admin.request.post(
      origin + "/api/admin/staff-credentials/" + inactiveCredential.id + "/edit",
      {
        headers: { origin },
        data: {
          version: 1,
          issueDate: input.issueDate,
          expiryDate: input.expiryDate,
          responsibleRole: input.responsibleRole,
        },
      },
    );
    assert.equal(denied.status(), 403);
    assert.equal(
      (await credentialService.list(context)).records.find((r) => r.id === inactiveCredential.id)
        .history.length,
      1,
    );
  const publishedRoster = await fetch(
    "http://127.0.0.1:" + api.getHttpServer().address().port + "/public/community?public_ref=" + publicRef,
  );
  assert.equal(publishedRoster.status, 200);
  const publicData = (await publishedRoster.json()).data;
  assert.equal(publicData.teachers.length, 1);
  assert.equal(publicData.teachers[0].id, publicTeacherId);
  assert.equal(publicData.teachers[0].name, "虚构teacher");
  const pageReply = await publicPage.goto(origin + "/web/visitor/institution/teachers");
  assert.equal(pageReply.status(), 200);
  assert.equal(new URL(publicPage.url()).pathname, "/web/visitor/institution/teachers");
  assert.equal(await publicPage.getByText("教师资料暂时无法读取，请稍后重试。").count(), 0);
  await publicPage.getByRole("heading", { name: "虚构teacher", exact: true }).waitFor();
    assert.equal(publicData.teachers.length, 1);
    assert.deepEqual(
      Object.keys(publicData.teachers[0]).sort(),
      ["id", "name", "education", "position", "specialties", "has_photo"].sort(),
    );
    for (const privateId of [mainCredential.id, inactiveCredential.id, inactiveMember])
      assert(!JSON.stringify(publicData).includes(privateId));
    assert(!(await publicPage.locator("body").innerText()).includes("教学资格"));
    assert.deepEqual(
      await db.$queryRaw`SELECT count(*)::int AS n FROM campus_directory_events`,
      baseline,
    );
    await admin.goto(origin + "/admin/audit-logs");
    await admin.locator("[data-audit-record]").nth(49).waitFor();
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
          status: "PASS_REAL_DATABASE_AUDIT_BROWSER",
          pagination: { first: 50, second: next.records.length, unique: true },
          campusIsolation: true,
          rolesDenied: ["teacher", "parent"],
          anonymousDenied: true,
          inactiveCredentialHistoryReadOnly: true,
          publishedTeacherPrivateCredentialIsolation: true,
          mobileWidth: 390,
          errors,
          remoteWrites: false,
        },
        null,
        2,
      ) + "\n",
    );
  },
);
