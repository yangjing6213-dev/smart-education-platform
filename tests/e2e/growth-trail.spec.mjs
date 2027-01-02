/* global fetch, document, window, DataTransfer, ClipboardEvent, setTimeout, requestAnimationFrame, Option */
import { Buffer } from "node:buffer";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { URL, fileURLToPath, pathToFileURL } from "node:url";
import { createServer } from "node:net";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import test from "node:test";
import process from "node:process";
import {
  watchOwnedChild,
  stopOwnedChild,
  assertLoopbackClosed,
  cleanupOwned,
} from "./helpers/owned-local-lifecycle.mjs";
import { startRoleSites } from "./helpers/website-role-fixture.mjs";
import { resolveReleaseBrowserPaths } from "./helpers/release-browser-paths.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url)),
  run = resolve(root, process.env.TRAIL_EVIDENCE_ROOT || "artifacts/tx-growth-trail");
test("师生家庭和校区管理员都有可直达的今日成长轨迹入口", () => {
  assert.match(
    readFileSync(resolve(root, "apps/admin-web/src/app/admin-routes.ts"), "utf8"),
    /\/admin\/growth-trail/,
  );
  for (const who of ["staff", "parent"]) {
    const base = resolve(root, "apps/user-web/src/app/web");
    const nav = readFileSync(
      resolve(base, who === "staff" ? "staff/staff-navigation.tsx" : "visitor/site-header.tsx"),
      "utf8",
    );
    assert.ok(nav.includes("/web/" + who + "/growth-trail"), who);
    assert.match(
      readFileSync(resolve(base, who + "/growth-trail/page.page.tsx"), "utf8"),
      /TrailPanel/,
    );
  }
});

test(
  "在隔离校区发布、家长阅读、双向互动、二维码回访和撤销",
  { skip: process.env.TRAIL_E2E !== "1", timeout: 240000 },
  async (t) => {
    const url = new URL(process.env.DATABASE_URL);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.port, process.env.TASK20_TEST_DATABASE_PORT);
    assert.equal(url.pathname, "/trail_synthetic");
    await mkdir(run, { recursive: true });
    const apiRoot = resolve(root, "apps/api");
    const builds = process.env.TASK20_BROWSER_ARTIFACT_ROOT ? resolveReleaseBrowserPaths(root) : undefined;
    const apiDist = builds ? resolve(builds.apiRuntimeRoot, "..") : resolve(apiRoot, "dist");
    const modulePath = (name) => import(pathToFileURL(resolve(apiDist, name + ".js")).href);
    const { PrismaClient } = await modulePath("src/generated/prisma/client");
    const { PrismaPg } = createRequire(resolve(apiRoot, "package.json"))("@prisma/adapter-pg");
    const { campusOperationsFixture } = await modulePath("test/helpers/campus-operations-fixture");
    const { createProductionApiOptions } = await modulePath("src/nest/production-api-options");
    const { createApiApp } = await modulePath("src/nest/api-app");
    const { PrivateCampusMedia } = await modulePath("src/modules/campus-content/private-media");
    const { PrismaGrowthTrail } = await modulePath(
      "src/modules/growth-trail/prisma-growth-trail.service",
    );
    const { createInvitePasswordHash } = await modulePath("src/nest/invite-auth.service");
    const { managedAccountCapabilities } = await modulePath("src/nest/invite-account.store");
    const { chromium } = createRequire(resolve(root, "apps/admin-web/package.json"))("playwright");
    const cleanup = [];
    t.after(() => cleanupOwned(cleanup.reverse()));
    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) });
    cleanup.push(() => db.$disconnect());
    const f = await campusOperationsFixture(db);
    const suffix = randomUUID().slice(0, 8);
    const password = randomBytes(20).toString("base64url") + "a1",
      passwordHash = await createInvitePasswordHash(password);
    const accounts = [];
    for (const [key, role] of [
      ["teacher", "STAFF"],
      ["parent", "GUARDIAN"],
      ["otherParent", "GUARDIAN"],
      ["admin", "INSTITUTION_ADMIN"],
    ]) {
      const username = "journal." + key.toLowerCase() + suffix,
        userId = f[key],
        displayName = key === "admin" ? "模拟管理员" : key === "teacher" ? "模拟老师" : "模拟家长";
      await db.inviteAuthAccount.create({
        data: { userId, username, normalizedUsername: username, displayName, passwordHash },
      });
      accounts.push({
        username,
        password_hash: passwordHash,
        identity: { actor_id: userId, display_name: displayName },
        memberships: [
          {
            tenant_id: f.tenant,
            campus_ids: [f.campus],
            status: "ACTIVE",
            capabilities: managedAccountCapabilities(role),
          },
        ],
      });
    }
    await db.$executeRaw`INSERT INTO campus_classes(tenant_id,campus_id,class_ref,display_name) VALUES(${f.tenant}::uuid,${f.campus}::uuid,'虚构一班','模拟数据·星星班')`;
    await db.organizationLicense.create({
      data: {
        tenantId: f.tenant,
        features: ["core", "fees", "attendance"],
        startsAt: new Date(Date.now() - 60000),
        endsAt: new Date(Date.now() + 3600000),
      },
    });
    for (const name of [
      "DIRECTORY_PRIVATE_KEY_FILE",
      "CAMPUS_CONTENT_PRIVATE_KEY_FILE",
      "LICENSING_LEGACY_PUBLIC_REF",
      "LICENSING_WECHAT_ACCESS_TOKEN_FILE",
    ])
      delete process.env[name];
    const { PrivateDirectory } = await modulePath("src/modules/directory/private-directory");
    const { PrismaCampusDirectory } = await modulePath(
      "src/modules/directory/prisma-campus-directory",
    );
    const { PrismaCampusGovernanceService } = await modulePath(
      "src/modules/campus-operations/prisma-campus-governance.service",
    );
    const directory = new PrivateDirectory(randomBytes(32));
    const options = createProductionApiOptions(db, accounts);
    const api = await createApiApp({
      ...options,
      campusDirectoryOperations: new PrismaCampusDirectory(db, directory, undefined, true),
      campusGovernanceOperations: new PrismaCampusGovernanceService(db, directory),
      growthTrailOperations: new PrismaGrowthTrail(
        db,
        new PrivateCampusMedia(randomBytes(32), "growth-trail-v1"),
      ),
    });
    await api.listen(0, "127.0.0.1");
    cleanup.push(() => api.close());
    const backend = "http://127.0.0.1:" + api.getHttpServer().address().port;
    async function launchSite(management) {
      const socket = createServer();
      await new Promise((ok) => socket.listen(0, "127.0.0.1", ok));
      const port = socket.address().port;
      await new Promise((ok) => socket.close(ok));
      const origin = "http://127.0.0.1:" + port;
      const site = management ? "admin-web" : "user-web";
      const webPath =
        process.env.TRAIL_ISOLATED_SITE === "1"
          ? resolve(run, "site/apps", site)
          : resolve(root, "apps", site);
      const child = spawn(
        process.execPath,
        [
          "node_modules/next/dist/bin/next",
          ...(management ? ["dev", "--webpack"] : ["start"]),
          "-H",
          "127.0.0.1",
          "-p",
          String(port),
        ],
        {
          cwd: webPath,
          windowsHide: true,
          stdio: ["ignore", "pipe", "pipe"],
          env: {
            ...process.env,
            NODE_ENV: management ? "development" : "production",
            ...(management && process.env.TRAIL_ADMIN_DIST_DIR ? { TASK20_NEXT_DIST_DIR: process.env.TRAIL_ADMIN_DIST_DIR } : {}),
            ADMIN_WEB_LOCAL_NEST_API: backend,
            NEXT_TELEMETRY_DISABLED: "1",
            DATABASE_URL: "",
            USER_WEB_LOCAL_PREVIEW: "true",
            USER_WEB_NEST_API_BASE_URL: backend,
            PUBLIC_API_BASE_URL: "",
            PUBLIC_CAMPUS_REF: "",
          },
        },
      );
      const owned = watchOwnedChild(child, "growth-trail-next-" + site);
      child.stdout.resume();
      child.stderr.resume();
      cleanup.push(
        () => assertLoopbackClosed(origin),
        () => stopOwnedChild(owned),
      );
      let ready = false;
      for (let i = 0; i < 200; i++) {
        if (child.exitCode !== null) throw new Error("隔离网页进程退出");
        try {
          const res = await fetch(origin + (management ? "/admin/growth-trail" : "/web/login"), {
            redirect: "manual",
          });
          if (res.ok || (management && res.status === 307)) {
            ready = true;
            break;
          }
        } catch {
          /* The isolated server is still binding its port. */
        }
        await wait(200);
      }
      assert.ok(ready, site + " 尚未就绪");
      return origin;
    }
    const origin = builds
      ? await startRoleSites(t, backend, {
          root,
          run: builds.artifactRoot,
          distDirs: { user: builds.userDistDirectory, admin: builds.adminDistDirectory },
          adminTsconfig: "next.tsconfig.json",
        })
      : await launchSite(false);
    const onlyHomework = process.env.HOMEWORK_E2E === "1";
    const adminOrigin = builds || onlyHomework ? origin : await launchSite(true);
    const browser = await chromium.launch({
      headless: true,
      executablePath:
        process.env.USER_WEB_BROWSER ??
        "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
      args: [
        "--no-proxy-server",
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
      ],
    });
    cleanup.push(() => browser.close());
    const issues = [];
    async function page(width) {
      const p = await browser.newPage({
        viewport: { width, height: 940 },
        locale: "zh-CN",
        reducedMotion: "reduce",
      });
      p.setDefaultTimeout(10000);
      await p.route("**/*", (route) => {
        const u = new URL(route.request().url());
        return u.origin === origin ||
          u.origin === adminOrigin ||
          u.protocol === "blob:" ||
          u.protocol === "data:"
          ? route.continue()
          : route.abort();
      });
      p.on("pageerror", (e) => issues.push(e.name));
      p.on("response", (r) => {
        if (r.status() === 429)
          t.diagnostic(
            "模拟服务触发限流 " + new URL(r.url()).pathname.split("/").slice(0, 3).join("/"),
          );
      });
      p.on("response", (r) => {
        if (r.status() >= 400 && /\/api(?:-local|\/admin)\/growth-trail/u.test(r.url()))
          t.diagnostic("笔记请求 " + new URL(r.url()).pathname.split("/")[3] + " " + r.status());
      });
      return p;
    }
    const staff = await page(1440),
      parent = await page(390);
    async function login(p, key, landing = "/web/login") {
      await p.goto(origin + landing);
      await p.getByLabel("账号", { exact: true }).fill("journal." + key.toLowerCase() + suffix);
      await p.getByLabel("密码", { exact: true }).fill(password);
      await p.locator("[data-invite-submit]").click();
      await p.locator("[data-invite-state=READY]").waitFor();
    }
    const button = (p, name) => p.getByRole("button", { name, exact: true });
    const text = (p, value) => p.getByText(value, { exact: true }).first().waitFor();
    const inbox = async (p) => {
      await p.bringToFront();
      await button(p, "站内消息").click();
      const dialog = p.getByRole("dialog", { name: "站内消息" });
      const messages = dialog.getByRole("region", { name: "今日成长轨迹" });
      await messages.waitFor();
      return messages;
    };
    const frame = async (p, name) => {
      const body = p.locator("[data-trail-role]");
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
        true,
        "页面横向溢出 " + name,
      );
      const current = p.viewportSize();
      const bounds = await body.boundingBox();
      await p.setViewportSize({
        ...current,
        height: Math.max(current.height, Math.ceil(bounds.height) + 650),
      });
      try {
        await p.evaluate(() => window.scrollTo(0, 0));
        await body.screenshot({ path: resolve(run, name + ".png"), animations: "disabled" });
      } finally {
        await p.setViewportSize(current);
      }
    };
    await login(staff, "teacher");
    if (onlyHomework) {
      const { exerciseReview } = await import("./homework-review.spec.mjs");
      await login(parent, "parent");
      await exerciseReview({ staff, parent, origin, button, text, frame });
      assert.deepEqual(issues, []);
      return;
    }
    await staff.goto(origin + "/web/staff/workbench");
    await staff.locator('a[href="/web/staff/growth-trail"]').first().click();
    const editor = staff.getByRole("textbox", { name: "笔记内容" });
    await editor.waitFor();
    async function checkPhoneEditor(field) {
      const current = staff.viewportSize();
      try {
        for (const [width, height] of [[320, 568], [390, 844]]) {
          await staff.setViewportSize({ width, height });
          await staff.evaluate(() => document.fonts.ready.then(() => window.scrollTo({ top: 0, behavior: "instant" })));
          const fits = await field.evaluate(input => {
            const section = input.closest("section");
            const rect = input.getBoundingClientRect();
            const controls = section.querySelectorAll('[role="group"] :is(button, label, select)');
            return rect.top >= 0 && rect.top + 44 <= window.innerHeight
              && section.querySelector("select").getBoundingClientRect().top < rect.top
              && section.querySelector('input[type="date"]').getBoundingClientRect().bottom <= rect.top
              && controls.length > 5 && [...controls].every(control => {
                const r = control.getBoundingClientRect();
                return r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= window.innerWidth;
              });
          });
          assert.ok(fits, `${width}px 宽时首屏可选班级、日期并开始输入，工具点击区至少 44px`);
        }
      } finally {
        await staff.setViewportSize(current);
      }
    }
    await checkPhoneEditor(editor);
    for (const width of [320, 390, 768, 1365]) {
      await staff.setViewportSize({ width, height: 900 });
      const gap = await staff.getByLabel("字号", { exact: true }).evaluate((field) => {
        const box = field.getBoundingClientRect();
        const group = field.closest('[role="group"]');
        const buttons = Array.from(group.querySelectorAll("button"));
        return buttons.length
          ? Math.min(
              ...buttons.map((button) => {
                const b = button.getBoundingClientRect();
                return Math.max(
                  b.left - box.right,
                  box.left - b.right,
                  b.top - box.bottom,
                  box.top - b.bottom,
                );
              }),
            )
          : 0;
      });
      assert.ok(gap >= 8, `字号和相邻操作间距过小，屏宽 ${width}，间距 ${gap}`);
    }
    await staff.setViewportSize({ width: 1440, height: 940 });
    await staff.getByLabel("日期", { exact: true }).fill("2026-12-15");
    await text(staff, "星期二");
    await editor.fill("生活养成 · 文明自律");
    await staff.keyboard.press("Control+a");
    await button(staff, "加粗").click();
    await staff.getByLabel("字号", { exact: true }).selectOption("22");
    await staff.keyboard.press("End");
    await button(staff, "表情").click();
    await button(staff, "🌱").click();
    await button(staff, "分隔线").click();
    await staff.keyboard.insertText("午餐后，大家主动收好餐具，还一起给窗边的小苗浇了水。");
    await editor.evaluate((el) => {
      const clip = new DataTransfer();
      clip.setData(
        "text/html",
        '<p><span style="color:#12644c;background-color:#ffefa8">今天的小发现</span> 🌻</p><img src="https://invalid.example/photo" onerror="alert(1)">',
      );
      el.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData: clip, bubbles: true, cancelable: true }),
      );
    });
    assert.equal(await editor.locator('[src^="https:"]').count(), 0);
    const bytes = await staff.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 840;
      canvas.height = 300;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#f5f4e0";
      ctx.fillRect(0, 0, 840, 300);
      ctx.fillStyle = "#ffce67";
      ctx.beginPath();
      ctx.arc(680, 83, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#a6cb76";
      ctx.beginPath();
      ctx.ellipse(230, 320, 480, 132, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#448b6a";
      ctx.beginPath();
      ctx.ellipse(690, 320, 400, 102, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#19523a";
      ctx.font = "28px sans-serif";
      ctx.fillText("模拟数据 · 班级自然角", 58, 100);
      return canvas.toDataURL("image/png").split(",")[1];
    });
    await staff.locator('input[type=file][aria-label="添加照片"]').setInputFiles({
      name: "journal.png",
      mimeType: "image/png",
      buffer: Buffer.from(bytes, "base64"),
    });
    await editor.locator("img").waitFor();
    await editor.locator("img").evaluate((image) => image.decode());
    await frame(staff, "teacher-compose");
    await button(staff, "发布").click();
    await button(staff, "继续编辑").click();
    assert.equal(await staff.locator("[data-trail-note]").count(), 0);
    await button(staff, "发布").click();
    await staff.getByRole("dialog").getByRole("checkbox").check();
    await button(staff, "确认发布").click();
    await staff.locator("[data-trail-note]").waitFor();
    assert.equal(await staff.locator("[data-trail-content] hr").count(), 1);
    assert.ok(
      await staff
        .locator("[data-trail-content]")
        .evaluate((el) =>
          Array.from(el.querySelectorAll("span")).some(
            (x) => x.style.fontSize === "22px" && x.style.fontWeight === "700",
          ),
        ),
    );
    await button(staff, "分享").click();
    const share = await staff.getByLabel("分享链接").inputValue();
    assert.match(share, /^https:\/\/www\.enhe-tongxin\.com\/web\/growth-trail#[a-f0-9-]{36}$/u);
    await staff.locator("[data-trail-qr]").screenshot({ path: resolve(run, "share.png") });
    await button(staff, "关闭").click();
    const route = share.slice(new URL(share).origin.length);
    await login(parent, "parent", route);
    await parent.getByRole("link", { name: /打开今日成长轨迹/u }).click();
    await parent.locator("[data-trail-note]").waitFor();
    await parent.locator("[data-trail-content] img").evaluate((image) => image.decode());
    await parent.goto(origin + "/web/parent/home");
    const published = (await inbox(parent)).locator('[data-trail-notification="publish"]');
    await published.getByText("模拟数据·星星班", { exact: true }).waitFor();
    assert.match(await published.innerText(), /2026年12月15日/);
    assert.ok(await published.locator("time").getAttribute("datetime"));
    await parent.locator("#inbox-parent-notices").waitFor();
    await published.getByRole("link").click();
    await parent.waitForURL(origin + "/web/parent/growth-trail" + new URL(share).hash);
    await parent.locator("[data-trail-content] img").evaluate((image) => image.decode());
    // Acknowledged write, failed detail refresh. The retry must not repeat the like.
    let writes = 0;
    const watchLikes = (request) => {
      if (request.url() === origin + "/api-local/growth-trail/like") writes++;
    };
    parent.on("request", watchLikes);
    await parent.route(origin + "/api-local/growth-trail/detail", (route) =>
      route.fulfill({ status: 503, json: {} }), { times: 1 });
    await button(parent, "点赞笔记").click();
    const delayed = parent.getByText(/操作已保存，暂时无法刷新/u);
    await delayed.waitFor();
    assert.match(await button(parent, "取消点赞笔记").innerText(), /已赞\s*1/u);
    await button(parent, "重新读取").click();
    await delayed.waitFor({ state: "hidden" });
    await parent.locator("[data-trail-note]").waitFor();
    assert.equal(writes, 1);
    parent.off("request", watchLikes);
    await button(parent, "取消点赞笔记").waitFor();
    await parent.getByLabel("评论内容").fill("回家也要一起照顾小苗！");
    await button(parent, "发表评论").click();
    await text(parent, "回家也要一起照顾小苗！");
    const draft = parent.getByLabel("评论内容");
    await draft.fill("模拟数据 · 还有话想说");
    parent.once("dialog", (d) => d.dismiss());
    await button(parent, "编辑").click();
    assert.equal(await draft.inputValue(), "模拟数据 · 还有话想说");
    assert.equal(await button(parent, "保存评论").count(), 0);
    parent.once("dialog", (d) => d.accept());
    await button(parent, "编辑").click();
    await parent.getByLabel("评论内容").fill("回家也要一起照顾小苗，期待明天的新发现！");
    await button(parent, "编辑").click();
    assert.equal(await draft.inputValue(), "回家也要一起照顾小苗，期待明天的新发现！");
    parent.once("dialog", (d) => d.dismiss());
    await button(parent, "回复").click();
    assert.equal(await button(parent, "保存评论").count(), 1);
    await button(parent, "保存评论").click();
    await text(parent, "回家也要一起照顾小苗，期待明天的新发现！");
    await staff.reload();
    await editor.fill("模拟数据 · 尚未保存的笔记");
    const teacherInbox = await inbox(staff);
    await text(teacherInbox, "你的笔记收到 1 个赞");
    await text(teacherInbox, "你的笔记收到 1 条评论");
    const teacherMessage = teacherInbox.locator('[data-trail-notification="comment"]');
    await teacherMessage.getByText("模拟数据·星星班", { exact: true }).waitFor();
    staff.once("dialog", (d) => d.dismiss());
    await teacherMessage.getByRole("link").click();
    assert.equal(await editor.textContent(), "模拟数据 · 尚未保存的笔记");
    staff.once("dialog", (d) => d.accept());
    await teacherMessage.getByRole("link").click();
    await teacherMessage.waitFor({ state: "hidden" });
    await staff.waitForURL(origin + "/web/staff/growth-trail" + new URL(share).hash);
    await text(staff, "回家也要一起照顾小苗，期待明天的新发现！");
    await staff.getByLabel("评论内容").fill("模拟数据 · 老师的草稿");
    staff.once("dialog", (d) => d.dismiss());
    await button(staff, "编辑笔记").click();
    assert.equal(await staff.getByLabel("评论内容").inputValue(), "模拟数据 · 老师的草稿");
    await staff.getByLabel("评论内容").fill("");
    await button(staff, "点赞评论").click();
    await button(staff, "取消点赞评论").waitFor();
    await button(staff, "回复").click();
    await staff.getByLabel("评论内容").fill("明天一起量一量小苗长高了多少。");
    await button(staff, "发送回复").click();
    await text(staff, "明天一起量一量小苗长高了多少。");
    await frame(staff, "teacher-reading");
    await parent.getByLabel("评论内容").fill("模拟数据 · 尚未发送的评论");
    const parentInbox = await inbox(parent);
    await text(parentInbox, "老师发布了新笔记");
    assert.equal(await parentInbox.locator("[data-trail-notification]").count(), 1);
    parent.once("dialog", (d) => d.dismiss());
    await parentInbox.getByRole("link").click();
    assert.equal(await parent.getByLabel("评论内容").inputValue(), "模拟数据 · 尚未发送的评论");
    parent.once("dialog", (d) => d.accept());
    await parentInbox.getByRole("link").click();
    await parentInbox.waitFor({ state: "hidden" });
    await text(parent, "明天一起量一量小苗长高了多少。");
    const admin = await page(1440);
    await login(admin, "admin");
    await admin
      .context()
      .addCookies([{ name: "student_care_campus_v2", value: f.campus, url: adminOrigin }]);
    admin.setDefaultTimeout(25000);
    await admin.goto(adminOrigin + "/admin/growth-trail");
    await admin.locator('[data-trail-role="admin"]').waitFor();
    const readyNote = admin.locator("[data-trail-note]");
    await readyNote
      .or(admin.locator('[data-trail-role="admin"] [role="alert"]'))
      .or(admin.locator('[data-trail-role="admin"] h2').filter({ hasText: "当前校区还没有" }))
      .first()
      .waitFor();
    assert.ok(await readyNote.count(), "管理员笔记不可见");
    await text(admin, "明天一起量一量小苗长高了多少。");
    await admin.locator("[data-trail-content] img").evaluate((image) => image.decode());
    assert.equal(await readyNote.locator("textarea,input").count(), 0);
    assert.deepEqual(
      await readyNote
        .locator("button")
        .evaluateAll((list) => list.map((el) => el.getAttribute("aria-label"))),
      ["查看原图"],
    );
    await button(admin, "查看原图").click();
    await admin
      .getByRole("dialog")
      .locator("img")
      .evaluate((image) => image.decode());
    await button(admin, "关闭").click();
    await frame(admin, "admin-reading");
    await button(staff, "编辑笔记").click();
    await editor.waitFor();
    await editor.press("Control+End");
    await staff.keyboard.insertText("明天继续观察。");
    await button(staff, "更新笔记").click();
    await staff.getByRole("dialog").getByRole("checkbox").check();
    await button(staff, "确认更新").click();
    await staff.locator("[data-trail-note]").waitFor();
    await parent.reload();
    await text(parent, "明天一起量一量小苗长高了多少。");
    await parent.locator("[data-trail-content]").filter({ hasText: "明天继续观察。" }).waitFor();
    await frame(parent, "parent-reading");
    const outside = await page(360);
    await login(outside, "otherParent");
    await outside.goto(origin + route);
    await outside
      .getByText(/内容已删除或不在当前班级/u)
      .first()
      .waitFor();
    assert.equal(await outside.locator("[data-trail-note]").count(), 0);
    const otherInbox = await inbox(outside);
    await text(otherInbox, "暂无成长轨迹通知。");
    assert.equal(await otherInbox.locator("[data-trail-notification]").count(), 0);
    await button(outside, "关闭站内消息").click();
    // Simulate a different campus taking over between two pages, without seeding another class.
    const pages = [];
    await outside.route(origin + "/api-local/growth-trail/feed", async (intercept) => {
      const query = intercept.request().postDataJSON();
      if (!query.inbox) return intercept.fallback();
      pages.push(query);
      const first = !query.offset;
      return intercept.fulfill({
        json: { data: {
          role: "parent",
          scope: (first ? "a" : "b").repeat(32),
          classes: [], records: [], more: first,
          notifications: Array.from({ length: first ? 10 : 1 }, () => ({
            id: randomUUID(),
            kind: "publish", count: 1, mine: false,
            className: first ? "模拟数据·原校区" : "模拟数据·新校区",
            day: "2026-12-15", at: "2026-12-15T02:30:00.000Z",
          })),
        }},
      });
    });
    const paged = await inbox(outside);
    await button(paged, "下一页通知").click();
    await paged.getByRole("alert").waitFor();
    assert.equal(await paged.locator("[data-trail-notification]").count(), 0);
    assert.deepEqual(pages.at(-1), { inbox: true, scope: "a".repeat(32), offset: 10 });
    await button(outside, "关闭站内消息").click();
    parent.once("dialog", (d) => d.accept());
    await button(parent, "删除").click();
    await parent.getByText("评论已删除", { exact: true }).waitFor();
    staff.once("dialog", (d) => d.accept());
    await button(staff, "删除笔记").click();
    await editor.waitFor();
    await parent.goto(origin + route);
    await parent
      .getByText(/内容已删除或不在当前班级/u)
      .first()
      .waitFor();
    assert.equal(await parent.locator("[data-trail-content]").count(), 0);
    await text(await inbox(parent), "暂无成长轨迹通知。");
    await button(parent, "关闭站内消息").click();
    // Only Chromium's synthetic camera and microphone are enabled. This test must never use a real device.
    await staff.bringToFront();
    await editor.fill("模拟数据 · 课堂片段");
    await editor.press("Control+End");
    await button(staff, "拍照").click();
    await button(staff, "拍照并插入").click();
    await editor.locator("img").waitFor();
    await editor.locator("img").evaluate((el) => el.decode());
    await button(staff, "录像").click();
    await button(staff, "开始录制").click();
    await button(staff, "结束并插入").waitFor();
    await staff
      .getByRole("dialog")
      .locator("video")
      .evaluate(async (el) => {
        const start = el.currentTime;
        const stopAt = Date.now() + 12000;
        while (el.currentTime - start < 4 && Date.now() < stopAt)
          await new Promise((r) => setTimeout(r, 100));
        if (el.videoWidth === 0 || el.currentTime - start < 4)
          throw new Error("模拟摄像头未连续输出视频");
      });
    await button(staff, "结束并插入").click();
    const movie = editor.locator("video");
    await movie.or(staff.locator("[data-trail-role] [role=alert]")).first().waitFor();
    assert.equal(
      await movie.count(),
      1,
      await staff
        .locator("[data-trail-role] [role=alert]")
        .first()
        .textContent({ timeout: 200 })
        .catch(() => "没有生成视频"),
    );
    const movieUrl = await movie.evaluate((el) => el.src);
    const capture = await staff.request.get(movieUrl);
    assert.equal(capture.status(), 200);
    const movieType = capture.headers()["content-type"].split(";")[0];
    const file = await capture.body();
    assert.ok(file.length > 1000 && ["video/mp4", "video/webm"].includes(movieType));
    await staff.locator('input[type=file][aria-label="添加视频"]').setInputFiles({
      name: "simulated." + movieType.slice(6),
      mimeType: movieType,
      buffer: file,
    });
    await movie.nth(1).waitFor();
    if (process.env.TRAIL_ARTIFACT_TEST === "1") {
      const { writeFile } = await import("node:fs/promises");
      await writeFile(resolve(run, "test." + movieType.slice(6)), file);
      await writeFile(resolve(run, "test.png"), Buffer.from(bytes, "base64"));
    }
    t.diagnostic("合成摄像头拍照、录像和重新上传已核对");
    await editor.press("Control+End");
    await editor.evaluate((el, data) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData(
        "text/html",
        '<b>图片之前</b><img src="data:image/png;base64,' + data + '"><em>图片之后</em>',
      );
      el.dispatchEvent(
        new ClipboardEvent("paste", { bubbles: true, clipboardData, cancelable: true }),
      );
    }, bytes);
    await editor.locator("img").nth(1).waitFor();
    await editor
      .locator("img")
      .nth(1)
      .evaluate((el) => el.decode());
    const imageOrder = await editor.evaluate((el) =>
      [...el.childNodes]
        .map((n) => (n.nodeName === "IMG" ? "[图]" : n.textContent))
        .join("")
        .replaceAll("\u200b", ""),
    );
    assert.match(imageOrder, /图片之前\[图\]图片之后/u);
    await button(staff, "发布").click();
    assert.equal(await button(staff, "确认发布").isDisabled(), true);
    await staff.getByRole("dialog").getByRole("checkbox").check();
    await button(staff, "确认发布").click();
    await staff.locator("[data-trail-note]").waitFor();
    await parent.goto(origin + "/web/parent/growth-trail");
    const playback = parent.locator("[data-trail-content] video");
    await parent.bringToFront();
    await playback.nth(1).waitFor();
    for (const movie of await playback.all()) {
      const played = await movie.evaluate(async (el) => {
        el.muted = true;
        await el.play();
        await new Promise((done) => setTimeout(done, 300));
        el.pause();
        return el.currentTime > 0 && el.videoWidth > 0;
      });
      assert.equal(played, true);
    }
    await parent
      .locator("[data-trail-content] img")
      .nth(1)
      .evaluate((el) => el.decode());
    t.diagnostic("粘贴图文顺序、媒体确认、两段家长端视频实播及粘贴图片解码通过");
    staff.once("dialog", (d) => d.accept());
    await button(staff, "删除笔记").click();
    await editor.waitFor();
    assert.equal((await parent.request.get(movieUrl)).status(), 404);
    await staff.locator('a[href="/web/staff/homework"]').first().click();
    const homework = staff.getByRole("textbox", { name: "作业内容" });
    await homework.waitFor();
    await checkPhoneEditor(homework);
    await staff.getByLabel("日期", { exact: true }).fill("2026-12-15");
    await homework.fill("模拟数据 · 阅读一篇短文");
    await button(staff, "发布").click();
    await staff.getByRole("dialog", { name: "确认发布作业？" }).waitFor();
    await parent.goto(origin + "/web/parent/homework");
    await text(parent, "还没有班级作业");
    await button(staff, "继续编辑").click();
    await button(staff, "发布").click();
    const publication = staff.waitForResponse(r =>
      r.url().endsWith("/growth-trail/publish") && r.status() === 200,
    );
    await button(staff, "确认发布").click();
    const { data: assigned } = await (await publication).json();
    assert.ok(assigned.id);
    await parent.goto(origin + "/web/parent/home");
    await parent.locator('a[href="/web/parent/homework"]:visible').first().click();
    await text(parent, "模拟数据 · 阅读一篇短文");
    const sameAssignment = parent.waitForResponse(r =>
      r.url().endsWith("/growth-trail/detail") && r.request().postDataJSON().id === assigned.id,
    );
    await parent.getByRole("button", { name: /阅读一篇短文/u }).click();
    const { data: opened } = await (await sameAssignment).json();
    assert.equal(opened.id, assigned.id);
    assert.equal(opened.day, "2026-12-15");
    const body = parent.locator("[data-trail-note]");
    await body.getByText("模拟数据 · 阅读一篇短文").waitFor();
    assert.equal(await body.getByRole("button", { name: /分享|评论|点赞|编辑作业|删除作业/u }).count(), 0);
    await frame(parent, "parent-homework-mobile");
    await outside.goto(origin + "/web/parent/homework#" + assigned.id);
    await outside.getByText(/内容已删除或不在当前班级/u).first().waitFor();
    assert.equal(await outside.locator("[data-trail-note]").count(), 0);
    await parent.goto(origin + "/web/parent/growth-trail");
    await text(parent, "还没有班级笔记");
    await button(staff, "编辑作业").click();
    await homework.fill("模拟数据 · 订正阅读练习");
    await button(staff, "更新作业").click();
    await button(staff, "确认更新").click();
    await staff.locator("[data-trail-note]").getByText("模拟数据 · 订正阅读练习").waitFor();
    await parent.goto(origin + "/web/parent/homework");
    await text(parent, "模拟数据 · 订正阅读练习");
    staff.once("dialog", d => d.accept());
    await button(staff, "删除作业").click();
    await homework.waitFor();
    await parent.reload();
    await text(parent, "还没有班级作业");
    t.diagnostic("作业二次确认、家长读回同一条作业、越权拒绝、编辑和撤回已通过");
    async function parentSelects(container) {
      const controls = container.locator("select:visible:enabled");
      assert.ok(await controls.count());
      for (const field of await controls.all()) {
        await field.focus();
        await field.press("Alt+/");
        await parent.evaluate(
          () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
        );
        assert.equal(
          await parent.locator("option[value=__manage], .choice-tools-trigger, dialog.choice-tools[open]").count(),
          0,
        );
      }
    }
    async function captureParentForm(name) {
      const current = parent.viewportSize();
      await parent.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      const height = await parent.evaluate(() => document.documentElement.scrollHeight);
      await parent.setViewportSize({ width: current.width, height: height + 90 });
      try {
        await parent.evaluate(() =>
          window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }),
        );
        const spacing = await parent.evaluate(() => {
          const messages = document.querySelectorAll(".website-inbox-trigger");
          const button = messages[0];
          const trigger = button.getBoundingClientRect();
          const footer = document.querySelector(".site-footer");
          const panel = document
            .querySelector("form[data-leave-form],select[name=studentId]")
            .getBoundingClientRect();
          const links = [...footer.querySelectorAll("a")].filter(link => link.getClientRects().length);
          return {
            header: messages.length === 1 && !!button.closest(".site-header")
              && window.getComputedStyle(button).position === "static"
              && trigger.width >= 44 && trigger.height >= 44,
            ordered: panel.top >= trigger.bottom && footer.getBoundingClientRect().top >= panel.bottom,
            clickable: links.length > 0 && links.every(link => {
              const box = link.getBoundingClientRect();
              return link.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
            }),
          };
        });
        assert.deepEqual(spacing, { header: true, ordered: true, clickable: true }, "站内消息不能遮挡家长表单和页脚链接");
        assert.ok(
          await parent
            .locator(".skip-link")
            .evaluate((skip) => skip.getBoundingClientRect().bottom <= 0),
        );
        await parent.screenshot({ path: resolve(run, name + ".png"), animations: "disabled" });
      } finally {
        await parent.setViewportSize(current);
        await parent.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      }
    }
    await parent.goto(origin + "/web/parent/monthly");
    const monthly = parent.locator('select[name="studentId"]');
    await monthly.waitFor();
    assert.equal(
      (await monthly.locator("option:checked").innerText()).trim(),
      "虚构联动学生 · 虚构一班",
    );
    await text(parent, "这个孩子当前没有已发布的月报。");
    await parentSelects(parent);
    await monthly.blur();
    await captureParentForm("parent-monthly");
    await parent.goto(origin + "/web/parent/leave");
    const form = parent.locator("form[data-leave-form]");
    const note = form.locator("textarea[name=reasonNote]");
    await note.waitFor();
    await parentSelects(form);
    await note.fill("模拟数据，家庭计划调整。");
    await form.locator("[name=period]").selectOption("timed");
    assert.equal(await note.inputValue(), "模拟数据，家庭计划调整。");
    await form.locator("[name=period]").selectOption("day");
    for (const name of ["startDate", "endDate"])
      await form.locator("[name=" + name + "]").fill("2026-12-23");
    assert.equal(
      await parent.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      true,
    );
    await note.focus();
    await note.blur();
    await captureParentForm("parent-leave");
    await form.locator("button[type=submit]").click();
    await parent
      .locator('[data-leave-status="SUBMITTED"]')
      .getByText("模拟数据，家庭计划调整。")
      .waitFor();
    assert.equal(await note.inputValue(), "");
    await staff.goto(origin + "/web/staff/leave");
    await staff
      .locator('[data-leave-status="SUBMITTED"]')
      .getByText("模拟数据，家庭计划调整。")
      .waitFor();
    await staff.locator('[data-leave-action="return"]').click();
    await staff
      .locator('[data-leave-status="RETURNED"], [data-leave-state="READY"] [data-leave-refresh]')
      .first()
      .waitFor();
    await parent.locator("[data-leave-refresh]").click();
    await parent.locator('[data-leave-action="edit"]').click();
    assert.equal(await note.inputValue(), "模拟数据，家庭计划调整。");
    await note.fill("模拟数据，已更新的安排。");
    await form.locator("button[type=submit]").click();
    await parent
      .locator('[data-leave-status="SUBMITTED"]')
      .getByText("模拟数据，已更新的安排。")
      .waitFor();
    await staff.locator("[data-leave-refresh]").click();
    await staff
      .locator('[data-leave-status="SUBMITTED"]')
      .getByText("模拟数据，已更新的安排。")
      .waitFor();
    await staff.locator('[data-leave-action="confirm"]').click();
    await staff.locator('[data-leave-state="READY"] [data-leave-refresh]').waitFor();
    await parent.locator("[data-leave-refresh]").click();
    await parent
      .locator('[data-leave-status="CONFIRMED"]')
      .getByText("模拟数据，已更新的安排。")
      .waitFor();
    await parent.locator('[data-leave-action="acknowledge"]').click();
    await parent.locator('[data-leave-acknowledged="true"]').waitFor();
    t.diagnostic(
      "姓名与班级、无月报、家长原生选择器、事由提交、教师退回、修改重提、确认与知悉已核对",
    );
    // Check every route's shared layout including fields inserted later by overlay dialogs.
    async function testDropdown(p, container) {
      return p.evaluateHandle((selector) => {
        const field = document.createElement("select");
        field.setAttribute("aria-label", "模拟选项");
        field.append(new Option("模拟选项", "test"));
        (document.querySelector(selector) ?? document.body).append(field);
        return field;
      }, container);
    }
    // Teacher-only choices are scoped to report fields. Verify the actual control.
    await staff.goto(origin + "/web/staff/daily");
    const staffControl = staff.locator('[data-staff-daily-form] select[name="activity"]:enabled');
    await staffControl.waitFor();
    const previousChoice = await staffControl.inputValue();
    await staffControl.selectOption({ label: "自定义选项…" });
    await staff.locator("dialog.choice-tools[open]").getByLabel("新选项").waitFor();
    await staff.keyboard.press("Escape");
    await staff.locator("dialog.choice-tools[open]").waitFor({ state: "detached" });
    assert.equal(await staffControl.inputValue(), previousChoice);
    for (const [retired, destination] of [["reviews", "home"], ["practice", "learning"]]) {
      const response = await parent.goto(origin + "/web/parent/" + retired);
      assert.equal(response?.status(), 200);
      await parent.waitForURL(origin + "/web/parent/" + destination);
    }
    const parentPaths = [
      "home",
      "binding",
      "learning",
      "leave",
      "monthly",
      "fees",
      "homework",
      "pickup",
      "growth-trail",
    ].map((x) => "/web/parent/" + x);
    parentPaths.push("/web/account", "/web/usage-guide");
    let observed = 0;
    for (const path of parentPaths) {
      const response = await parent.goto(origin + path);
      const current = new URL(parent.url()).pathname;
      const status = response?.status();
      t.diagnostic(
        "家长选择器核对 " + path + " " + status + (current !== path ? " → " + current : ""),
      );
      assert.equal(status, 200, path);
      assert.equal(current, path, "应在原页面检查，不能用重定向后的页面代替");
      const workspace = parent.locator("[data-workspace-role=parent]").first();
      await workspace.waitFor({ state: "attached" });
      await parent.waitForLoadState("networkidle");
      const actual = parent.locator("select:visible:enabled");
      const count = await actual.count();
      t.diagnostic("原生下拉框 " + path + " " + count);
      if (count) {
        await parentSelects(parent);
        observed += count;
      }
      for (const selector of ["[data-workspace-role=parent]", "body"]) {
        const select = await testDropdown(parent, selector);
        await select.asElement().focus();
        await select.asElement().press("Alt+/");
        await parent.evaluate(
          () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
        );
        assert.equal(
          await parent.locator("option[value=__manage], .choice-tools-trigger, dialog.choice-tools[open]").count(),
          0,
          path,
        );
        await select.evaluate((el) => el.remove());
      }
    }
    t.diagnostic(
      "家长网页 " +
        parentPaths.length +
        " 页，实际可操作下拉框 " +
        observed +
        " 个，另测每页动态表单、弹窗和快捷键，老师的选项功能保留。",
    );
    assert.deepEqual(issues, []);
  },
);
