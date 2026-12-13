/* global console, document, window, process, URL */
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";
const root = resolve(import.meta.dirname, "../../.."), run = process.env.CAMPUS_TEST_RUN ?? resolve(root, "artifacts/rc-a1652/run/account-edit");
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
async function assignClasses(p, campus, count) {
  await p.goto(origin + "/admin/classes");
  await p.getByText("班级清单已更新。", { exact: true }).waitFor();
  assert.equal(await p.getByLabel("当前校区", { exact: true }).inputValue(), campus.id);
  const rows = await p.locator("tr[data-class-ref]").all();
  assert.equal(rows.length, 3);
  for (const [i, entry] of rows.entries()) {
    const include = i < count;
    await entry.getByRole("button", { name: "编辑班级", exact: true }).click();
    const form = p.locator(".workspace-edit-form");
    const choice = form.getByRole("group", { name: "负责老师（可多选）" })
      .getByRole("checkbox", { name: "虚构已编辑老师", exact: true });
    await choice.waitFor();
    const bounds = await choice.evaluate(box => {
      const r = box.getBoundingClientRect(), text = document.createRange();
      text.selectNodeContents(box.parentElement.lastChild);
      const t = text.getBoundingClientRect();
      return { separated: r.width === 20 && r.height === 20 && r.right < t.left, centered: Math.abs(r.top + r.height / 2 - t.top - t.height / 2) <= 3 };
    });
    assert.ok(bounds.separated && bounds.centered);
    if (await choice.isChecked() !== include) {
      await choice.setChecked(include);
      await form.getByRole("button", { name: "保存", exact: true }).click();
    } else await form.getByRole("button", { name: "取消", exact: true }).click();
    await form.waitFor({ state: "detached" });
    assert.equal((await entry.locator('[data-label="负责老师"]').textContent()).includes("虚构已编辑老师"), include);
  }
  await p.goto(origin + "/admin/accounts"); await ready(p); await row(p).waitFor();
}
const row = p => p.locator("tr[data-managed-account]").filter({ hasText: credentials.accounts.teacher.username });
async function editor(p) { await row(p).getByRole("button", { name: "编辑", exact: true }).click(); const e = p.locator("[data-account-editor]"); await e.getByRole("heading").waitFor(); return e; }
try {
  const teacher = await login("teacher"), admin = await login("admin");
  await admin.goto(origin + "/admin/staff"); await ready(admin);
  phase = "menu-and-checkbox-layout";
  assert.equal(await admin.locator(".admin-brand").getByText("机构管理工作台", { exact: true }).count(), 0);
  for (const [width, height] of [[1366, 900], [1366, 650], [390, 844]]) {
    await admin.setViewportSize({ width, height });
    const bar = await admin.locator(".admin-workspace-bar").boundingBox();
    const campus = await admin.locator(".admin-current-campus select").boundingBox();
    assert.ok(bar && campus && campus.y >= bar.y && campus.y + campus.height <= bar.y + bar.height);
    assert.ok(campus.x >= bar.x && campus.x + campus.width <= bar.x + bar.width);
    if (width === 390) { await admin.getByRole("button", { name: "打开菜单", exact: true }).click(); await admin.waitForFunction(() => document.querySelector(".admin-sidebar").getBoundingClientRect().left >= 0); }
    const group = admin.getByRole("button", { name: "内部管理", exact: true }); if (await group.getAttribute("aria-expanded") !== "true") await group.click();
    const nav = admin.locator("#admin-navigation"); await nav.evaluate(n => n.scrollTop = n.scrollHeight);
    const metrics = await admin.evaluate(() => { const nav = document.querySelector("#admin-navigation").getBoundingClientRect(), sidebar = document.querySelector(".admin-sidebar").getBoundingClientRect(), brand = document.querySelector(".admin-brand").getBoundingClientRect(), groups = [...document.querySelectorAll(".admin-nav-group")].map(g => g.getBoundingClientRect()); return { navTop: nav.top, navBottom: nav.bottom, brandBottom: brand.bottom, sidebarBottom: sidebar.bottom, sidebarRight: sidebar.right, groupsSeparated: groups.every((g, i) => i === 0 || g.top >= groups[i - 1].bottom), overflow: document.documentElement.scrollWidth > window.innerWidth }; });
    assert(metrics.navTop >= metrics.brandBottom && metrics.navBottom <= metrics.sidebarBottom && metrics.groupsSeparated && !metrics.overflow);
    if (width === 390) assert.ok(await admin.locator(".admin-main").evaluate(el => el.inert));
    else assert.ok(metrics.sidebarRight <= campus.x);
    await admin.screenshot({ path: resolve(run, evidencePrefix + "menu-" + width + "x" + height + ".png") });
    if (width === 390) await admin.getByRole("button", { name: "关闭菜单", exact: true }).click();
  }
  await admin.setViewportSize({ width: 1366, height: 900 });
  const consent = admin.getByRole("checkbox", { name: /我已核对学生与监护人关系/ });
  const size = await consent.evaluate(el => {
    const b = el.getBoundingClientRect(), label = el.parentElement.getBoundingClientRect();
    return { width: b.width, height: b.height, offset: Math.abs(b.top + b.height / 2 - label.top - label.height / 2) };
  });
  assert.ok(size.width === 20 && size.height === 20 && size.offset <= 3);
  checks.push("1366/390 menu groups never overlap; scroll and workspace campus selector; 20px native guardian checkbox aligns with the consent");
  phase = "same-campus-edit-and-stale-tab";
  const stale = await login("admin"); await stale.goto(origin + "/admin/staff"); await ready(stale); const staleForm = await editor(stale);
  let form = await editor(admin); assert.equal(await form.getByLabel("所属校区", { exact: true }).locator("option").count(), 5);
  await form.getByLabel("显示姓名", { exact: true }).fill("虚构已编辑老师");
  await form.getByText("负责班级在班级清单调整。", { exact: true }).waitFor();
  await form.getByRole("button", { name: "保存修改", exact: true }).click(); await admin.locator("[data-account-editor]").waitFor({ state: "detached" }); await row(admin).getByText("虚构已编辑老师", { exact: true }).waitFor();
  assert.equal((await teacher.request.get(origin + "/api-local/me")).status(), 401);
  await assignClasses(admin, fixture.campuses[0], 2);
  await signIn(teacher, "teacher");
  const staffRead = await teacher.request.get(origin + "/api-local/staff/directory"); assert.equal(staffRead.status(), 200); const staffData = (await staffRead.json()).data; assert.equal(staffData.classes.length, 2);
  await staleForm.getByLabel("显示姓名", { exact: true }).fill("虚构旧标签尝试"); await staleForm.getByRole("button", { name: "保存修改", exact: true }).click(); await staleForm.getByRole("alert").getByText("账号或班级资料已更新，请重新读取资料后再保存。", { exact: true }).waitFor();
  await staleForm.getByRole("button", { name: "取消编辑", exact: true }).click();
  checks.push("same-campus name/class editing persists; existing teacher session401 and new sign-in sees exact two classes; stale editor409 retains current data");
  phase = "cross-campus-editor-and-retry";
  form = await editor(admin); await form.getByLabel("所属校区", { exact: true }).selectOption(fixture.campuses[1].id);
  const handover = "老师转到新校区后，请到该校区的班级清单分配班级。";
  await form.getByText(handover, { exact: true }).waitFor();
  assert.equal(await form.getByRole("checkbox").count(), 0);
  assert.equal(await form.getByRole("button", { name: "保存修改", exact: true }).isEnabled(), true);
  await admin.screenshot({ path: resolve(run, evidencePrefix + "editor-desktop.png"), fullPage: true }); await admin.setViewportSize({ width: 390, height: 844 });
  await admin.waitForFunction(() => document.querySelector(".admin-sidebar").getBoundingClientRect().right <= 0);
  assert.equal(await admin.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false); await form.screenshot({ path: resolve(run, evidencePrefix + "editor-mobile.png") }); await admin.setViewportSize({ width: 1366, height: 900 });
  await admin.route("**/api/admin/identity/managed-accounts/*?tenant_id=*", route => route.request().method() === "PATCH" ? route.fulfill({ status: 503, contentType: "application/json", body: '{"error":{"code":"IDENTITY_UNAVAILABLE"}}' }) : route.continue());
  await form.getByRole("button", { name: "保存修改", exact: true }).click(); await form.getByRole("alert").waitFor(); assert.equal(await form.getByLabel("所属校区", { exact: true }).inputValue(), fixture.campuses[1].id); assert.equal(await form.getByLabel("显示姓名", { exact: true }).inputValue(), "虚构已编辑老师"); await form.getByText(handover, { exact: true }).waitFor();
  await admin.unroute("**/api/admin/identity/managed-accounts/*?tenant_id=*");
  await Promise.all([admin.waitForEvent("load"), form.getByRole("button", { name: "保存修改", exact: true }).click()]); await ready(admin); await row(admin).waitFor(); assert.equal(await admin.getByLabel("当前校区", { exact: true }).inputValue(), fixture.campuses[1].id);
  assert.equal((await teacher.request.get(origin + "/api-local/me")).status(), 401);
  await assignClasses(admin, fixture.campuses[1], 2);
  await signIn(teacher, "teacher");
  const newScope = await teacher.request.get(origin + "/api-local/staff/directory"); assert.equal(newScope.status(), 200); const newData = (await newScope.json()).data; assert.equal(newData.campus.id, fixture.campuses[1].id); assert.equal(newData.classes.length, 2); assert(newData.classes.every(c => c.name.includes("滨海")));
  const denied = await teacher.request.post(origin + "/api-local/identity/campus", { headers: { origin }, data: { campus_id: fixture.campuses[0].id } }); assert.equal(denied.status(), 403);
  await stale.reload(); await ready(stale); assert.equal(await row(stale).count(), 0);
  checks.push("cross-campus editing reloads destination list; source list no longer has teacher; old session revoked; fresh teacher sees destination only; 503 keeps draft and retry succeeds");
  phase = "guardian-edit-and-empty-campus";
  await Promise.all([admin.waitForEvent("load"), admin.getByLabel("当前校区", { exact: true }).selectOption(fixture.campuses[0].id)]); await admin.goto(origin + "/admin/accounts"); await ready(admin);
  const guardianRow = admin.locator("tr[data-managed-account]").filter({ hasText: credentials.accounts.parent.username }); await guardianRow.getByRole("button", { name: "编辑", exact: true }).click(); const guardianForm = admin.locator("[data-account-editor]"); await guardianForm.getByRole("heading").waitFor(); assert.equal(await guardianForm.getByLabel("所属校区", { exact: true }).isEnabled(), false); await guardianForm.getByLabel("显示姓名", { exact: true }).fill("虚构编辑家长"); await guardianForm.getByRole("button", { name: "保存修改", exact: true }).click(); await guardianForm.waitFor({ state: "detached" }); await guardianRow.getByText("虚构编辑家长", { exact: true }).waitFor();
  await Promise.all([admin.waitForEvent("load"), admin.getByLabel("当前校区", { exact: true }).selectOption(fixture.campuses[4].id)]); await admin.goto(origin + "/admin/staff"); await ready(admin);
  await admin.getByLabel("角色", { exact: true }).selectOption("STAFF");
  await admin.getByText(/老师的负责班级在「班级清单」设置/).waitFor();
  assert.equal(await admin.locator("#managed-account-campus").inputValue(), fixture.campuses[4].id);
  await admin.goto(origin + "/admin/classes");
  await admin.getByText("当前校区暂无班级，可先创建班级。", { exact: true }).waitFor();
  assert.equal(await admin.locator("tr[data-class-ref]").count(), 0);
  assert.equal(await admin.getByRole("button", { name: "编辑班级", exact: true }).count(), 0);
  checks.push("guardian name editable with campus locked; empty campus has guidance and no class assignment actions");
  await writeFile(resolve(run, evidencePrefix + "browser-result.json"), JSON.stringify({ status: "PASS", checks, origin, syntheticOnly: true, databasePort: 56543, productionBusinessWrites: 0, at: new Date().toISOString() }, null, 2)); console.log("PASS account editor browser, campus/class handover, sidebar and responsive class choices.");
} catch (e) {
  let error = String(e.stack ?? e); for (const a of Object.values(credentials.accounts)) error = error.replaceAll(a.password, "[REDACTED]");
  await writeFile(resolve(run, evidencePrefix + "browser-result.json"), JSON.stringify({ status: "FAIL", phase, checks, error, productionBusinessWrites: 0 }, null, 2)); console.log("Browser validation failed at " + phase + "; inspect redacted receipt."); process.exitCode = 1;
} finally { for (const c of contexts) { await c.request.post(origin + "/api-local/identity/logout", { headers: { origin } }).catch(() => {}); await c.close(); } await browser.close(); for (const a of Object.values(credentials.accounts)) a.password = ""; }
