/* global process, document, innerWidth, fetch */
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath, URL } from "node:url";
import test from "node:test";
import { syntheticGalleryMedia, syntheticPng } from "./helpers/synthetic-gallery.mjs";
import { browserApiModuleUrl, resolveLocalTestDatabase, resolveReleaseBrowserPaths } from "./helpers/release-browser-paths.mjs";
import { startRoleSites } from "./helpers/website-role-fixture.mjs";
import { startOrganizationFixture } from "./helpers/user-web-organization-fixture.mjs";
const root = fileURLToPath(new URL("../..", import.meta.url)),
  builds = process.env.TASK20_BROWSER_ARTIFACT_ROOT ? resolveReleaseBrowserPaths(root) : undefined,
  run = builds?.artifactRoot ?? resolve(root, "artifacts/rc-a1652/run");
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
const { PrismaCampusMediaService } = await import(
  browserApiModuleUrl(root, "modules/campus-content/prisma-campus-media.service.js")
);
const { PrismaStaffLibraryOperations } = await import(
  browserApiModuleUrl(root, "modules/staff-library/prisma-staff-library.js")
);
const { PrismaCampusFilesService } = await import(
  browserApiModuleUrl(root, "modules/campus-content/prisma-campus-files.service.js")
);
const { PrivateCampusMedia } = await import(
  browserApiModuleUrl(root, "modules/campus-content/private-media.js")
);
test(
  "production browsers retire parent review submission and retain scoped moderation of historical reviews",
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
        { id: west, tenantId: tenant, name: "虚构二校区", status: "ACTIVE", publicProfileRef: publicRef + "-west" },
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
    const media = new PrismaCampusMediaService(db, new PrivateCampusMedia(randomBytes(32)));
    const galleryService = new PrismaCampusGalleryService(db);
    const api = await createApiApp({
      inviteAuthService,
      staffLibraryOperations: new PrismaStaffLibraryOperations(db),
      websiteCommunityOperations: new PrismaWebsiteCommunityOperations(db),
      platformOperations: new PrismaPlatformOperationsService(db),
      campusContentOperations: {
        activities: new PrismaCampusActivityService(db),
        gallery: galleryService,
        files: new PrismaCampusFilesService(db, new PrivateCampusMedia(randomBytes(32), "campus-file-v1")),
        media,
      },
      getPublicMealScope: (r) =>
        r.query.public_ref === publicRef
          ? { tenantId: tenant, campusId: campus }
          : r.query.public_ref === publicRef + "-west"
            ? { tenantId: tenant, campusId: west }
            : undefined,
    });
    await api.listen(0, "127.0.0.1");
    t.after(() => api.close());
    const apiOrigin = "http://127.0.0.1:" + api.getHttpServer().address().port;
    const galleryResponse = await fetch(apiOrigin + "/public/content/gallery?public_ref=" + publicRef);
    assert.equal(galleryResponse.status, 200, "本机公开校区的相册接口必须可用。");
    assert.deepEqual((await galleryResponse.json()).data, {
      configured: true, status: "UNPUBLISHED", version: 1, photos: [],
    }, "未配置的普通校区不得触发旧客户端回退到预置照片。");
    const actorId = actors.find(a => a.key === "admin").id;
    const membershipId = randomUUID();
    await db.user.create({ data: { id: actorId, status: "ACTIVE" } });
    await db.membership.create({
      data: { id: membershipId, tenantId: tenant, userId: actorId, role: "INSTITUTION_ADMIN", status: "ACTIVE" },
    });
    await db.membershipCampus.create({ data: { tenantId: tenant, membershipId, campusId: campus } });
    const teacherIdForLibrary = actors.find(a => a.key === "teacher").id;
    const teacherMembershipId = randomUUID();
    await db.user.create({data: {id: teacherIdForLibrary, status: "ACTIVE"}});
    await db.membership.create({data: {
      id: teacherMembershipId, tenantId: tenant, userId: teacherIdForLibrary, role: "STAFF", status: "ACTIVE",
    }});
    await db.membershipCampus.create({data: {tenantId: tenant, membershipId: teacherMembershipId, campusId: campus}});
    const scope = { tenantId: tenant, campusId: campus, actorId, capabilities: managedAccountCapabilities("INSTITUTION_ADMIN") };
    const assets = syntheticGalleryMedia();
    const photos = assets.map(({ photo }) => photo);
    assert.equal(photos.length, 5);
    for (const { photo, bytes } of assets) {
      const asset = await media.upload(scope, {
        id: photo.id, title: photo.alt, mime: "image/webp", base64: bytes.toString("base64"), expiresOn: null,
      });
      await media.command(scope, photo.id, { version: asset.version, action: "APPROVE", confirmed: true });
    }
    const draft = await galleryService.save(scope, { version: 0, photos });
    const publicPath = "/public/content/media/" + photos[0].id + "?public_ref=" + publicRef;
    assert.equal((await fetch(apiOrigin + publicPath)).status, 404, "相册草稿中的素材不公开。");
    const published = await galleryService.command(scope, { version: draft.version, action: "PUBLISH", confirmed: true });
    const publicGallery = await fetch(apiOrigin + "/public/content/gallery?public_ref=" + publicRef);
    assert.equal(publicGallery.status, 200);
    assert.deepEqual((await publicGallery.json()).data.photos, photos);
    assert.equal((await fetch(apiOrigin + publicPath + "-west")).status, 404, "其他校区不能读取已发布素材。");
    const mediaUrls = photos.map(photo => "/api-local/public/content/media/" + photo.id);
    const organization = await startOrganizationFixture(t, { memberApi: apiOrigin, publicRef });
    const origin = await startRoleSites(
      t,
      organization.origin,
      {
        root, run, publicRef,
        ...(builds ? { distDirs: { user: builds.userDistDirectory, admin: builds.adminDistDirectory }, adminTsconfig: "next.tsconfig.json" } : {}),
      },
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
      await p.getByLabel("账号", { exact: true }).fill("community." + key);
      await p.getByLabel("密码", { exact: true }).fill(password);
      await p.locator("[data-invite-submit]").click();
      await p.locator("[data-invite-state=READY]").waitFor();
    };
    assert.equal((await admin.request.get(origin + "/admin/learning")).status(), 404);
    // Only active administration routes can be login continuations.
    for (const next of ["/admin/accounts", "/admin/resources", "/admin/guides"]) {
      const loginPage = await browser.newPage();
      try {
        await loginPage.goto(origin + "/admin/login?next=" + encodeURIComponent(next));
        await loginPage.locator("#admin-login-username").fill("community.admin");
        await loginPage.locator("#admin-login-password").fill(password);
        await loginPage.getByRole("button", { name: "登录", exact: true }).click();
        await loginPage.waitForURL((url) => url.pathname !== "/admin/login");
        assert.equal(loginPage.url(), origin + next, "管理端登录后应回到发起登录的功能页。");
      } finally {
        await loginPage.close();
      }
    }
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
      const expectedPath = ["/admin/activities", "/admin/publishing"].includes(route) ? "/admin/home-content" : route;
      assert.equal(new URL(admin.url()).pathname, expectedPath, "管理入口不能退回登录或机构选择页。");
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
    await admin.goto(origin + "/admin/resources");
    const originalFile = { name: "demo.txt", mimeType: "text/plain", buffer: Buffer.from("模拟数据初版") };
    await admin.getByLabel("选择文件", { exact: true }).setInputFiles(originalFile);
    await admin.getByRole("button", { name: "上传文件", exact: true }).click();
    await admin.getByText("文件已上传。", { exact: true }).waitFor();
    const preview = () => admin.frameLocator('iframe[title^="预览 "]').locator("body");
    await preview().filter({ hasText: "模拟数据初版" }).waitFor();
    await admin.getByRole("button", { name: "编辑文件" }).click();
    const replacement = admin.locator('input[name="replacement"]');
    await replacement.setInputFiles({ ...originalFile, buffer: Buffer.from("模拟数据第二版") });
    const replace = admin.getByRole("button", { name: "替换文件内容" });
    for (const accept of [false, true]) {
      const dialog = admin.waitForEvent("dialog", { timeout: 5000 });
      const submit = replace.click();
      const question = await dialog;
      assert.equal(question.type(), "confirm");
      assert.match(question.message(), /替换原文件内容/u);
      if (accept) await question.accept();
      else await question.dismiss();
      await submit;
      if (!accept) assert.match(await preview().innerText(), /模拟数据初版/u);
    }
    await admin.getByText("文件内容已替换。", { exact: true }).waitFor();
    await preview().filter({ hasText: "模拟数据第二版" }).waitFor();
    await login(teacher, "teacher");
    for (const [folder, kind] of [["resources", "RESOURCE"], ["guides", "GUIDE"]]) {
      const where = { tenantId: tenant, campusId: campus, kind };
      assert.equal(await db.staffLibraryItem.count({ where }), 0, "内部文件不得自动发布给老师。");
      await admin.goto(origin + "/admin/" + folder);
      const publish = folder === "resources" ? "校区资源发布" : "培训指南发布";
      const name = folder === "resources" ? "demo.txt" : "模拟培训.txt";
      if (folder === "guides") {
        await admin.getByLabel("选择文件", {exact: true}).setInputFiles({...originalFile, name});
        await admin.getByRole("button", { name: "上传文件", exact: true }).click();
        await admin.getByText("文件已上传。", {exact: true}).waitFor();
      }
      await teacher.goto(origin + "/web/staff/" + folder);
      await teacher.getByText(/暂无可查看的/).waitFor();
      assert.equal(await teacher.getByText(name, {exact: false}).count(), 0);
      await admin.getByRole("button", { name: publish, exact: true }).click();
      const panel = admin.locator("#staff-publications");
      const title = "模拟数据课堂资料";
      await panel.getByRole("checkbox", {name, exact: true}).check();
      await panel.getByLabel("标题", { exact: true }).fill(title);
      await panel.getByLabel("摘要", { exact: true }).fill("模拟数据摘要");
      await panel.getByLabel("正文", { exact: true }).fill("模拟数据示例正文");
      await panel.getByLabel("分类", { exact: true }).fill("示例");
      await panel.getByLabel("到期日期", { exact: true }).fill(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
      for (const accept of [false, true]) {
        const dialog = admin.waitForEvent("dialog", { timeout: 5000 });
        const submit = panel.getByRole("button", { name: publish, exact: true }).click();
        const question = await dialog;
        assert.equal(question.type(), "confirm");
        assert.ok(question.message().includes(title));
        assert.ok(question.message().includes(name));
        assert.match(question.message(), /当前校区的所有老师/u);
        if (accept) await question.accept();
        else await question.dismiss();
        await submit;
        if (!accept) assert.equal(await db.staffLibraryItem.count({ where }), 0);
      }
      await panel.getByText("资料已发布。", { exact: true }).waitFor();
      assert.equal(await db.staffLibraryItem.count({ where: { ...where, title, status: "PUBLISHED" } }), 1);
      await panel.locator("article").getByText(name, {exact: false}).waitFor();
      await teacher.getByRole("button", { name: "刷新资料" }).click();
      await teacher.getByText(name, { exact: false }).waitFor();
      await teacher.getByRole("searchbox").fill(name);
      await teacher.getByRole("heading", {name: title}).waitFor();
      await teacher.getByRole("button", { name: "查看正文" }).click();
      await teacher.getByText("模拟数据示例正文", { exact: true }).waitFor();
      const href = await teacher.getByRole("link", {name: "下载文件", exact: true}).getAttribute("href");
      assert.ok(href.startsWith("/api-local/staff/library/" + folder + "/"));
      const download = await teacher.request.get(origin + href);
      assert.equal(download.status(), 200);
      assert.equal(await download.text(), folder === "resources" ? "模拟数据第二版" : "模拟数据初版");
      await panel.getByRole("button", { name: "撤回", exact: true }).click();
      await panel.getByRole("button", { name: "确认撤回", exact: true }).click();
      await panel.getByText("资料已撤回。", { exact: true }).waitFor();
      assert.equal((await teacher.request.get(origin + href)).status(), 404);
      await teacher.reload();
      await teacher.getByText(/暂无可查看的/).waitFor();
      assert.equal(await teacher.getByText(name, { exact: false }).count(), 0);
      assert.equal(await db.staffLibraryItem.count({ where: { ...where, status: "REVOKED" } }), 1);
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
    const png = syntheticPng();
    const photoResponse = admin.waitForResponse(
      (r) => r.url().endsWith("/photo") && r.request().method() === "POST",
    );
    await card.locator("input[type=file]").setInputFiles({ name: "synthetic.png", mimeType: "image/png", buffer: png });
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
    const text = "虚构历史评价：沟通认真，服务安排清楚。";
    const historyId = randomUUID();
    const parentActor = actors.find((actor) => actor.key === "parent");
    assert.ok(parentActor);
    await db.$executeRaw`INSERT INTO web_parent_reviews (tenant_id,campus_id,id,author_id,body,rating,consent)
      VALUES (${tenant}::uuid,${campus}::uuid,${historyId}::uuid,${parentActor.id}::uuid,${text},5,true)`;
    await login(parent, "parent");
    await parent.goto(origin + "/web/parent/reviews");
    await parent.waitForURL(origin + "/web/parent/home");
    assert.equal(await parent.getByRole("link", { name: "我的评价", exact: true }).count(), 0);
    assert.equal(await parent.getByLabel("评价内容", { exact: true }).count(), 0);
    assert.equal((await parent.request.get(origin + "/api-local/parent/community")).status(), 404);
    const legacyDraft = { campus_id: campus, body: "虚构旧客户端评价", rating: 5, consent: true, version: 0 };
    for (const [suffix, payload] of [
      [randomUUID(), legacyDraft],
      [historyId, { ...legacyDraft, version: 1 }],
      [historyId + "/withdraw", { version: 1 }],
    ]) {
      const retired = await parent.request.post(origin + "/api-local/parent/community/reviews/" + suffix, {
        headers: { origin },
        data: payload,
      });
      assert.equal(retired.status(), 404);
    }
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
        const hero = publicPage.locator(path === "/web/visitor/day-flow" ? ".day-journal" : ".public-vertical-hero").first();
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
      assert.ok(heights.every(height => height > 0), "四个访客页均应显示首屏内容。");
      assert.ok(heights[3] < Math.min(...heights.slice(0, 3)), "联系方式应使用较短的首屏，宽度 " + width);
      const contactName = publicPage.locator("#contact-intent-name");
      await contactName.waitFor({ state: "visible" });
      assert.ok((await contactName.boundingBox()).y < 900, "首屏应能看到咨询输入框。");
      await publicPage.goto(origin + "/home");
      await publicPage.getByText(text, { exact: true }).waitFor();
      const gallery = publicPage.locator(".campus-carousel");
      assert.equal(await gallery.getByRole("button").count(), 0);
      const viewport = gallery.locator(".campus-carousel-viewport");
      await viewport.scrollIntoViewIfNeeded();
      const galleryImages = gallery.locator(".campus-carousel-slide img");
      assert.deepEqual(await galleryImages.evaluateAll(images => images.map(image => image.getAttribute("src"))), mediaUrls);
      for (let step = 0; step <= photos.length; step++) {
        if (step) await viewport.press("ArrowRight");
        const index = step % photos.length;
        const current = gallery.locator('.campus-carousel-slide[data-active=true] img[src="' + mediaUrls[index] + '"]');
        await current.waitFor();
        assert.ok(await current.evaluate(async image => { await image.decode(); return image.naturalWidth > 0; }));
        assert.equal(await gallery.locator("[data-carousel-caption]").textContent(), photos[index].alt);
      }
      await publicPage.screenshot({
        path: resolve(evidence, "home-" + width + ".png"),
        fullPage: width === 1365,
      });
      records.push({ width, heroHeight: heights[0], heroHeights: heights, overflow: false });
    }
    await galleryService.command(scope, { version: published.version, action: "UNPUBLISH", confirmed: true });
    await publicPage.reload();
    await publicPage.getByText("动态照片暂未发布。", { exact: true }).waitFor();
    assert.equal(await publicPage.locator(".campus-carousel-slide img").count(), 0);
    for (const url of mediaUrls) {
      assert.equal((await publicPage.request.get(origin + url)).status(), 404, "撤下后不可继续读取相册照片。");
    }
    for (const [path, status] of [
      ["/api-local/parent/community", 404],
      ["/api/admin/community", 403],
    ]) {
      const r = await teacher.request.get(origin + path);
      assert.equal(r.status(), status);
    }
    await admin.getByRole("button", { name: "通过，不在首页展示", exact: true }).click();
    await admin.getByText(/已通过 · 未在首页展示/u).waitFor();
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
    await admin.locator("[data-teacher-id]").getByText("已归档", { exact: true }).waitFor();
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
            "campus-file-replace-cancel-confirm-preview",
            "teacher-save-photo-public-withdraw",
            "five-media-gallery-approve-publish-isolate-withdraw",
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
