/* global process, document, getComputedStyle, innerWidth, URL, fetch */
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { createRequire } from "node:module";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { browserApiModuleUrl, resolveLocalTestDatabase, resolveReleaseBrowserPaths } from "./helpers/release-browser-paths.mjs";
import { startOrganizationFixture } from "./helpers/user-web-organization-fixture.mjs";
import { startRoleSites } from "./helpers/website-role-fixture.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const dirs = resolveReleaseBrowserPaths(root);
const run = dirs.artifactRoot;
const config = resolveLocalTestDatabase();
assert.equal(config.port, "56452");
assert.equal(config.username, "a1652_web_e2e");
const apiRequire = createRequire(resolve(root, "apps/api/package.json"));
const { PrismaPg } = apiRequire("@prisma/adapter-pg");
const { chromium } = createRequire(resolve(root, "apps/admin-web/package.json"))("playwright");
const { PrismaClient } = await import(browserApiModuleUrl(root, "generated/prisma/client.js"));
const { createApiApp } = await import(browserApiModuleUrl(root, "nest/api-app.js"));
const { InviteAuthService, createInvitePasswordHash } = await import(
  browserApiModuleUrl(root, "nest/invite-auth.service.js")
);
const { managedAccountCapabilities } = await import(
  browserApiModuleUrl(root, "nest/invite-account.store.js")
);
const { PrismaLeaveService } = await import(
  browserApiModuleUrl(root, "modules/leave/prisma-leave.service.js")
);
const { PrismaGuardianBindingService } = await import(
  browserApiModuleUrl(root, "modules/guardian-bindings/prisma-guardian-binding.service.js")
);

test(
  "production websites keep roles, sessions, assigned-class leave and navigation consistent",
  { timeout: 240000 },
  async (t) => {
    await mkdir(resolve(run, "role-browser"), { recursive: true });
    const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: config.href }) });
    t.after(() => prisma.$disconnect());
    const tenant = randomUUID(),
      foreignTenant = randomUUID(),
      campus = randomUUID(),
      west = randomUUID(),
      foreignCampus = randomUUID();
    await prisma.tenant.createMany({
      data: [tenant, foreignTenant].map((id) => ({
        id,
        name: "合成验证机构",
        slug: "synthetic-" + id,
        status: "ACTIVE",
      })),
    });
    await prisma.campus.createMany({
      data: [
        { id: campus, tenantId: tenant, name: "合成一校区", status: "ACTIVE" },
        { id: west, tenantId: tenant, name: "合成二校区", status: "ACTIVE" },
        { id: foreignCampus, tenantId: foreignTenant, name: "合成隔离校区", status: "ACTIVE" },
      ],
    });
    const accounts = [
      {
        username: "role.parent",
        role: "GUARDIAN",
        name: "合成家长",
        home: "/web/parent/home",
        classRef: null,
      },
      {
        username: "role.teacher",
        role: "STAFF",
        name: "合成老师",
        home: "/web/staff/workbench",
        classRef: "合成一班",
      },
      {
        username: "role.admin",
        role: "INSTITUTION_ADMIN",
        name: "合成管理员",
        home: "/admin/institution",
        classRef: null,
      },
      {
        username: "role.otherclass",
        role: "STAFF",
        name: "合成隔离老师",
        home: "/web/staff/workbench",
        classRef: "合成二班",
      },
      {
        username: "role.west",
        role: "STAFF",
        name: "合成隔离老师",
        home: "/web/staff/workbench",
        classRef: "合成一班",
        campus: west,
      },
      {
        username: "role.foreign",
        role: "STAFF",
        name: "合成隔离老师",
        home: "/web/staff/workbench",
        classRef: "合成一班",
        tenant: foreignTenant,
        campus: foreignCampus,
      },
      {
        username: "role.no-review",
        role: "STAFF",
        name: "合成受限老师",
        home: "/web/staff/workbench",
        classRef: "合成一班",
        noReview: true,
      },
    ].map((row) => ({
      ...row,
      actor: randomUUID(),
      membership: randomUUID(),
      tenant: row.tenant ?? tenant,
      campus: row.campus ?? campus,
    }));
    for (const account of accounts) {
      await prisma.user.create({ data: { id: account.actor, status: "ACTIVE" } });
      await prisma.membership.create({
        data: {
          id: account.membership,
          tenantId: account.tenant,
          userId: account.actor,
          status: "ACTIVE",
          role: account.role,
        },
      });
      await prisma.membershipCampus.create({
        data: {
          tenantId: account.tenant,
          campusId: account.campus,
          membershipId: account.membership,
        },
      });
      if (account.classRef)
        await prisma.membershipClass.create({
          data: {
            tenantId: account.tenant,
            campusId: account.campus,
            membershipId: account.membership,
            classRef: account.classRef,
          },
        });
    }
    const [parent, teacher] = accounts;
    const student = randomUUID(),
      binding = randomUUID(),
      relationship = randomUUID();
    await prisma.student.create({
      data: {
        id: student,
        tenantId: tenant,
        campusId: campus,
        classRef: "合成一班",
        displayRef: "合成验收孩子",
        status: "ACTIVE",
      },
    });
    await prisma.bindingApplication.create({
      data: {
        id: binding,
        tenantId: tenant,
        campusId: campus,
        applicantUserId: parent.actor,
        onboardingScopeRef: randomUUID(),
        studentCandidateRef: student,
        status: "APPROVED",
        reviewedByMembershipId: teacher.membership,
        reviewedAt: new Date(),
      },
    });
    await prisma.guardianRelationship.create({
      data: {
        id: relationship,
        tenantId: tenant,
        campusId: campus,
        bindingApplicationId: binding,
        guardianUserId: parent.actor,
        studentId: student,
        status: "ACTIVE",
        approvedByMembershipId: teacher.membership,
        approvedAt: new Date(),
      },
    });
    const password = "Synthetic2026";
    const passwordHash = await createInvitePasswordHash(password);
    const inviteAuthService = new InviteAuthService(
      accounts.map((account) => ({
        username: account.username,
        password_hash: passwordHash,
        identity: { actor_id: account.actor, display_name: account.name },
        memberships: [
          {
            tenant_id: account.tenant,
            campus_ids: [account.campus],
            status: "ACTIVE",
            capabilities: managedAccountCapabilities(account.role).filter(
              (cap) => !account.noReview || cap !== "leave:review",
            ),
          },
        ],
      })),
    );
    const api = await createApiApp({
      inviteAuthService,
      leaveOperations: new PrismaLeaveService(prisma),
      guardianBindingOperations: new PrismaGuardianBindingService(prisma),
    });
    await api.listen(0, "127.0.0.1");
    t.after(() => api.close());
    const publicRef = "role-browser";
    const org = await startOrganizationFixture(t, {
      memberApi: "http://127.0.0.1:" + api.getHttpServer().address().port, publicRef,
    });
    const origin = await startRoleSites(t, org.origin, {
      root, run, publicRef, adminTsconfig: "next.tsconfig.json",
      distDirs: { user: dirs.userDistDirectory, admin: dirs.adminDistDirectory },
    });
    const browser = await chromium.launch({
      headless: true,
      executablePath: process.env.USER_WEB_BROWSER,
    });
    t.after(() => browser.close());
    const errors = [],
      records = [];
    const context = await browser.newContext();
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on("pageerror", (error) => errors.push(error.message.slice(0, 180)));
    const goto = (path) => page.goto(origin + path, { waitUntil: "domcontentloaded" });
    const login = async (account) => {
      await context.clearCookies();
      await goto("/web/login");
      await page.getByLabel("账号", { exact: true }).fill(account.username);
      await page.getByLabel("密码", { exact: true }).fill(password);
      await page.locator("[data-invite-submit]").click();
      await page.locator('[data-invite-state="READY"]').waitFor();
      const ready = page.locator("[data-invite-state]");
      assert.equal(await ready.locator("[data-invite-service]").count(), 1);
      assert.equal(await ready.getByRole("button").count(), 1);
      const entry = ready.getByRole("link", {
        name: account.role === "GUARDIAN" ? "进入同芯智慧陪伴学园" : "进入工作台",
        exact: true,
      });
      assert.equal(await entry.getAttribute("href"), "/web/workspace");
      assert.ok(await ready.getByRole("button", { name: "退出登录", exact: true }).isVisible());
      const suffix =
        account.role === "STAFF" ? "老师" : account.role === "GUARDIAN" ? "家长" : "管理员";
      const expectedTitle =
        (account.name.endsWith(suffix) ? account.name : account.name + suffix) + "，你好！";
      assert.equal(await ready.locator("h2").innerText(), expectedTitle);
      const cookies = await context.cookies();
      const current = cookies.find((cookie) => cookie.name === "student_care_session");
      assert.ok(current?.httpOnly);
      assert.equal(current.path, "/");
      assert.equal(current.sameSite, "Lax");
      assert.ok(
        !cookies.some((cookie) => /student_care_(?:local|admin)_session/u.test(cookie.name)),
      );
      assert.equal(await page.evaluate(() => document.cookie), "");
      await entry.click();
      await page.waitForURL(origin + account.home, { waitUntil: "domcontentloaded" });
      return current.value;
    };
    await t.test(
      "five-width public navigation, current badge, interactive FAQ and exact login copy",
      async () => {
        const expectedHash = createHash("sha256")
          .update(await readFile(resolve(root, "apps/user-web/public/assets/footer-badge.webp")))
          .digest("hex");
        for (const width of [320, 390, 768, 1365, 1920]) {
          await page.setViewportSize({ width, height: 900 });
          for (const path of [
            "/home",
            "/web/login",
            "/web/visitor/contact",
            "/web/visitor/institution",
            "/web/visitor/day-flow",
            "/web/visitor/terms",
          ]) {
            await goto(path);
            await page.locator("main h1").waitFor();
            assert.equal(await page.locator(".site-header .brand").getAttribute("href"), "/home");
            assert.equal(await page.locator(".header-action").count(), 0);
            assert.equal(await page.locator(".site-header .website-breadcrumb").count(), 0);
            assert.ok(
              await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
              path + " overflow " + width,
            );
            const badge = page.locator(".site-footer .footer-badge");
            await badge.scrollIntoViewIfNeeded();
            await badge.evaluate((node) => node.decode());
            assert.equal(await badge.getAttribute("src"), "/assets/footer-badge.webp");
            assert.deepEqual(await badge.evaluate(node => [
              node.getBoundingClientRect().width, node.getBoundingClientRect().height, node.naturalWidth,
            ]), [44, 44, 128]);
            const image = await context.request.get(origin + (await badge.getAttribute("src")));
            assert.equal(
              createHash("sha256")
                .update(await image.body())
                .digest("hex"),
              expectedHash,
            );
            const body = await page.locator("body").innerText();
            assert.doesNotMatch(
              body,
              /本机合成数据|合成资料|机构介绍与企业文化采用机构提供的正式资料|了解更多|员工服务/u,
            );
            if (path === "/web/login")
              assert.match(
                body,
                /每一步成长，\s*都值得看见。/u,
              );
            if (path.endsWith("/contact")) {
              const questions = page.locator("#faq details");
              assert.equal(await questions.count(), 6);
              assert.equal(await page.locator("#faq details[open]").count(), 0);
              for (const question of await questions.all()) {
                await question.locator("summary").click();
                assert.ok(await question.locator("p").first().isVisible());
              }
              assert.equal(await page.locator("#faq details[open]").count(), 6);
              assert.equal(await page.locator("#faq .tongxin-direction").count(), 0);
              const decoration = await page
                .locator("#faq summary")
                .first()
                .evaluate((node) => getComputedStyle(node, "::after").content);
              assert.equal(decoration, "none");
            }
          }
          records.push({ width, publicPages: 6 });
        }
      },
    );
    await t.test(
      "teacher login cannot expose parent/admin pages, APIs or an earlier admin session",
      async () => {
        await page.setViewportSize({ width: 1365, height: 900 });
        await login(teacher);
        const accountLink = page.locator('#staff-task-links a[href="/web/account"]');
        assert.ok(await accountLink.isVisible());
        assert.equal((await accountLink.innerText()).trim(), "我的账号");
        assert.equal(await page.locator('a[href^="/web/parent/"]').count(), 0);
        assert.equal(await page.locator('a[href^="/admin/"]').count(), 0);
        assert.ok(await page.locator('a[href="/web/staff/care"]').first().isVisible());
        for (const path of [
          ...["home", "learning", "binding", "fees", "monthly", "pickup", "leave"].map(
            (page) => "/web/parent/" + page,
          ),
          "/admin/institution",
          "/admin/accounts",
        ]) {
          const response = await context.request.get(origin + path, { maxRedirects: 0 });
          assert.equal(response.status(), 307, path);
          assert.equal(new URL(response.headers().location, origin).pathname, teacher.home);
        }
        for (const path of ["/api-local/parent/leave-requests", "/api/admin/contact-inbox"]) {
          assert.equal((await context.request.get(origin + path)).status(), 403, path);
        }
        const adminLogin = await fetch(
          "http://127.0.0.1:" + api.getHttpServer().address().port + "/identity/login",
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ username: accounts[2].username, password }),
          },
        );
        const oldToken = (await adminLogin.json()).data.access_token;
        await context.addCookies([
          {
            name: "student_care_admin_session",
            value: oldToken,
            domain: "127.0.0.1",
            path: "/api/admin",
            httpOnly: true,
          },
        ]);
        await goto("/web/workspace");
        await page.waitForURL(origin + teacher.home, { waitUntil: "domcontentloaded" });
        const me = await context.request.get(origin + "/api/admin/me");
        assert.equal((await me.json()).data.actor_id, teacher.actor);
        await accountLink.click();
        await page.waitForURL(origin + "/web/account");
        await page.locator("#main-content h1").waitFor();
        assert.equal(
          await page
            .getByRole("navigation", { name: "当前位置" })
            .getByRole("link")
            .first()
            .getAttribute("href"),
          teacher.home,
        );
        assert.equal(await accountLink.getAttribute("aria-current"), "page");
        assert.equal(await page.locator(".header-action").count(), 0);
        await goto("/web/login");
        await page.locator('[data-invite-state="READY"]').waitFor();
        const loggedOut = page.waitForResponse(response =>
          response.url() === origin + "/api-local/identity/logout" && response.request().method() === "POST");
        await page.getByRole("button", { name: "退出登录", exact: true }).click();
        const response = await loggedOut;
        assert.equal(response.status(), 200);
        assert.equal(await response.finished(), null);
        await page.locator("[data-invite-login]").waitFor();
        assert.ok(
          !(await context.cookies()).some((cookie) => cookie.name.startsWith("student_care_")),
        );
        assert.equal((await context.request.get(origin + "/api/admin/me")).status(), 401);
      },
    );
    let leaveId;
    await t.test(
      "parent submits and assigned teacher reviews the same persistent leave, with class/campus/tenant isolation",
      async () => {
        await login(parent);
        await goto("/web/parent/leave");
        await page.locator('[data-leave-state="READY"]').waitFor();
        await page.getByLabel("开始日期").fill("2026-12-10");
        await page.getByLabel("结束日期").fill("2026-12-11");
        await page.getByRole("button", { name: "提交请假申请", exact: true }).click();
        await page.locator('[data-leave-record][data-leave-status="SUBMITTED"]').waitFor();
        const parentList = await context.request.get(origin + "/api-local/parent/leave-requests");
        const created = (await parentList.json()).data[0];
        leaveId = created.id;
        assert.equal(created.status, "SUBMITTED");
        for (const account of accounts.slice(3, 6)) {
          await login(account);
          const list = await context.request.get(origin + "/api-local/staff/leave-requests");
          assert.deepEqual((await list.json()).data, []);
          const review = await context.request.post(
            origin + "/api-local/staff/leave-requests/" + leaveId + "/review",
            {
              headers: { origin },
              data: { version: 1, action: "confirm" },
            },
          );
          assert.equal(review.status(), 404, account.username);
        }
        await login(teacher);
        await goto("/web/staff/leave");
        await page.locator('[data-leave-state="READY"]').waitFor();
        assert.equal(await page.getByRole("link", { name: "前往账号登录" }).count(), 0);
        assert.equal(await page.locator("[data-leave-record]").count(), 1);
        const reviewDone = page.waitForResponse(
          (response) =>
            response.url().includes("/leave-requests/") &&
            response.url().endsWith("/review") &&
            response.request().method() === "POST",
        );
        await page.getByRole("button", { name: "确认请假", exact: true }).click();
        assert.equal((await reviewDone).status(), 200);
        // The real staff queue contains pending requests only. Confirmation removes this row.
        await page.locator("[data-leave-record]").waitFor({ state: "detached" });
        assert.equal(
          (await prisma.leaveRequest.findFirstOrThrow({ where: { id: leaveId } })).status,
          "CONFIRMED",
        );
        await login(parent);
        await goto("/web/parent/leave");
        await page.locator('[data-leave-record][data-leave-status="CONFIRMED"]').waitFor();
        await page.locator('[data-leave-action="acknowledge"]').click();
        await page.getByText("家长已确认知悉", { exact: true }).waitFor();
        const row = await prisma.leaveRequest.findFirstOrThrow({
          where: { id: leaveId, tenantId: tenant, campusId: campus },
        });
        assert.equal(row.status, "CONFIRMED");
        assert.equal(row.acknowledged, true);
        for (const path of [
          ...[
            "workbench",
            "binding",
            "daily",
            "care",
            "care-review",
            "monthly",
            "child-monthly",
            "leave",
            "resources",
            "guides",
            "pickup",
          ].map((page) => "/web/staff/" + page),
          "/admin/institution",
        ]) {
          const response = await context.request.get(origin + path, { maxRedirects: 0 });
          assert.equal(response.status(), 307);
          assert.equal(new URL(response.headers().location, origin).pathname, parent.home);
        }
        assert.equal(
          (await context.request.get(origin + "/api-local/staff/leave-requests")).status(),
          403,
        );
        assert.equal(
          (await context.request.get(origin + "/api/admin/contact-inbox")).status(),
          403,
        );
      },
    );
    await t.test(
      "missing review permission reports denial without requesting another login; admin stays in admin workspace",
      async () => {
        await login(accounts[6]);
        await goto("/web/staff/leave");
        await page
          .getByRole("heading", { name: "当前账号未获此项操作权限", exact: true })
          .waitFor();
        assert.equal(await page.getByRole("link", { name: "前往账号登录" }).count(), 0);
        await login(accounts[2]);
        const account = page.getByRole("navigation", { name: "管理快捷入口" })
          .getByRole("link", { name: "我的账号", exact: true });
        await account.waitFor({ state: "visible" });
        assert.ok(await account.isVisible());
        assert.equal(await account.getAttribute("href"), "/admin/account");
        assert.equal(await page.locator(".admin-brand a").getAttribute("href"), "/web/org/synthetic-school");
        await account.click();
        await page.waitForURL(origin + "/admin/account");
        assert.equal(await account.getAttribute("aria-current"), "page");
        assert.equal(
          (await context.request.get(origin + "/api-local/parent/leave-requests")).status(),
          403,
        );
        assert.equal(
          (await context.request.get(origin + "/api-local/staff/leave-requests")).status(),
          403,
        );
      },
    );
    assert.deepEqual(errors, []);
    await writeFile(
      resolve(run, "role-browser/result.json"),
      JSON.stringify(
        {
          status: "PASS",
          records,
          identities: 7,
          roleSwitches: true,
          rootSession: true,
          legacyAdminPrecedence: "current session wins",
          leavePersistence: true,
          isolation: ["other-class", "other-campus", "other-tenant"],
          browserErrors: errors,
        },
        null,
        2,
      ) + "\n",
    );
  },
);
