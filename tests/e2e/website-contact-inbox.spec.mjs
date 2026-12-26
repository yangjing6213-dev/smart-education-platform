/* global document, sessionStorage, localStorage, innerWidth */
import assert from "node:assert/strict";
import process from "node:process";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath, URL } from "node:url";
import test from "node:test";
import { browserApiModuleUrl, resolveLocalTestDatabase, resolveReleaseBrowserPaths } from "./helpers/release-browser-paths.mjs";
import { localProductionSite } from "./helpers/organization-licensing-site.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const config = resolveLocalTestDatabase();
const builds = process.env.TASK20_BROWSER_ARTIFACT_ROOT ? resolveReleaseBrowserPaths(root) : undefined;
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
const { PrismaCampusIntroductionsService } = await import(
  browserApiModuleUrl(root, "modules/campus-content/prisma-campus-introductions.service.js"),
);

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
      { id: campusId, tenantId, name: "四小校区", status: "ACTIVE", publicProfileRef: publicRef },
      { id: randomUUID(), tenantId, name: "滨海校区", status: "ACTIVE" },
      { id: randomUUID(), tenantId, name: "后港校区", status: "INACTIVE" },
      { id: otherCampus, tenantId, name: "合成第二校区", status: "ACTIVE" },
    ],
  });

  const ownerToken = "synthetic-admin-a1646-" + randomUUID().replaceAll("-", "");
  const otherToken = "synthetic-other-a1646-" + randomUUID().replaceAll("-", "");
  const parentToken = "synthetic-parent-a1646-" + randomUUID().replaceAll("-", "");
  const operations = new PrismaWebContactOperations(prisma, tenantId);
  const introductions = new PrismaCampusIntroductionsService(prisma, tenantId);
  const scope = { tenantId, campusId };
  const api = await createApiApp({
    webContactOperations: operations,
    campusContentOperations: { introductions },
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
  // Exercise the real public campus list and matching submission rules.
  // Authenticated identity, contact submission, listing and changes use the Nest routes.
  const organization = { id: tenantId, slug: "synthetic-a1646-visitor", name: "合成网站机构", publicRef };
  api.use((request, response, next) => {
    if (request.method !== "GET") return next();
    if (request.url === "/licensing/public-entry")
      return response.json({ data: { ...organization, available: true, brand: {} } });
    if (!["/licensing/context", "/licensing/status"].includes(request.url)) return next();
    if (request.headers.authorization !== "Bearer " + ownerToken) return response.sendStatus(401);
    if (request.url === "/licensing/context")
      return response.json({ data: { owner: false, selectedId: tenantId,
        organizations: [{ ...organization, role: "INSTITUTION_ADMIN" }] } });
    if (request.headers["x-organization-selection"] !== tenantId) return response.sendStatus(403);
    return response.json({ data: { organizationId: tenantId, name: organization.name, status: "ACTIVE", brand: {} } });
  });
  await api.listen(0, "127.0.0.1");
  const apiOrigin = "http://127.0.0.1:" + api.getHttpServer().address().port;
  const choiceUrl = apiOrigin + "/public/content/contact-campuses?public_ref=" + publicRef;
  assert.equal((await fetch(choiceUrl + "-unknown")).status, 403);
  assert.equal((await fetch(choiceUrl, { headers: { "x-tenant-id": tenantId } })).status, 400);
  assert.deepEqual(await (await fetch(choiceUrl)).json(), { data: [], contactNames: ["四小校区", "滨海校区"] });
  const original = await fetch(apiOrigin + "/public/content/introductions?public_ref=" + publicRef);
  assert.deepEqual(await original.json(), { data: [] }, "The original endpoint must not disclose names or unpublished material.");
  const baseUrl = await localProductionSite(t, apiOrigin, publicRef, {
    distDirs: builds ? { user: builds.userDistDirectory, admin: builds.adminDistDirectory } : { user: ".next-rc-" + batch + "-user-web", admin: ".next-rc-" + batch + "-admin-web" },
  });
  const adminBaseUrl = baseUrl;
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
    ["首页", "学园介绍", "专业服务", "联系我们", "账号登录"]);
  await page.locator("#site-navigation").getByRole("link", { name: "学园介绍", exact: true }).click();
  const breadcrumb = page.getByRole("navigation", { name: "当前位置" });
  assert.equal(await breadcrumb.locator('[aria-current="page"]').textContent(), "学园介绍");
  await breadcrumb.getByRole("link", { name: "首页" }).click();
  await page.waitForURL(baseUrl + "/home");
  const icon = await context.request.get(baseUrl + "/icon.png");
  assert.equal(icon.status(), 200);
  assert.equal(icon.headers()["content-type"], "image/png");

  const submission = { request_id: randomUUID(), contact_name: "合成重复核验", phone: "19800000000", topic: null, consent: true };
  assert.deepEqual(await Promise.all([operations.submit(scope, submission), operations.submit(scope, submission)]),
    ["ACCEPTED", "ACCEPTED"]);
  assert.equal(await operations.submit(scope, { ...submission, contact_name: "合成冲突" }), "CONFLICT");
  assert.equal((await operations.list([scope])).length, 1);
  for (let count = 0; count < 3; count += 1)
    assert.equal(await operations.submit(scope, { ...submission, request_id: randomUUID() }), "ACCEPTED");
  assert.equal(await operations.submit(scope, { ...submission, request_id: randomUUID() }), "LIMITED");

  assert.equal(await home.locator(".campus-choice, .banner-home a").count(), 0);
  await page.getByRole("button", { name: "打开主导航" }).click();
  await page.locator("#site-navigation").getByRole("link", { name: "专业服务", exact: true }).click();
  await page.waitForURL(baseUrl + "/web/visitor/day-flow");
  const services = page.getByRole("main");
  const campus = services.locator(".campus-choice select");
  await campus.waitFor();
  assert.equal(await campus.getAttribute("disabled"), null);
  const choices = ["还不确定", "四小校区", "滨海校区"];
  assert.deepEqual(await campus.locator("option").allTextContents(), choices);
  assert.equal(await services.locator(".campus-introduction-card").count(), 0);
  const unrelated = randomUUID();
  assert.deepEqual(await new PrismaCampusIntroductionsService(prisma, unrelated).contactNames(scope), []);
  assert.equal(await new PrismaWebContactOperations(prisma, unrelated).submit(scope, {
    ...submission, request_id: randomUUID(), phone: "19800000001", campus_preference: "四小校区",
  }), "CONFLICT");
  for (const name of ["合成第二校区", "后港校区"]) assert.equal(await operations.submit(scope, {
    ...submission, request_id: randomUUID(), phone: "19800000001", campus_preference: name,
  }), "CONFLICT");
  assert.equal(await operations.submit(scope, {
    ...submission, request_id: randomUUID(), phone: "19800000001", campus_preference: "四小校区",
  }), "ACCEPTED");

  const membershipId = randomUUID();
  const asset = randomUUID();
  await prisma.user.create({ data: { id: actorId, status: "ACTIVE" } });
  await prisma.membership.create({
    data: { id: membershipId, tenantId, userId: actorId, role: "INSTITUTION_ADMIN", status: "ACTIVE" },
  });
  await prisma.membershipCampus.create({ data: { tenantId, campusId, membershipId } });
  // An expired synthetic photo keeps the published introduction text-only.
  await prisma.$executeRaw`INSERT INTO campus_media_assets
    (tenant_id,campus_id,id,title,mime,size_bytes,checksum,encrypted_payload,uploaded_by_membership_id,
     state,confirmed_by_membership_id,confirmed_at,public_approved,expires_on)
    VALUES(${tenantId}::uuid,${campusId}::uuid,${asset}::uuid,'模拟素材','image/png',1,repeat('a',64),
      decode('01'||repeat('00',29),'hex'),${membershipId}::uuid,'AVAILABLE',${membershipId}::uuid,now(),true,CURRENT_DATE-1)`;
  await prisma.$executeRaw`INSERT INTO campus_introduction_revisions
    (tenant_id,campus_id,version,action,description,photo_asset_id,actor_membership_id)
    VALUES(${tenantId}::uuid,${campusId}::uuid,1,'PUBLISH','模拟校区介绍',${asset}::uuid,${membershipId}::uuid)`;
  await page.reload();
  await campus.waitFor();
  assert.ok((await campus.locator("option").allTextContents()).includes("四小校区"),
    "The newly published campus should be selectable.");
  assert.deepEqual(await campus.locator("option").allTextContents(), choices);
  assert.deepEqual(await services.locator(".campus-introduction-card p").allTextContents(), ["模拟校区介绍"]);
  assert.equal(await services.locator(".campus-introduction-card img").count(), 0);
  await campus.selectOption({ label: "滨海校区" });
  t.diagnostic("Visitor navigation, deduplication, rate limit and public campus selection verified.");
  await services.locator(".campus-choice").getByRole("link", { name: "预约咨询" }).click();
  await page.getByRole("heading", { name: "想进一步了解同芯？", exact: true }).waitFor();
  const form = page.locator("[data-contact-intent-form]");
  await page.waitForFunction(() => document.querySelector("[name=contactCampus]")?.value === "滨海校区");
  assert.deepEqual(await form.locator("[name=contactCampus] option").allTextContents(), choices);
  assert.deepEqual(await form.getByLabel("想了解的方向（选填）").locator("option").allTextContents(),
    ["请选择", "课后托管", "教师团队", "一日流程", "费用咨询", "管理形式", "教育形式", "其他"]);

  await form.getByLabel("联系人", { exact: true }).fill("合成移动端联系");
  await form.getByLabel("手机号码").fill("19900000000");
  await form.getByLabel("想了解的方向（选填）").selectOption("care");
  await form.getByRole("checkbox").check();
  await form.getByRole("button", { name: "请老师回电", exact: true }).click();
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
    await form.getByRole("button", { name: "请老师回电", exact: true }).click();
    assert.equal((await sent).status(), 201, topic);
    await form.getByRole("status").filter({ hasText: "已提交。" }).waitFor();
    const record = (await operations.list([scope])).find(message => message.contact_name === "合成新增方向" + index);
    assert.equal(record?.topic, topic);
  }

  const guestInbox = await context.request.get(adminBaseUrl + "/api/admin/contact-inbox");
  assert.equal(guestInbox.status(), 401);
  t.diagnostic("One selected-campus inquiry, four additional topic submissions and anonymous denial verified.");
  await context.addCookies([
    { name: "student_care_session", value: ownerToken, url: adminBaseUrl, httpOnly: true },
    { name: "student_care_org", value: tenantId, url: adminBaseUrl, httpOnly: true },
  ]);
  await page.goto(adminBaseUrl + "/admin/institution");
  assert.equal(new URL(page.url()).pathname, "/admin/institution");
  const trigger = page.getByRole("button", { name: "站内消息", exact: true });
  await trigger.click();
  const inbox = page.getByRole("dialog", { name: "站内消息" });
  await inbox.getByText("合成移动端联系", { exact: true }).waitFor();
  const item = inbox.getByRole("listitem").filter({ hasText: "合成移动端联系" });
  await item.getByText(/意向校区 滨海校区/).waitFor();
  await item.getByRole("button", { name: "认领", exact: true }).click();
  await item.getByRole("button", { name: "标记已联系", exact: true }).click();
  await item.getByText(/已联系.*由我跟进/).waitFor();
  const updated = (await operations.list([scope], actorId)).find(row => row.contact_name === "合成移动端联系");
  assert.equal(updated?.status, "CONTACTED");
  assert.equal(updated.owner, "SELF");
  assert.equal(updated.version, 3);
  t.diagnostic("Administrator claim and contact actions confirmed by a separate database read.");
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
    await context.addCookies([{ name: "student_care_session", value: token, url: adminBaseUrl, httpOnly: true }]);
    const response = await context.request.get(adminBaseUrl + "/api/admin/contact-inbox");
    assert.equal(response.status(), expected);
    const body = await response.json();
    if (expected === 200) assert.deepEqual(body.data.messages, []);
    else assert.equal(body.data, undefined);
    const forbidden = await context.request.post(adminBaseUrl + "/api/admin/contact-inbox", {
      headers: { origin: adminBaseUrl },
      data: { key: updated.key, version: updated.version, action: "CLOSED" },
    });
    assert.equal(forbidden.status(), expected === 200 ? 409 : 403);
  }
  assert.equal((await operations.list([scope], actorId)).find(row => row.key === updated.key)?.status, "CONTACTED");
  t.diagnostic("Other-campus and parent accounts denied access to the inquiry and its updates.");
});
