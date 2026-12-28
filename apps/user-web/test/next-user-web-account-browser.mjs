/* global fetch, process, URL */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { dirname, relative, resolve, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { browserApiModuleUrl } from "../../../tests/e2e/helpers/release-browser-paths.mjs";
import { capture, clickParentControl, evaluate, navigate, startNextBrowser, waitForExpression } from "../../../tests/e2e/helpers/user-web-next-browser.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const artifacts = resolve(root, process.env.USER_WEB_E2E_ARTIFACT_ROOT ?? "artifacts/rc-a1641/run", "user-web-account");
const relativeArtifacts = relative(resolve(root, "artifacts"), artifacts);
assert.ok(relativeArtifacts && !relativeArtifacts.startsWith("..") && !isAbsolute(relativeArtifacts));

test("login navigation returns to the visitor home and mobile menu closes accessibly", { timeout: 90000 }, async (t) => {
  const browser = await startNextBrowser(t, {
    repositoryRoot: root,
    skipLegacyApi: true,
    licensedPublicRef: "synthetic-account-navigation",
  });
  const errors = [];
  const page = await browser.connectPage((method, params) => {
    if (method === "Runtime.exceptionThrown")
      errors.push(params.exceptionDetails?.text ?? "网页脚本异常");
  });
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await navigate(page, browser.baseUrl + "/web/login", "document.querySelector('#site-navigation')");
  await evaluate(page, "document.fonts.ready");
  await evaluate(page, `document.fonts.load('400 16px "OPPO Sans 4.0"').then(() => true)`);
  const fontState = await evaluate(page, `({
    family: getComputedStyle(document.body).fontFamily,
    loaded: document.fonts.check('400 16px "OPPO Sans 4.0"'),
    faces: Array.from(document.fonts).filter((face) => face.family === 'OPPO Sans 4.0').map((face) => face.status),
    attribution: Boolean(document.querySelector('a[href="/web/visitor/terms"]')),
    licenseHref: Array.from(document.querySelectorAll('a[href]'), (link) => link.getAttribute('href')).find((href) => href === '/web/visitor/terms') ?? null,
  })`);
  assert.match(fontState.family, /^"Microsoft YaHei", 微软雅黑, "PingFang SC", "OPPO Sans 4\.0", sans-serif$/u);
  assert.equal(fontState.loaded, true, "User Web must load the local OPPO Sans font.");
  assert.ok(fontState.faces.includes("loaded"), "User Web must finish loading the bundled OPPO Sans face.");
  assert.equal(fontState.attribution, true, "User Web must link to its font attribution and license.");
  assert.equal(fontState.licenseHref, "/web/visitor/terms");
  const licenseResponse = await page.send("Runtime.evaluate", {
    expression: `fetch('/fonts/OPPO Sans 4.0 License Notice.txt').then(async response => ({ ok: response.ok, text: await response.text() }))`,
    awaitPromise: true,
    returnByValue: true,
  });
  assert.equal(licenseResponse.result.value.ok, true, "User Web must serve the font license notice.");
  assert.match(licenseResponse.result.value.text, /Copyright 2024 Guangdong OPPO Mobile Telecommunications Corp\., Ltd\./u);
  assert.equal(await evaluate(page, "document.querySelector('.brand')?.getAttribute('href')"), "/home");
  assert.equal(await evaluate(page, "document.querySelectorAll('.header-action').length"), 0);
  assert.equal(await evaluate(page, "document.querySelector('.brand-footer')?.getAttribute('href')"), "/home");
  assert.deepEqual(
    await evaluate(page, "Array.from(document.querySelectorAll('#site-navigation [aria-current=page]'), a => a.getAttribute('href'))"),
    ["/web/login"],
  );
  assert.equal(
    await evaluate(page, "document.querySelector('#site-navigation a[href=\"/home\"]')?.textContent?.trim()"),
    "首页",
  );
  await mkdir(artifacts, { recursive: true });
  await capture(page, resolve(artifacts, "login-navigation-desktop.png"), true);

  await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await evaluate(page, `document.fonts.load('400 16px "OPPO Sans 4.0"').then(() => document.fonts.ready).then(() => true)`);
  assert.match(await evaluate(page, "getComputedStyle(document.body).fontFamily"), /^"Microsoft YaHei", 微软雅黑, "PingFang SC", "OPPO Sans 4\.0", sans-serif$/u);
  assert.equal(await evaluate(page, `document.fonts.check('400 16px "OPPO Sans 4.0"')`), true);
  await clickParentControl(page, ".menu-toggle");
  await waitForExpression(
    page,
    "document.querySelector('.menu-toggle').getAttribute('aria-expanded') === 'true' && document.querySelector('.menu-toggle').getAttribute('aria-label') === '关闭主导航'",
    "手机菜单展开时应准确呈现可访问名称和状态",
  );
  await capture(page, resolve(artifacts, "login-navigation-mobile-open.png"));
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await waitForExpression(
    page,
    "document.querySelector('.menu-toggle').getAttribute('aria-expanded') === 'false' && document.activeElement === document.querySelector('.menu-toggle')",
    "按 Escape 关闭手机菜单后应把焦点还给菜单按钮",
  );
  assert.equal(await evaluate(page, "document.querySelector('.menu-toggle').getAttribute('aria-label')"), "打开主导航");
  await clickParentControl(page, ".brand");
  await waitForExpression(page, "location.pathname === '/home' && !!document.getElementById('visitor-home-heading')", "访客导航应直接返回首页内容");
  assert.deepEqual(errors, []);
});

test("account updates persist and desktop and mobile navigation return each user to their workspace", { timeout: 90000 }, async (t) => {
  const { createApiApp } = await import(browserApiModuleUrl(root, "nest/api-app.js"));
  const { InviteAuthService, createInvitePasswordHash } = await import(browserApiModuleUrl(root, "nest/invite-auth.service.js"));
  const password = "Synthetic-Account-Only-2026!";
  const account = {
    username: "parent.account",
    password_hash: await createInvitePasswordHash(password),
    identity: { actor_id: "00000000-0000-4000-8000-000000000001", display_name: "模拟家长甲" },
    memberships: [{
      tenant_id: "00000000-0000-4000-8000-000000000064",
      campus_ids: ["00000000-0000-4000-8000-000000000065"],
      status: "ACTIVE",
      capabilities: ["identity:read", "memberships:read", "care:read", "binding:apply", "binding:read", "learning:summary", "leave:apply"],
    }],
  };
  let apiBase;
  const browser = await startNextBrowser(t, {
    repositoryRoot: root,
    licensedPublicRef: "synthetic-account-navigation",
    startInviteApi: async () => {
      const staff = {
        ...account,
        username: "staff.account",
        identity: { actor_id: "00000000-0000-4000-8000-000000000002", display_name: "模拟老师" },
        memberships: [{ ...account.memberships[0], capabilities: ["task:read", "care:review", "identity:read", "memberships:read"] }],
      };
      const service = new InviteAuthService([account, staff]);
      const api = await createApiApp({ inviteAuthService: service, guardianBindingOperations: {
        listRelationships: async (_context, display) => {
          assert.equal(display, true);
          const child = (n, status) => ({
            id: "00000000-0000-4000-8000-00000000010" + n,
            student_id: "00000000-0000-4000-8000-00000000020" + n,
            student_display_ref: "模拟孩子" + n, class_ref: "模拟班" + n, status,
          });
          return [child(1, "ACTIVE"), child(2, "RELEASED"), child(3, "ACTIVE")];
        },
      } });
      t.after(() => api.close());
      await api.listen(0, "127.0.0.1");
      apiBase = await api.getUrl();
      return apiBase;
    },
  });
  const errors = [];
  const loginEvents = [];
  const page = await browser.connectPage((method, params) => {
    if (method === "Runtime.exceptionThrown")
      errors.push(params.exceptionDetails?.text ?? "网页脚本异常");
    if (
      method === "Network.requestWillBeSent" &&
      typeof params.request?.url === "string" &&
      params.request.url.endsWith("/api-local/identity/login")
    )
      loginEvents.push("request");
    if (
      method === "Network.responseReceived" &&
      typeof params.response?.url === "string" &&
      (params.response.url.endsWith("/api-local/identity/login") ||
        params.response.url.endsWith("/api-local/me") ||
        params.response.url.endsWith("/api-local/identity/account"))
    )
      loginEvents.push(`response:${new URL(params.response.url).pathname}:${params.response.status}`);
    if (
      method === "Network.requestWillBeSent" &&
      typeof params.request?.url === "string" &&
      (params.request.url.endsWith("/api-local/me") ||
        params.request.url.endsWith("/api-local/identity/account"))
    )
      loginEvents.push(`request:${new URL(params.request.url).pathname}`);
  });
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await navigate(page, browser.baseUrl + "/web/login", "document.querySelector('#invite-username')");
  await waitForExpression(
    page,
    "document.querySelector('[data-invite-state]')?.getAttribute('data-invite-state') === 'IDLE' && !document.querySelector('[data-invite-submit]')?.disabled",
    "登录页应先完成已有会话检查，再接受凭据",
  );
  await evaluate(page, `(() => {
    const assign = (selector, value) => {
      const input = document.querySelector(selector);
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    };
    assign('#invite-username', 'parent.account');
    assign('#invite-password', ${JSON.stringify(password)});
    document.querySelector('[data-invite-login]').requestSubmit();
  })()`);
  try {
    await waitForExpression(page, "document.querySelector('#invite-username') === null", "登录后应进入家长服务");
  } catch (cause) {
    const observed = await evaluate(
      page,
      "JSON.stringify({url:location.pathname,state:document.querySelector('[data-invite-state]')?.getAttribute('data-invite-state'),message:document.querySelector('[data-invite-state] [role]')?.textContent?.trim(),usernamePresent:Boolean(document.querySelector('#invite-username')?.value),passwordLength:document.querySelector('#invite-password')?.value.length,body:document.body.innerText.slice(0,500)})",
    );
    throw new Error(`${cause instanceof Error ? cause.message : "登录状态未切换"}; observed=${observed}; loginEvents=${loginEvents.join(",")}; errors=${errors.join("|")}`);
  }
  await navigate(page, browser.baseUrl + "/web/account", "document.querySelector('#account-title')");
  try {
    await waitForExpression(
      page,
      "document.querySelector('#account-display-name')?.value === '模拟家长甲'",
      "账号页应显示已登录账号资料",
    );
  } catch (cause) {
    const observed = await evaluate(
      page,
      "JSON.stringify({url:location.pathname,title:document.querySelector('#account-title')?.textContent?.trim(),status:document.querySelector('[role=status]')?.textContent?.trim(),body:document.body.innerText.slice(0,500)})",
    );
    throw new Error(`${cause instanceof Error ? cause.message : "账号资料未显示"}; observed=${observed}; network=${loginEvents.join(",")}; errors=${errors.join("|")}`);
  }
  assert.match(await evaluate(page, "document.body.textContent"), /登录用户名/u);
  assert.match(await evaluate(page, "document.body.textContent"), /我的账号/u);
  await evaluate(page, `(() => {
    const input = document.querySelector('#account-display-name');
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, '模拟家长乙');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.closest('form').requestSubmit();
  })()`);
  await waitForExpression(page, "document.body.textContent.includes('姓名已更新')", "保存姓名后应显示成功状态");
  const login = await fetch(apiBase + "/identity/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: account.username, password }),
  });
  assert.equal(login.status, 200);
  const token = (await login.json()).data.access_token;
  const refreshed = await fetch(apiBase + "/identity/account", { headers: { authorization: "Bearer " + token } });
  assert.equal(refreshed.status, 200);
  assert.equal((await refreshed.json()).data.display_name, "模拟家长乙");
  await mkdir(artifacts, { recursive: true });
  const currentLinks = "Array.from(document.querySelectorAll('#site-navigation [aria-current=page]'), a => a.getAttribute('href'))";
  const currentStaffLinks = currentLinks.replace("#site-navigation", "#staff-task-links");
  const assertWorkspaceLayout = async (role) => {
    const menu = role === "staff" ? "#staff-task-links" : "#site-navigation";
    await waitForExpression(page, `document.querySelector('[data-workspace-role="${role}"] ${menu}')`, "工作区导航已加载");
    assert.equal(await evaluate(page, `document.querySelector('nav[aria-label="机构服务"], a[href="/web/organizations"]') === null`), true);
    const chrome = await evaluate(page, `(() => {
      const style = getComputedStyle(document.querySelector('.site-header'));
      return [style.backgroundColor, style.borderBottomWidth,
        ...Array.from(document.querySelectorAll('#site-footer .website-footer-group h2'), h => h.textContent)];
    })()`);
    assert.deepEqual(chrome, ["rgba(0, 0, 0, 0)", "0px", "帮助与服务", "合规条款"]);
    assert.deepEqual(
      await evaluate(page, `Array.from(document.querySelectorAll('#site-footer a'), a => a.getAttribute('href'))`),
      ["/web/org/synthetic-school", "/web/org/synthetic-school", "/web/login", "/fonts/OPPO%20Sans%204.0%20License%20Notice.txt"],
    );
  };
  const bound = "document.querySelector('[aria-labelledby=account-profile-heading]')?.innerText";
  await waitForExpression(page, bound + "?.includes('模拟孩子3')", "家长账号应展示全部有效绑定");
  const profile = await evaluate(page, bound);
  for (const label of ["已绑定孩子", "模拟孩子1", "模拟班1", "模拟班3"]) assert.ok(profile.includes(label));
  assert.doesNotMatch(profile, /模拟孩子2|模拟班2|000000000201/);
  await assertWorkspaceLayout("parent");
  await capture(page, resolve(artifacts, "account-parent.png"), true);
  assert.deepEqual(await evaluate(page, currentLinks), ["/web/account"]);
  let returnLink = "#site-navigation a[href='/web/parent/home']";
  assert.equal(await evaluate(page, `document.querySelector("${returnLink}")?.textContent`), "家长首页");
  await clickParentControl(page, returnLink);
  await waitForExpression(page, "location.pathname === '/web/parent/home'", "家长从我的账号返回家长首页");
  await assertWorkspaceLayout("parent");
  const staffLogin = await evaluate(page, `(async () => {
    await fetch('/api-local/identity/logout', { method: 'POST', credentials: 'same-origin' });
    return (await fetch('/api-local/identity/login', {
      method: 'POST', credentials: 'same-origin', headers: {'content-type':'application/json'},
      body: JSON.stringify({username:'staff.account',password:${JSON.stringify(password)}})
    })).status;
  })()`);
  assert.equal(staffLogin, 200);
  await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await navigate(page, browser.baseUrl + "/web/account", "document.querySelector('#account-display-name')?.value === '模拟老师'");
  returnLink = "#staff-task-links a[href='/web/staff/workbench']";
  assert.doesNotMatch(await evaluate(page, "document.body.innerText"), /已绑定孩子|模拟孩子/);
  await assertWorkspaceLayout("staff");
  assert.ok(await evaluate(page, `(() => {
    const buttons = document.querySelectorAll('.site-header button:not(dialog:not([open]) button)');
    const close = document.querySelector('.site-header dialog:not([open]) button[aria-label="关闭站内消息"]');
    const inbox = document.querySelector('.site-header [data-member-inbox] .website-inbox-trigger');
    return !document.querySelector('.site-header nav, .site-header a:not(.brand)') && buttons.length === 1 &&
      close?.offsetHeight === 0 && buttons[0] === inbox && document.querySelectorAll('.website-inbox-trigger').length === 1 &&
      getComputedStyle(inbox).position === 'static' && inbox.getBoundingClientRect().height >= 44;
  })()`), "老师账号页只保留一个可点击的站内消息入口");
  const taskToggle = 'button[aria-controls="staff-task-links"]';
  assert.equal(await evaluate(page, `document.querySelector('${taskToggle}').getAttribute("aria-expanded")`), "false");
  assert.ok(await evaluate(page, `document.querySelector('[data-task-menu="closed"] > div a[href="/web/staff/workbench"]').getBoundingClientRect().height >= 44`));
  await clickParentControl(page, taskToggle);
  await waitForExpression(page, `document.querySelector('${taskToggle}').getAttribute("aria-expanded") === "true"`, "老师可展开所有任务");
  assert.deepEqual(
    await evaluate(page, "Array.from(document.querySelectorAll('#staff-task-links a:is([href=\"/web/staff/workbench\"], [href=\"/web/account\"])'), a => a.getBoundingClientRect().width > 0 && a.textContent.trim())"),
    ["老师工作台", "我的账号"],
  );
  assert.deepEqual(await evaluate(page, currentStaffLinks), ["/web/account"]);
  assert.ok(await evaluate(page, `document.querySelector("${returnLink}").getBoundingClientRect().width > 0`));
  await clickParentControl(page, taskToggle);
  await waitForExpression(page, `document.querySelector('${taskToggle}')?.getAttribute('aria-expanded') === 'false' &&
    document.querySelector('#staff-task-links')?.offsetHeight === 0`, "手机的任务菜单能够收起");
  await clickParentControl(page, taskToggle);
  await waitForExpression(page, `document.querySelector('${taskToggle}')?.getAttribute('aria-expanded') === 'true' &&
    document.querySelector('#staff-task-links')?.offsetHeight > 0`, "手机的任务菜单可以重新展开");
  await clickParentControl(page, returnLink);
  await waitForExpression(page, "location.pathname === '/web/staff/workbench'", "老师从账号直链返回工作台");
  await assertWorkspaceLayout("staff");
  assert.deepEqual(await evaluate(page, currentStaffLinks), ["/web/staff/workbench"]);
  await clickParentControl(page, "#staff-task-links a[href='/web/staff/care-review']");
  await waitForExpression(page, "location.pathname === '/web/staff/care-review'", "老师可直接进入成长记录审核");
  assert.deepEqual(await evaluate(page, currentLinks), []);
  assert.deepEqual(await evaluate(page, currentStaffLinks), ["/web/staff/care-review"]);
  await navigate(page, browser.baseUrl + "/web/visitor/day-flow", "document.querySelector('#site-navigation')");
  assert.deepEqual(await evaluate(page, currentLinks), ["/web/visitor/day-flow"]);
  assert.deepEqual(errors, []);
});
