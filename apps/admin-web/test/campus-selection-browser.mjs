/* global console, document, window, process, URL */
import assert from "node:assert/strict";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { chromium, request } from "playwright";

const root = resolve(import.meta.dirname, "../../..");
const run = process.env.CAMPUS_TEST_RUN ?? resolve(root, "artifacts/rc-a1652/run/campus-switch-fix");
const fixture = JSON.parse(await readFile(process.env.CAMPUS_FIX_MANIFEST ?? resolve(run, "fixture.json"), "utf8"));
assert.equal(fixture.databasePort, 56542);
const credentials = JSON.parse(await readFile(fixture.credentialsRef, "utf8"));
const origin = fixture.origin, checks = [], statuses = [], contexts = [], secrets = [];
const createdAccounts = [];
const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" });
let phase = "login";
async function login(role) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  contexts.push(context);
  await context.route("**/*", (route) => {
    const u = new URL(route.request().url());
    return ["http:", "https:"].includes(u.protocol) && !["127.0.0.1", "localhost"].includes(u.hostname) ? route.abort() : route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.goto(origin + "/web/login");
  await page.getByLabel("受邀账号", { exact: true }).fill(credentials.accounts[role].username);
  await page.getByLabel("密码", { exact: true }).fill(credentials.accounts[role].password);
  await page.locator("[data-invite-submit]").click();
  await page.locator("[data-invite-state=READY]").waitFor();
  return page;
}
async function ready(page) {
  await page.getByText("账号列表已加载。账号范围由登录身份和机构成员关系确定。", { exact: true }).waitFor();
  await page.getByLabel("所属校区", { exact: true }).isEnabled();
}
async function choose(page, selector, id) {
  const prior = await page.locator(selector).evaluate(el => el.value);
  if (prior === id) return;
  await Promise.all([page.waitForEvent("load"), page.locator(selector).selectOption(id)]);
}
async function read(page, path) {
  const r = await page.request.get(origin + path);
  assert.equal(r.status(), 200, path);
  return (await r.json()).data;
}
try {
  const page = await login("admin");
  await page.goto(origin + "/admin/accounts"); await ready(page);
  phase = "five-campus-account-lists";
  for (const [index, campus] of fixture.campuses.entries()) {
    await choose(page, "#managed-account-campus", campus.id); await ready(page);
    const options = await page.locator("#managed-account-campus option").evaluateAll(els => els.filter(e => e.value).map(e => e.textContent));
    assert.deepEqual(options, fixture.campuses.map(c => c.name));
    assert.equal(await page.locator(".admin-workspace-bar [aria-label='当前校区']").inputValue(), campus.id);
    const directory = await read(page, "/api/admin/directory");
    assert.equal(directory.campus.id, campus.id);
    assert.deepEqual(directory.classes.map(c => c.name), [campus.classRef]);
    assert.deepEqual(directory.students.map(s => s.id), [campus.studentId]);
    const role = ["STAFF", "GUARDIAN", "INSTITUTION_ADMIN", "STAFF", "GUARDIAN"][index];
    await page.getByLabel("角色", { exact: true }).selectOption(role);
    const username = "synthetic.created." + randomBytes(4).toString("hex"), password = "Syn" + randomBytes(12).toString("hex") + "1";
    secrets.push(password);
    await page.getByLabel("登录用户名", { exact: true }).fill(username);
    await page.getByLabel("显示姓名", { exact: true }).fill("虚构" + campus.name + "新账号");
    await page.getByLabel("初始密码", { exact: true }).fill(password);
    if (role === "STAFF") await page.locator("#managed-account-staff-start").fill("2026-12-01");
    if (role === "GUARDIAN") {
      assert.equal(await page.getByLabel("绑定学生", { exact: true }).locator("option").count(), 2);
      await page.getByLabel("绑定学生", { exact: true }).selectOption(campus.studentId);
      await page.getByLabel("与学生的关系（可自定义）", { exact: true }).fill("合成监护人");
      await page.getByLabel("家长联系电话", { exact: true }).fill("00000000");
      const consent = page.getByRole("checkbox", { name: /我已核对学生与监护人关系/ });
      const bounds = await consent.evaluate(el => {
        const box = el.getBoundingClientRect(), label = el.parentElement.getBoundingClientRect();
        return { width: box.width, height: box.height, vertical: Math.abs(box.top + box.height / 2 - label.top - label.height / 2) };
      });
      assert.ok(bounds.width === 20 && bounds.height === 20 && bounds.vertical <= 3);
      await consent.check();
    }
    const saving = page.waitForResponse(r => new URL(r.url()).pathname === "/api/admin/identity/managed-accounts" && r.request().method() === "POST");
    await page.getByRole("button", { name: "创建账号", exact: true }).click();
    const saved = await saving; assert.equal(saved.status(), 201); statuses.push({ campus: campus.name, create: 201, role });
    const account = (await saved.json()).data; createdAccounts.push({ id: account.actor_id, campus: campus.id }); await page.locator('[data-managed-account="' + account.actor_id + '"]').waitFor();
    if (role === "STAFF") {
      await page.goto(origin + "/admin/classes");
      const row = page.locator("tr[data-class-ref]").filter({ hasText: campus.classRef });
      await row.getByRole("button", { name: "编辑班级", exact: true }).click();
      const form = page.locator(".workspace-edit-form");
      const teacher = form.getByRole("checkbox", { name: "虚构" + campus.name + "新账号", exact: true });
      assert.equal(await teacher.isChecked(), false);
      await teacher.check();
      await form.getByRole("button", { name: "保存", exact: true }).click();
      await form.waitFor({ state: "detached" });
      await row.getByText("虚构" + campus.name + "新账号", { exact: false }).waitFor();
      await page.goto(origin + "/admin/accounts"); await ready(page);
      assert.equal(await page.locator("#managed-account-campus").inputValue(), campus.id);
    }
    const client = await request.newContext({ baseURL: origin, extraHTTPHeaders: { origin } });
    try {
      assert.equal((await client.post("/api-local/identity/login", { data: { username, password } })).status(), 200);
      const identity = (await (await client.get("/api-local/me")).json()).data;
      assert(identity.memberships.every(m => m.campus_ids.length === 1 && m.campus_ids[0] === campus.id));
      if (role === "GUARDIAN") assert.equal((await (await client.get("/api-local/parent/directory")).json()).data.students[0].id, campus.studentId);
      if (role === "STAFF") assert.equal((await (await client.get("/api-local/staff/directory")).json()).data.classes[0].name, campus.classRef);
      assert.equal((await client.get("/api/admin/directory", { headers: { "x-campus-selection": fixture.campuses[(index + 1) % 5].id } })).status(), 400);
    } finally { await client.post("/api-local/identity/logout"); await client.dispose(); }
    await page.reload(); await ready(page);
    assert.equal(await page.getByLabel("所属校区", { exact: true }).inputValue(), campus.id);
  }
  checks.push("all five campus account/class/student lists, three account roles created in chosen campus and fresh-session exact membership/binding readback");
  phase = "teacher-filter-and-sidebar";
  await page.goto(origin + "/admin/staff"); await ready(page);
  assert.equal(new URL(page.url()).pathname, "/admin/accounts");
  assert.deepEqual(await page.locator("#managed-account-role option").evaluateAll(rows => rows.map(el => el.value)), ["GUARDIAN","STAFF","INSTITUTION_ADMIN"]);
  for (const name of ["老师", "家长", "机构管理员"]) {
    await page.getByRole("region", { name, exact: true }).waitFor();
  }
  assert.equal(await page.locator("#managed-account-campus option").count(), 6);
  await choose(page, "#managed-account-campus", fixture.campuses[0].id); await ready(page);
  const teachers = page.getByRole("region", { name: "老师", exact: true });
  assert.equal(await teachers.locator('[data-managed-account="' + createdAccounts[0].id + '"]').count(), 1);
  for (const name of ["家长", "机构管理员"]) {
    assert.equal(await page.getByRole("region", { name, exact: true }).locator('[data-managed-account="' + createdAccounts[0].id + '"]').count(), 0);
  }
  const firstCampusIds = (await read(page, "/api/admin/identity/managed-accounts?tenant_id=" + fixture.tenantId)).map(a => a.actor_id);
  assert(createdAccounts.filter(a => a.campus === fixture.campuses[0].id).every(a => firstCampusIds.includes(a.id)));
  assert(createdAccounts.filter(a => a.campus !== fixture.campuses[0].id).every(a => !firstCampusIds.includes(a.id)));
  await page.goto(origin + "/admin/account"); await page.getByText("账号资料已加载。", { exact: true }).waitFor();
  await page.locator(".admin-workspace-bar [data-campus-selector]").waitFor();
  assert.equal(await page.locator(".admin-sidebar [data-campus-selector]").count(), 0);
  assert.equal(await page.locator("[data-campus-selector]").count(), 1);
  for (const width of [1366, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const bar = await page.locator(".admin-workspace-bar").boundingBox();
    const campus = await page.locator(".admin-current-campus select").boundingBox();
    assert.ok(campus && bar && campus.y >= bar.y && campus.y + campus.height <= bar.y + bar.height);
    assert.ok(campus.x >= bar.x && campus.x + campus.width <= bar.x + bar.width);
    if (width === 390) {
      await page.getByRole("button", { name: "打开菜单", exact: true }).click();
      await page.waitForFunction(() => document.querySelector(".admin-sidebar").getBoundingClientRect().left >= 0);
    }
    const metrics = await page.evaluate(() => {
      const aside = document.querySelector(".admin-sidebar").getBoundingClientRect();
      const nav = document.querySelector("#admin-navigation").getBoundingClientRect();
      return { bottom: nav.bottom, asideBottom: aside.bottom, right: aside.right, overflow: document.documentElement.scrollWidth > window.innerWidth };
    });
    assert(metrics.bottom <= metrics.asideBottom && !metrics.overflow);
    if (width === 390) assert.ok(await page.locator(".admin-main").evaluate(el => el.inert));
    else assert.ok(metrics.right <= campus.x);
    await page.screenshot({ path: resolve(run, "sidebar-" + width + ".png") });
    if (width === 390) { await page.getByRole("button", { name: "关闭菜单", exact: true }).click(); }
  }
  checks.push("staff shortcut opens grouped accounts with five campus choices and role isolation; selector appears only in the workspace header; account status completes; 1366/390px no overlap or overflow");
  phase = "failure-retry-and-boundaries";
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.route("**/api/admin/identity/campus", r => r.fulfill({ status: 503, contentType: "application/json", body: '{"error":{"code":"TEMPORARY_UNAVAILABLE"}}' }));
  await page.getByLabel("当前校区", { exact: true }).selectOption(fixture.campuses[1].id);
  await page.getByRole("alert").getByText("校区选择暂时无法保存，请重试。", { exact: true }).waitFor();
  assert.equal(await page.getByLabel("当前校区", { exact: true }).inputValue(), fixture.campuses[0].id);
  await page.unroute("**/api/admin/identity/campus");
  await choose(page, ".admin-workspace-bar [aria-label='当前校区']", fixture.campuses[1].id);
  await page.getByText("账号资料已加载。", { exact: true }).waitFor();
  assert.equal((await read(page, "/api/admin/directory")).campus.id, fixture.campuses[1].id);
  const limited = await login("limited"); await limited.goto(origin + "/admin/accounts"); await ready(limited);
  assert.equal(await limited.locator("#managed-account-campus option").count(), 2);
  const denied = await limited.request.post(origin + "/api/admin/identity/campus", { headers: { origin }, data: { campus_id: fixture.campuses[1].id } }); assert.equal(denied.status(), 403);
  const cross = await page.request.post(origin + "/api/admin/identity/campus", { headers: { origin: "https://untrusted.invalid" }, data: { campus_id: fixture.campuses[2].id } }); assert.equal(cross.status(), 403);
  checks.push("one simulated 503 preserves old campus and retry succeeds; single-campus administrator cannot acquire another campus; cross-origin switch403");
  await writeFile(resolve(run, "browser-result.json"), JSON.stringify({ status: "PASS", at: new Date().toISOString(), checks, statuses, fixture: "new isolated PostgreSQL56542, real Nest API, local website BFF and HTTPS private-gateway header allowlist", businessData: "synthetic only", productionBusinessWrites: 0 }, null, 2));
  console.log("PASS five-campus account creation, scope persistence, responsive sidebar and failure recovery.");
} catch (e) {
  let error = String(e.stack ?? e); for (const secret of [...secrets, ...Object.values(credentials.accounts).map(a => a.password)]) error = error.replaceAll(secret, "[REDACTED]");
  await mkdir(run, { recursive: true }); await writeFile(resolve(run, "browser-result.json"), JSON.stringify({ status: "FAIL", phase, checks, statuses, error, productionBusinessWrites: 0 }, null, 2)); console.log("Campus browser check failed at " + phase + "; inspect redacted receipt."); process.exitCode = 1;
} finally {
  for (const c of contexts) { await c.request.post(origin + "/api-local/identity/logout", { headers: { origin } }).catch(() => {}); await c.close(); }
  await browser.close(); for (const a of Object.values(credentials.accounts)) a.password = "";
}
