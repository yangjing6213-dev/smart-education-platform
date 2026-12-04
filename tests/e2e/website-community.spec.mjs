/* global process, document, innerWidth */
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { createRequire } from "node:module";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath, URL } from "node:url";
import test from "node:test";
import { DEFAULT_CAMPUS_PHOTOS } from "../../packages/brand-assets/campus-dynamics.ts";
import { browserApiModuleUrl, resolveLocalTestDatabase } from "./helpers/release-browser-paths.mjs";
import { startRoleSites } from "./helpers/website-role-fixture.mjs";
const root = fileURLToPath(new URL("../..", import.meta.url)),
  run = resolve(root, "artifacts/rc-a1652/run");
const config = resolveLocalTestDatabase();
assert.equal(config.port, "56452");
assert.equal(config.username, "a1652_web_e2e");
const { PrismaPg } = createRequire(resolve(root, "apps/api/package.json"))("@prisma/adapter-pg");
const { chromium } = createRequire(resolve(root, "apps/admin-web/package.json"))("playwright");
const { PrismaClient } = await import(browserApiModuleUrl(root, "generated/prisma/client.js"));
const { createApiApp } = await import(browserApiModuleUrl(root, "nest/api-app.js"));
const { InviteAuthService, createInvitePasswordHash } = await import(
  browserApiModuleUrl(root, "nest/invite-auth.service.js")
);
const { managedAccountCapabilities } = await import(
  browserApiModuleUrl(root, "nest/invite-account.store.js")
);
const { PrismaWebsiteCommunityOperations } = await import(
  browserApiModuleUrl(root, "nest/website-community.module.js")
);
const { PrismaPlatformOperationsService } = await import(
  browserApiModuleUrl(root, "modules/campus-operations/prisma-platform-operations.service.js")
);
const { PrismaCampusActivityService } = await import(
  browserApiModuleUrl(root, "modules/campus-content/prisma-campus-activity.service.js")
);
const { PrismaCampusGalleryService } = await import(
  browserApiModuleUrl(root, "modules/campus-content/prisma-campus-gallery.service.js")
);
test(
  "production browsers publish teacher photos and only explicitly approved, selected parent reviews across responsive pages",
  { timeout: 240000 },
  async (t) => {
    const evidence = resolve(run, "community-browser");
    await mkdir(evidence, { recursive: true });
    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: config.href }) });
    t.after(() => db.$disconnect());
    const publicRef = "community-browser";
    const tenant = randomUUID(),
      campus = randomUUID(),
      west = randomUUID();
    await db.tenant.create({
      data: { id: tenant, slug: "community-" + tenant, name: "虚构社区验收机构", status: "ACTIVE" },
    });
    await db.campus.createMany({
      data: [
        { id: campus, tenantId: tenant, name: "虚构一校区", status: "ACTIVE", publicProfileRef: publicRef },
        { id: west, tenantId: tenant, name: "虚构二校区", status: "ACTIVE" },
      ],
    });
    const actors = [
      ["parent", "GUARDIAN"],
      ["teacher", "STAFF"],
      ["admin", "INSTITUTION_ADMIN"],
    ].map(([key, role]) => ({ key, role, id: randomUUID() }));
    const password = "Synthetic2026",
      hash = await createInvitePasswordHash(password);
    const inviteAuthService = new InviteAuthService(
      actors.map((a) => ({
        username: "community." + a.key,
        password_hash: hash,
        identity: { actor_id: a.id, display_name: "虚构" + a.key },
        memberships: [
          {
            tenant_id: tenant,
            campus_ids: [campus],
            status: "ACTIVE",
            capabilities: managedAccountCapabilities(a.role),
          },
        ],
      })),
    );
    const api = await createApiApp({
      inviteAuthService,
      websiteCommunityOperations: new PrismaWebsiteCommunityOperations(db),
      platformOperations: new PrismaPlatformOperationsService(db),
      campusContentOperations: {
        activities: new PrismaCampusActivityService(db),
        gallery: new PrismaCampusGalleryService(db),
      },
      getPublicMealScope: (r) =>
        r.query.public_ref === publicRef
          ? { tenantId: tenant, campusId: campus }
          : undefined,
    });
    await api.listen(0, "127.0.0.1");
    t.after(() => api.close());
    const apiOrigin = "http://127.0.0.1:" + api.getHttpServer().address().port;
    const galleryResponse = await fetch(apiOrigin + "/public/content/gallery?public_ref=" + publicRef);
    assert.equal(galleryResponse.status, 200, "本机公开校区的相册接口必须可用。");
    assert.equal((await galleryResponse.json()).data.configured, false);
    const origin = await startRoleSites(
      t,
      apiOrigin,
      { root, run, publicRef },
    );
    const browser = await chromium.launch({
      headless: true,
      executablePath: process.env.USER_WEB_BROWSER,
    });
    t.after(() => browser.close());
    const contexts = await Promise.all(actors.map(() => browser.newContext()));
    t.after(() => Promise.all(contexts.map((c) => c.close())));
    const pages = await Promise.all(contexts.map((c) => c.newPage())),
      [parent, teacher, admin] = pages,
      errors = [];
    for (const p of pages) {
      p.setDefaultTimeout(15000);
      p.on("pageerror", (e) => errors.push(e.message));
    }
    const login = async (p, key) => {
      await p.goto(origin + "/web/login", { waitUntil: "domcontentloaded" });
      await p.getByLabel("受邀账号", { exact: true }).fill("community." + key);
      await p.getByLabel("密码", { exact: true }).fill(password);
      await p.locator("[data-invite-submit]").click();
      await p.locator("[data-invite-state=READY]").waitFor();
    };
    await login(admin, "admin");
    const loopbackCalls = [];
    admin.on("request", (r) => {
      const u = new URL(r.url());
      if (["127.0.0.1", "localhost"].includes(u.hostname) && u.origin !== origin)
        loopbackCalls.push(u.pathname);
    });
    for (const route of [
      "/admin/supply-request-review",
      "/admin/pickup-review",
      "/admin/statistics",
      "/admin/staff-credentials",
      "/admin/files",
      "/admin/learning-safety",
      "/admin/consent-review",
      "/admin/privacy-requests",
      "/admin/activities",
      "/admin/audit-logs",
      "/admin/staff-operations",
      "/admin/platform-operations",
      "/admin/publishing",
    ]) {
      const denied =
        route === "/admin/platform-operations"
          ? admin.waitForResponse(
              (response) =>
                response.url() === origin + "/api/admin/platform-operations" &&
                response.request().method() === "GET",
            )
          : null;
      await admin.goto(origin + route);
      await admin.getByRole("heading", { level: 1 }).first().waitFor();
      assert.equal(await admin.locator('[data-module-status="NOT_ENABLED"]').count(), 0);
      if (denied) {
        const response = await denied;
        assert.equal(response.status(), 403, "机构管理员不得取得平台资料。");
        assert.equal("data" in await response.json(), false);
        await admin
          .getByRole("status")
          .filter({ hasText: "此功能仅供获授权的平台管理员使用，机构管理员无权访问。" })
          .waitFor();
        assert.equal(await admin.locator('#admin-navigation a[href="/admin/platform-operations"]').count(), 0);
        assert.equal(await admin.locator("[data-platform-tenant], [data-platform-case]").count(), 0);
      }
    }
    assert.deepEqual(loopbackCalls, [], "管理页面只访问同源服务，不能访问用户电脑上的旧本机接口");

    await admin.goto(origin + "/admin/public-teachers");
    await admin.locator("[data-community-state=READY]").waitFor();
    for (const [label, value] of [
      ["姓名", "示例老师"],
      ["学历", "大学本科"],
      ["职位", "老师"],
      ["专长", "数学、英语"],
    ])
      await admin.getByLabel(label, { exact: true }).fill(value);
    await admin.getByLabel("公开状态", { exact: true }).selectOption("PUBLISHED");
    const saveResponse = admin.waitForResponse(
      (r) =>
        r.url().includes("/api/admin/community/teachers/") &&
        !r.url().endsWith("/photo") &&
        r.request().method() === "POST",
    );
    await admin.getByRole("button", { name: "保存资料", exact: true }).click();
    const saved = await saveResponse;
    assert.equal(saved.status(), 201, JSON.stringify(await saved.json()));
    const card = admin.locator("[data-teacher-id]");
    await card.waitFor();
    const teacherId = await card.getAttribute("data-teacher-id");
    const pngPath = resolve(root, "apps/user-web/public/assets/footer-badge.png"),
      png = await readFile(pngPath);
    const photoResponse = admin.waitForResponse(
      (r) => r.url().endsWith("/photo") && r.request().method() === "POST",
    );
    await card.locator("input[type=file]").setInputFiles(pngPath);
    assert.equal((await photoResponse).status(), 201);
    await card.locator("img").waitFor();
    const visitor = await browser.newContext({ reducedMotion: "reduce" });
    t.after(() => visitor.close());
    const publicPage = await visitor.newPage();
    await publicPage.goto(origin + "/web/visitor/institution/teachers");
    await publicPage.getByRole("heading", { name: "示例老师", exact: true }).waitFor();
    const photo = await publicPage.request.get(
      origin + "/api-local/public/community/teachers/" + teacherId + "/photo",
    );
    assert.equal(photo.status(), 200);
    assert.equal(
      createHash("sha256")
        .update(await photo.body())
        .digest("hex"),
      createHash("sha256").update(png).digest("hex"),
    );
    await login(parent, "parent");
    await parent.goto(origin + "/web/parent/reviews");
    await parent.locator("[data-community-state=READY]").waitFor();
    const text = "虚构浏览器验收评价：沟通认真，服务安排清楚。";
    await parent.getByLabel("评价内容", { exact: true }).fill(text);
    assert.equal(
      await parent.getByRole("button", { name: "提交评价", exact: true }).isEnabled(),
      false,
    );
    await parent.locator(".community-consent input").check();
    await parent.getByRole("button", { name: "提交评价", exact: true }).click();
    await parent
      .locator("[data-review-id]")
      .getByText(/待审核/u)
      .waitFor();
    await publicPage.goto(origin + "/home");
    assert.equal(await publicPage.getByText(text, { exact: true }).count(), 0);
    await admin.goto(origin + "/admin/parent-reviews");
    await admin.locator("[data-community-state=READY]").waitFor();
    await admin.getByRole("button", { name: "通过，不在首页展示", exact: true }).click();
    await admin.getByText(/已通过 · 未在首页展示/u).waitFor();
    await publicPage.reload();
    assert.equal(await publicPage.getByText(text, { exact: true }).count(), 0);
    await admin.getByRole("button", { name: "通过并在首页展示", exact: true }).click();
    await admin.getByText(/已通过 · 首页展示中/u).waitFor();
    const records = [];
    for (const width of [320, 390, 768, 1365, 1920]) {
      await publicPage.setViewportSize({ width, height: 900 });
      const heights = [];
      for (const path of [
        "/home",
        "/web/visitor/institution",
        "/web/visitor/day-flow",
        "/web/visitor/contact",
      ]) {
        await publicPage.goto(origin + path);
        const hero = publicPage.locator(".public-vertical-hero").first();
        heights.push(Math.round((await hero.boundingBox()).height));
        const overflow = await publicPage.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 1,
        );
        assert.equal(overflow, false);
        assert.equal(
          await publicPage
            .locator("#site-navigation")
            .getByText("机构介绍", { exact: true })
            .count(),
          0,
        );
      }
      assert.equal(new Set(heights).size, 1, "four public hero cards share height at " + width);
      await publicPage.goto(origin + "/home");
      await publicPage.getByText(text, { exact: true }).waitFor();
      const gallery = publicPage.locator(".campus-carousel");
      assert.equal(await gallery.getByRole("button").count(), 0);
      await gallery.locator(".campus-carousel-viewport").press("ArrowRight");
      await gallery
        .locator(`.campus-carousel-slide[data-active=true] img[src="${DEFAULT_CAMPUS_PHOTOS[1][0]}"]`)
        .waitFor();
      await publicPage.screenshot({
        path: resolve(evidence, "home-" + width + ".png"),
        fullPage: width === 1365,
      });
      records.push({ width, heroHeight: heights[0], overflow: false });
    }
    await login(teacher, "teacher");
    for (const [path, status] of [
      ["/api-local/parent/community", 403],
      ["/api/admin/community", 403],
    ]) {
      const r = await teacher.request.get(origin + path);
      assert.equal(r.status(), status);
    }
    const unauthorized = await parent.request.post(
      origin + "/api-local/parent/community/reviews/" + randomUUID(),
      {
        headers: { origin },
        data: { campus_id: west, body: "虚构越权评价", rating: 5, consent: true, version: 0 },
      },
    );
    assert.equal(unauthorized.status(), 404);
    await parent.goto(origin + "/web/parent/reviews");
    await parent.locator("[data-community-state=READY]").waitFor();
    await parent.getByRole("button", { name: "撤回评价", exact: true }).click();
    await parent.getByText(/已撤回/u).waitFor();
    await publicPage.goto(origin + "/home");
    assert.equal(await publicPage.getByText(text, { exact: true }).count(), 0);
    await admin.goto(origin + "/admin/public-teachers");
    await admin.locator("[data-community-state=READY]").waitFor();
    await admin
      .locator("[data-teacher-id]")
      .getByRole("button", { name: "编辑资料", exact: true })
      .click();
    await admin.getByLabel("公开状态", { exact: true }).selectOption("ARCHIVED");
    await admin.getByRole("button", { name: "保存资料", exact: true }).click();
    await admin.locator("[data-teacher-id]").getByText("已撤下", { exact: true }).waitFor();
    assert.equal(
      (
        await publicPage.request.get(
          origin + "/api-local/public/community/teachers/" + teacherId + "/photo",
        )
      ).status(),
      404,
    );
    assert.deepEqual(errors, []);
    await writeFile(
      resolve(evidence, "result.json"),
      JSON.stringify(
        {
          status: "PASS",
          records,
          flows: [
            "teacher-save-photo-public-withdraw",
            "parent-submit-admin-approve-select-home-withdraw",
          ],
          browserErrors: errors,
        },
        null,
        2,
      ) + "\n",
    );
  },
);
