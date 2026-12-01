/* global console, document, window, process, URL */
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";
const root = resolve(import.meta.dirname, "../../.."), run = resolve(root, "artifacts/rc-a1652/run/account-edit");
const fixture = JSON.parse(await readFile(resolve(run, "fixture.json"))), credentials = JSON.parse(await readFile(fixture.credentialsRef));
assert.equal(fixture.databasePort, 56543);
const origin = process.env.ACCOUNT_EDIT_BROWSER_ORIGIN ?? fixture.origin, evidencePrefix = process.env.ACCOUNT_EDIT_BROWSER_ORIGIN ? "linux-" : "", contexts = [], checks = [], browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" });
let phase = "login";
async function login(role) {
  const c = await browser.newContext({ viewport: { width: 1366, height: 900 } }); contexts.push(c);
  await c.route("**/*", route => { const u = new URL(route.request().url()); return ["http:", "https:"].includes(u.protocol) && !["127.0.0.1", "localhost"].includes(u.hostname) ? route.abort() : route.continue(); });
  const page = await c.newPage(); page.setDefaultTimeout(15000); await signIn(page, role); return page;
}
async function signIn(page, role) { await page.goto(origin + "/web/login"); await page.getByLabel("受邀账号", { exact: true }).fill(credentials.accounts[role].username); await page.getByLabel("密码", { exact: true }).fill(credentials.accounts[role].password); await page.locator("[data-invite-submit]").click(); await page.locator("[data-invite-state=READY]").waitFor(); }
async function ready(p) { await p.getByText("账号列表已加载。账号范围由登录身份和机构成员关系确定。", { exact: true }).waitFor(); }
const row = p => p.locator("tr[data-managed-account]").filter({ hasText: credentials.accounts.teacher.username });
async function editor(p) { await row(p).getByRole("button", { name: "编辑", exact: true }).click(); const e = p.locator("[data-account-editor]"); await e.getByRole("heading").waitFor(); return e; }
try {
  const teacher = await login("teacher"), admin = await login("admin");
  await admin.goto(origin + "/admin/staff"); await ready(admin);
  phase = "menu-and-checkbox-layout";
  assert.equal(await admin.locator(".admin-brand").getByText("机构管理工作台", { exact: true }).count(), 0);
  for (const [width, height] of [[1366, 900], [1366, 650], [390, 844]]) {
    await admin.setViewportSize({ width, height });
    if (width === 390) { await admin.getByRole("button", { name: "打开菜单", exact: true }).click(); await admin.waitForFunction(() => document.querySelector(".admin-sidebar").getBoundingClientRect().left >= 0); }
    const group = admin.getByRole("button", { name: "人员与安全", exact: true }); if (await group.getAttribute("aria-expanded") !== "true") await group.click();
    const nav = admin.locator("#admin-navigation"); await nav.evaluate(n => n.scrollTop = n.scrollHeight);
    const metrics = await admin.evaluate(() => { const nav = document.querySelector("#admin-navigation").getBoundingClientRect(), campus = document.querySelector(".admin-sidebar-campus").getBoundingClientRect(), brand = document.querySelector(".admin-brand").getBoundingClientRect(), groups = [...document.querySelectorAll(".admin-nav-group")].map(g => g.getBoundingClientRect()); return { navTop: nav.top, navBottom: nav.bottom, brandBottom: brand.bottom, campusTop: campus.top, groupsSeparated: groups.every((g, i) => i === 0 || g.top >= groups[i - 1].bottom), overflow: document.documentElement.scrollWidth > window.innerWidth }; });
    assert(metrics.navTop >= metrics.brandBottom && metrics.navBottom <= metrics.campusTop && metrics.groupsSeparated && !metrics.overflow);
    await admin.screenshot({ path: resolve(run, evidencePrefix + "menu-" + width + "x" + height + ".png") });
    if (width === 390) await admin.getByRole("button", { name: "关闭菜单", exact: true }).click();
  }
  await admin.setViewportSize({ width: 1366, height: 900 });
  const choices = admin.getByRole("group", { name: "负责班级（可多选）", exact: true });
  assert.equal(await choices.getByRole("checkbox").count(), 3);
  const bounds = await choices.locator("label").evaluateAll(labels => labels.map(label => { const text = label.querySelector("span").getBoundingClientRect(), box = label.querySelector("input").getBoundingClientRect(); return { width: box.width, height: box.height, textRight: text.right, boxLeft: box.left }; }));
  assert(bounds.every(x => x.width === 20 && x.height === 20 && x.textRight < x.boxLeft));
  checks.push("1366/390 menu groups never overlap; scroll and pinned campus selector; class names left, 20px native checkboxes right");
  phase = "same-campus-edit-and-stale-tab";
  const stale = await login("admin"); await stale.goto(origin + "/admin/staff"); await ready(stale); const staleForm = await editor(stale);
  let form = await editor(admin); assert.equal(await form.getByLabel("所属校区", { exact: true }).locator("option").count(), 5);
  await form.getByLabel("显示姓名", { exact: true }).fill("虚构已编辑老师");
  const classOptions = await form.getByRole("checkbox").all(); for (const box of classOptions) await box.uncheck(); await classOptions[1].check(); await classOptions[2].check();
  await form.getByRole("button", { name: "保存修改", exact: true }).click(); await admin.locator("[data-account-editor]").waitFor({ state: "detached" }); await row(admin).getByText("虚构已编辑老师", { exact: true }).waitFor();
  assert.equal((await teacher.request.get(origin + "/api-local/me")).status(), 401); await signIn(teacher, "teacher");
  const staffRead = await teacher.request.get(origin + "/api-local/staff/directory"); assert.equal(staffRead.status(), 200); const staffData = (await staffRead.json()).data; assert.equal(staffData.classes.length, 2);
  await staleForm.getByLabel("显示姓名", { exact: true }).fill("虚构旧标签尝试"); await staleForm.getByRole("button", { name: "保存修改", exact: true }).click(); await staleForm.getByRole("alert").getByText("账号或班级资料已更新，请重新读取资料后再保存。", { exact: true }).waitFor();
  await staleForm.getByRole("button", { name: "取消编辑", exact: true }).click();
  checks.push("same-campus name/class editing persists; existing teacher session401 and new sign-in sees exact two classes; stale editor409 retains current data");
  phase = "cross-campus-editor-and-retry";
  form = await editor(admin); await form.getByLabel("所属校区", { exact: true }).selectOption(fixture.campuses[1].id);
  assert.equal(await form.getByRole("checkbox").count(), 3); assert.equal(await form.getByRole("button", { name: "保存修改", exact: true }).isEnabled(), false);
  const newClasses = await form.getByRole("checkbox").all(); await newClasses[0].check(); await newClasses[1].check();
  await admin.screenshot({ path: resolve(run, evidencePrefix + "editor-desktop.png"), fullPage: true }); await admin.setViewportSize({ width: 390, height: 844 });
  await admin.waitForFunction(() => document.querySelector(".admin-sidebar").getBoundingClientRect().right <= 0);
  assert.equal(await admin.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false); await form.screenshot({ path: resolve(run, evidencePrefix + "editor-mobile.png") }); await admin.setViewportSize({ width: 1366, height: 900 });
  await admin.route("**/api/admin/identity/managed-accounts/*?tenant_id=*", route => route.request().method() === "PATCH" ? route.fulfill({ status: 503, contentType: "application/json", body: '{"error":{"code":"IDENTITY_UNAVAILABLE"}}' }) : route.continue());
  await form.getByRole("button", { name: "保存修改", exact: true }).click(); await form.getByRole("alert").waitFor(); assert.equal(await form.getByLabel("所属校区", { exact: true }).inputValue(), fixture.campuses[1].id); assert.equal(await form.getByRole("checkbox", { checked: true }).count(), 2);
  await admin.unroute("**/api/admin/identity/managed-accounts/*?tenant_id=*");
  await Promise.all([admin.waitForEvent("load"), form.getByRole("button", { name: "保存修改", exact: true }).click()]); await ready(admin); await row(admin).waitFor(); assert.equal(await admin.getByLabel("当前校区", { exact: true }).inputValue(), fixture.campuses[1].id);
  assert.equal((await teacher.request.get(origin + "/api-local/me")).status(), 401); await signIn(teacher, "teacher");
  const newScope = await teacher.request.get(origin + "/api-local/staff/directory"); assert.equal(newScope.status(), 200); const newData = (await newScope.json()).data; assert.equal(newData.campus.id, fixture.campuses[1].id); assert.equal(newData.classes.length, 2); assert(newData.classes.every(c => c.name.includes("滨海")));
  const denied = await teacher.request.post(origin + "/api-local/identity/campus", { headers: { origin }, data: { campus_id: fixture.campuses[0].id } }); assert.equal(denied.status(), 403);
  await stale.reload(); await ready(stale); assert.equal(await row(stale).count(), 0);
  checks.push("cross-campus editing reloads destination list; source list no longer has teacher; old session revoked; fresh teacher sees destination only; 503 keeps draft and retry succeeds");
  phase = "guardian-edit-and-empty-campus";
  await Promise.all([admin.waitForEvent("load"), admin.getByLabel("当前校区", { exact: true }).selectOption(fixture.campuses[0].id)]); await admin.goto(origin + "/admin/accounts"); await ready(admin);
  const guardianRow = admin.locator("tr[data-managed-account]").filter({ hasText: credentials.accounts.parent.username }); await guardianRow.getByRole("button", { name: "编辑", exact: true }).click(); const guardianForm = admin.locator("[data-account-editor]"); await guardianForm.getByRole("heading").waitFor(); assert.equal(await guardianForm.getByLabel("所属校区", { exact: true }).isEnabled(), false); await guardianForm.getByLabel("显示姓名", { exact: true }).fill("虚构编辑家长"); await guardianForm.getByRole("button", { name: "保存修改", exact: true }).click(); await guardianForm.waitFor({ state: "detached" }); await guardianRow.getByText("虚构编辑家长", { exact: true }).waitFor();
  await Promise.all([admin.waitForEvent("load"), admin.getByLabel("当前校区", { exact: true }).selectOption(fixture.campuses[4].id)]); await admin.goto(origin + "/admin/staff"); await ready(admin); await admin.getByText("当前校区暂无可选班级，请先在“校区人员名单”创建班级。", { exact: true }).waitFor(); assert.equal(await admin.getByRole("button", { name: "创建账号", exact: true }).isEnabled(), false);
  checks.push("guardian display name editable with campus locked to binding flow; campus without classes has clear empty state and disabled creation");
  await writeFile(resolve(run, evidencePrefix + "browser-result.json"), JSON.stringify({ status: "PASS", checks, origin, syntheticOnly: true, databasePort: 56543, productionBusinessWrites: 0, at: new Date().toISOString() }, null, 2)); console.log("PASS account editor browser, campus/class handover, sidebar and responsive class choices.");
} catch (e) {
  let error = String(e.stack ?? e); for (const a of Object.values(credentials.accounts)) error = error.replaceAll(a.password, "[REDACTED]");
  await writeFile(resolve(run, evidencePrefix + "browser-result.json"), JSON.stringify({ status: "FAIL", phase, checks, error, productionBusinessWrites: 0 }, null, 2)); console.log("Browser validation failed at " + phase + "; inspect redacted receipt."); process.exitCode = 1;
} finally { for (const c of contexts) { await c.request.post(origin + "/api-local/identity/logout", { headers: { origin } }).catch(() => {}); await c.close(); } await browser.close(); for (const a of Object.values(credentials.accounts)) a.password = ""; }
