import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { browserApiModuleUrl, resolveLocalTestDatabase } from "./helpers/release-browser-paths.mjs";
const execute = promisify(execFile);

const root = fileURLToPath(new URL("../..", import.meta.url));
const config = resolveLocalTestDatabase();
const testBatches = new Map([["56446", "a1646"], ["56448", "a1648"], ["56449", "a1649"], ["56450", "a1650"], ["56451", "a1651"], ["56452", "a1652"]]);
const batch = testBatches.get(config.port);
assert.ok(batch, "A dedicated, loopback-only website acceptance database is required.");
assert.equal(config.username, batch + "_web_e2e");

const apiRequire = createRequire(resolve(root, "apps/api/package.json"));
const { chromium } = createRequire(resolve(root, "apps/admin-web/package.json"))("playwright");
const { PrismaPg } = apiRequire("@prisma/adapter-pg");
const { PrismaClient } = await import(browserApiModuleUrl(root, "generated/prisma/client.js"));
const { createApiApp } = await import(browserApiModuleUrl(root, "nest/api-app.js"));
const { resolvePublicCampusScope } = await import(browserApiModuleUrl(root, "nest/public-campus-scope.js"));
const { PrismaWebContactOperations } = await import(browserApiModuleUrl(root, "nest/web-contact.module.js"));

async function startTestSite(t, app, apiOrigin) {
  const probe = createServer();
  await new Promise((ok, fail) => probe.listen(0, "127.0.0.1", ok).once("error", fail));
  const port = probe.address().port;
  await new Promise((ok) => probe.close(ok));
  const appRoot = resolve(root, "apps", app);
  const admin = app === "admin-web";
  const origin = "http://127.0.0.1:" + port;
  const child = spawn(process.execPath, [
    resolve(appRoot, "node_modules/next/dist/bin/next"),
    admin ? "dev" : "start",
    ...(admin ? ["--webpack"] : []),
    "--hostname", "127.0.0.1", "--port", String(port),
  ], {
    cwd: appRoot,
    env: {
      ...process.env,
      NODE_ENV: admin ? "development" : "production",
      TASK20_NEXT_DIST_DIR: ".next-rc-" + batch + (admin ? "-admin-web-contact-dev" : "-user-web"),
      TASK20_NEXT_TSCONFIG: "../../artifacts/rc-" + batch + "/run/" + app + ".next.tsconfig.json",
      TASK20_ADMIN_NEXT_TSCONFIG: "../../artifacts/rc-" + batch + "/run/admin-web.next.tsconfig.json",
      USER_WEB_LOCAL_PREVIEW: "true",
      USER_WEB_LOCAL_NEST_API: apiOrigin,
      ADMIN_WEB_LOCAL_NEST_API: apiOrigin,
      USER_WEB_NEST_API_BASE_URL: "",
      ADMIN_WEB_NEST_API_BASE_URL: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  const childClosed = new Promise((ok) => child.once("close", ok));
  let bytes = 0;
  child.stdout.on("data", (data) => { bytes += data.length; });
  child.stderr.on("data", (data) => { bytes += data.length; });
  t.after(async () => {
    if (child.exitCode !== null) return;
    if (process.platform === "win32") {
      try {
        await execute("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true });
      } catch (error) {
        // Windows can report 255 when a descendant exits during tree shutdown.
        const closed = await Promise.race([childClosed.then(() => true), delay(5_000).then(() => false)]);
        if (error.code !== 255 || !closed) throw error;
        const stopped = createServer();
        await new Promise((ok, fail) => stopped.listen(port, "127.0.0.1", ok).once("error", fail));
        await new Promise((ok) => stopped.close(ok));
      }
    } else {
      child.kill();
    }
    await childClosed;
  });
  for (let count = 0; count < 120 && child.exitCode === null; count += 1) {
    try {
      const response = await fetch(origin + (admin ? "/admin/login" : "/"), { signal: AbortSignal.timeout(1500) });
      if (response.ok) {
        await response.body?.cancel();
        return origin;
      }
      await response.body?.cancel();
    } catch {
      // Wait for the local candidate's listener.
    }
    await delay(200);
  }
  throw new Error(app + " local test app did not become ready (output bytes=" + bytes + ")");
}

test("a visitor submission reaches the authorized administrator and is isolated by role and campus", { timeout: 120_000 }, async (t) => {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: config.href }) });
  t.after(() => prisma.$disconnect());
  const tenantId = randomUUID();
  const campusId = randomUUID();
  const otherCampus = randomUUID();
  const actorId = randomUUID();
  const publicRef = "synthetic-a1646-visitor";
  await prisma.tenant.create({
    data: { id: tenantId, name: "合成网站机构", slug: "synthetic-a1646-visitor", status: "ACTIVE" },
  });
  await prisma.campus.createMany({
    data: [
      { id: campusId, tenantId, name: "合成公开校区", status: "ACTIVE", publicProfileRef: publicRef },
      { id: otherCampus, tenantId, name: "合成第二校区", status: "ACTIVE" },
    ],
  });

  const ownerToken = "synthetic-admin-a1646-" + randomUUID().replaceAll("-", "");
  const otherToken = "synthetic-other-a1646-" + randomUUID().replaceAll("-", "");
  const parentToken = "synthetic-parent-a1646-" + randomUUID().replaceAll("-", "");
  const operations = new PrismaWebContactOperations(prisma);
  const api = await createApiApp({
    webContactOperations: operations,
    getPublicMealScope: (request) => resolvePublicCampusScope(prisma, request),
    getTrustedAuthResult: (request) => {
      const token = request.headers.authorization?.substring(7);
      if (![ownerToken, otherToken, parentToken].includes(token)) return undefined;
      return {
        trusted: true,
        session: { trusted: true, status: "ACTIVE", actor_id: actorId, expires_at: "2099-01-01T00:00:00.000Z" },
        identity: { actor_id: actorId, display_name: "合成网站账号" },
        memberships: [{
          tenant_id: tenantId, campus_ids: [token === otherToken ? otherCampus : campusId],
          status: "ACTIVE", capabilities: token === parentToken
            ? ["identity:read", "binding:apply"]
            : ["identity:read", "memberships:manage"],
        }],
      };
    },
  });
  t.after(() => api.close());
  await api.listen(0, "127.0.0.1");
  const apiOrigin = "http://127.0.0.1:" + api.getHttpServer().address().port;
  process.env.PUBLIC_CAMPUS_REF = publicRef;
  process.env.PUBLIC_API_BASE_URL = apiOrigin;
  const [baseUrl, adminBaseUrl] = await Promise.all([startTestSite(t, "user-web", apiOrigin), startTestSite(t, "admin-web", apiOrigin)]);
  const browser = await chromium.launch({ headless: true, executablePath: process.env.USER_WEB_BROWSER });
  t.after(() => browser.close());
  const context = await browser.newContext();
  const page = await context.newPage();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(baseUrl + "/");
  assert.equal(new URL(page.url()).pathname, "/");
  await page.getByRole("link", { name: "进入学园", exact: true }).click();
  await page.waitForURL(baseUrl + "/home");
  const home = page.getByRole("main");
  await home.getByRole("heading", { name: "同芯学园动态", exact: true }).waitFor();
  await page.getByRole("button", { name: "打开主导航" }).click();
  assert.deepEqual(await page.locator("#site-navigation a").allTextContents(),
    ["首页", "学园介绍", "服务方向", "联系我们", "账号登录"]);
  await page.getByRole("link", { name: "学园介绍", exact: true }).click();
  const breadcrumb = page.getByRole("navigation", { name: "当前位置" });
  assert.equal(await breadcrumb.locator('[aria-current="page"]').textContent(), "学园介绍");
  await breadcrumb.getByRole("link", { name: "首页" }).click();
  await page.waitForURL(baseUrl + "/home");
  const icon = await context.request.get(baseUrl + "/icon.png");
  assert.equal(icon.status(), 200);
  assert.equal(icon.headers()["content-type"], "image/png");

  const submission = { request_id: randomUUID(), contact_name: "合成重复核验", phone: "19800000000", topic: null, consent: true };
  const scope = { tenantId, campusId };
  assert.deepEqual(await Promise.all([operations.submit(scope, submission), operations.submit(scope, submission)]),
    ["ACCEPTED", "ACCEPTED"]);
  assert.equal(await operations.submit(scope, { ...submission, contact_name: "合成冲突" }), "CONFLICT");
  assert.equal((await operations.list([scope])).length, 1);
  for (let count = 0; count < 3; count += 1)
    assert.equal(await operations.submit(scope, { ...submission, request_id: randomUUID() }), "ACCEPTED");
  assert.equal(await operations.submit(scope, { ...submission, request_id: randomUUID() }), "LIMITED");

  await page.goto(baseUrl + "/web/visitor/contact");
  await page.getByRole("heading", { name: "想进一步了解同芯？", exact: true }).waitFor();
  const form = page.locator("[data-contact-intent-form]");
  assert.deepEqual(await form.getByLabel("想了解的方向（选填）").locator("option").allTextContents(),
    ["请选择", "课后托管", "教师团队", "一日流程", "费用咨询", "管理形式", "教育形式", "其他"]);

  await form.getByLabel("联系人", { exact: true }).fill("合成移动端联系");
  await form.getByLabel("手机号码").fill("19900000000");
  await form.getByLabel("想了解的方向（选填）").selectOption("care");
  await form.getByRole("checkbox").check();
  await form.getByRole("button", { name: "提交", exact: true }).click();
  await form.getByRole("status").filter({ hasText: "已提交。" }).waitFor();
  assert.equal(await form.getByLabel("联系人", { exact: true }).inputValue(), "");
  assert.equal(await page.evaluate(() => sessionStorage.length + localStorage.length), 0);

  for (const [index, topic] of ["fees", "manage", "educate", "other"].entries()) {
    await form.getByLabel("联系人", { exact: true }).fill("合成新增方向" + index);
    await form.getByLabel("手机号码").fill("1990000000" + (index + 1));
    await form.getByLabel("想了解的方向（选填）").selectOption(topic);
    await form.getByRole("checkbox").check();
    const sent = page.waitForResponse(response =>
      response.url().endsWith("/api-local/public/contact-requests") && response.request().method() === "POST");
    await form.getByRole("button", { name: "提交", exact: true }).click();
    assert.equal((await sent).status(), 201, topic);
    await form.getByRole("status").filter({ hasText: "已提交。" }).waitFor();
    const record = (await operations.list([scope])).find(message => message.contact_name === "合成新增方向" + index);
    assert.equal(record?.topic, topic);
  }

  const guestInbox = await context.request.get(adminBaseUrl + "/api/admin/contact-inbox");
  assert.equal(guestInbox.status(), 401);
  await context.addCookies([{ name: "student_care_admin_session", value: ownerToken, url: adminBaseUrl }]);
  await page.goto(adminBaseUrl + "/admin/institution");
  const trigger = page.getByRole("button", { name: "站内信息", exact: true });
  await trigger.click();
  const inbox = page.getByRole("dialog", { name: "站内信息" });
  await inbox.getByText("合成移动端联系", { exact: true }).waitFor();
  for (const [index, label] of ["费用咨询", "管理形式", "教育形式", "其他"].entries()) {
    const message = inbox.getByText("合成新增方向" + index, { exact: true }).locator("..");
    await message.waitFor();
    assert.match(await message.innerText(), new RegExp(label), "管理员应看到新增咨询方向");
  }

  assert.equal(await inbox.getByRole("link", { name: "19900000000", exact: true }).getAttribute("href"),
    "tel:19900000000");
  assert.equal(await inbox.evaluate((dialog) => dialog.getBoundingClientRect().right <= innerWidth), true);
  await page.keyboard.press("Escape");
  await inbox.waitFor({ state: "hidden" });
  assert.equal(await trigger.evaluate((button) => button === document.activeElement), true);

  for (const [token, expected] of [[otherToken, 200], [parentToken, 403]]) {
    await context.addCookies([{ name: "student_care_admin_session", value: token, url: adminBaseUrl }]);
    const response = await context.request.get(adminBaseUrl + "/api/admin/contact-inbox");
    assert.equal(response.status(), expected);
    const body = await response.json();
    if (expected === 200) assert.deepEqual(body.data.messages, []);
    else assert.equal(body.data, undefined);
  }
});
