/* global process, URL, navigator, document, window, Request, sessionStorage */
import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { localProductionSite } from "./helpers/organization-licensing-site.mjs";
const credentialFile = process.env.LICENSING_WEB_SYNTHETIC_FIXTURE;
const localApi = process.env.LICENSING_WEB_TEST_API;
const require = createRequire(new URL("../../apps/admin-web/package.json", import.meta.url));
const { chromium } = require("playwright");

test(
  "direct usage guide requires a current organization and follows the selected role",
  {
    skip: (!credentialFile || !localApi) && "Requires the disposable local licensing fixture",
    timeout: 120000,
  },
  async (t) => {
    const users = JSON.parse(await readFile(credentialFile, "utf8"));
    const origin = await localProductionSite(t, localApi, users.a.publicRef);
    const browser = await chromium.launch({ headless: true });
    t.after(() => browser.close());
    const context = await browser.newContext();
    const page = await context.newPage();
    const guide = origin + "/web/usage-guide";
    async function expectRedirect(path) {
      const response = await page.request.get(guide, { maxRedirects: 0 });
      assert.equal(response.status(), 307);
      assert.equal(new URL(response.headers().location, origin).pathname, path);
    }
    await expectRedirect("/web/login");
    await page.goto(origin + "/admin/login");
    await page.getByLabel("账号", { exact: true }).fill(users.multi.username);
    await page.getByLabel("密码", { exact: true }).fill(users.multi.password);
    await page.getByRole("button", { name: "登录", exact: true }).click();
    await page.waitForURL("**/web/organizations");

    async function chooseParentOrganization() {
      await expectRedirect("/web/organizations");
      await page.goto(guide);
      await page.getByRole("heading", { name: "选择机构" }).waitFor();
      await page.getByRole("listitem").filter({ hasText: users.b.name }).getByRole("button").click();
      await page.waitForURL("**/web/parent/home");
      const response = await page.goto(guide);
      assert.equal(response.status(), 200);
      await page.getByText("家长的网页操作步骤。", { exact: false }).waitFor();
      assert.equal(await page.getByText(/(老师|机构管理员)的网页操作步骤/).count(), 0);
    }
    await chooseParentOrganization();
    await page.goto(origin + "/web/account");
    await page.locator("dt").filter({ hasText: /^所属机构$/ }).waitFor();
    assert.equal(await page.locator("dt").filter({ hasText: /^所属机构$/ }).locator("+ dd").innerText(), users.b.name);
    assert.doesNotMatch(await page.locator("main").innerText(), /申请所属机构|机构范围 [0-9a-f]{8}/i);
    // Simulate an old selection left in the browser after switching organizations.
    await context.addCookies([{ name: "student_care_org", value: users.a.id, url: origin }]);
    await chooseParentOrganization();
  },
);

test(
  "real browser and local Nest: owner invitation, activation, renewal, branding, switching and revocation",
  {
    skip:
      (!credentialFile || !localApi) &&
      "Set LICENSING_WEB_SYNTHETIC_FIXTURE and LICENSING_WEB_TEST_API to a disposable local fixture",
    timeout: 240000,
  },
  async (t) => {
    const users = JSON.parse(await readFile(credentialFile, "utf8"));
    const origin = await localProductionSite(t, localApi, users.a.publicRef);
    const browser = await chromium.launch({ headless: true });
    t.after(() => browser.close());
    const ownerContext = await browser.newContext({
        permissions: ["clipboard-read", "clipboard-write"],
      }),
      owner = await ownerContext.newPage();
    const adminContext = await browser.newContext(),
      admin = await adminContext.newPage();
    const slug = "web-" + randomUUID().slice(0, 8),
      name = "模拟机构 " + slug;
    const visible = (locator) => locator.first().waitFor({ state: "visible", timeout: 20000 });
    const evidence = process.env.BRAND_LOGO_EVIDENCE_DIR;
    async function screenshot(page, name) {
      if (!evidence) return;
      await mkdir(evidence, { recursive: true });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: join(evidence, name), fullPage: true, animations: "disabled" });
    }
    const issue = (page, requestPath) =>
      page.waitForResponse(
        (r) => r.request().method() === "POST" && new URL(r.url()).pathname.endsWith(requestPath),
      );
    const login = async (page, who) => {
      await page.goto(origin + "/admin/login");
      const field = page.getByLabel("账号", { exact: true });
      await visible(field);
      await field.fill(who.username);
      await page.getByLabel("密码", { exact: true }).fill(who.password);
      await page.getByRole("button", { name: "登录", exact: true }).click();
    };
    await owner.goto(origin + "/admin/owner");
    await owner.waitForURL("**/admin/owner/login");
    await visible(owner.getByRole("heading", { name: "平台所有者登录" }));
    await owner.getByLabel("账号", { exact: true }).fill(users.owner.username);
    await owner.getByLabel("密码", { exact: true }).fill(users.owner.password);
    await owner.getByRole("button", { name: "进入平台后台", exact: true }).click();
    await visible(owner.getByRole("heading", { name: "平台托管教育管理系统管理台" }));
    const platformLogo = owner.getByRole("img", { name: "ENHE", exact: true });
    assert.ok(await platformLogo.evaluate(async (image) => {
      await image.decode();
      return image.naturalWidth === 1024;
    }));
    const platformHeading = await owner.getByRole("heading", { name: "平台托管教育管理系统管理台" }).boundingBox();
    const platformExit = await owner.getByRole("button", { name: "退出平台", exact: true }).boundingBox();
    assert.ok(platformHeading && platformExit && platformExit.x > platformHeading.x + platformHeading.width,
      "The desktop sign-out action stays on the right of the platform title");
    await screenshot(owner, "platform-header.png");
    assert.equal((await owner.request.get(origin + "/api/admin/licensing/context")).status(), 401);
    await owner.locator("summary").filter({ hasText: "新建机构" }).click();
    await owner.getByLabel("机构名称", { exact: true }).fill(name);
    await owner.getByLabel("网址标识").fill(slug);
    await owner.getByLabel("开通联系人").fill("模拟开通联系人");
    await owner.getByRole("button", { name: "创建机构", exact: true }).click();
    await visible(owner.getByRole("heading", { name, exact: true }));
    await owner.getByRole("button", { name: "签发管理员邀请" }).click();
    await visible(owner.getByRole("button", { name: "完成并隐藏" }));
    await owner.getByRole("button", { name: "完成并隐藏" }).click();
    owner.once("dialog", (dialog) => dialog.accept());
    await owner.getByRole("button", { name: "作废邀请", exact: true }).click();
    await visible(owner.getByText("邀请已作废。", { exact: true }));
    await owner.getByRole("button", { name: "签发管理员邀请" }).click();
    const copyInvite = owner.getByRole("button", { name: "复制管理员邀请链接" });
    await visible(copyInvite);
    await copyInvite.click();
    const invitation = await owner.evaluate(() => navigator.clipboard.readText());
    assert.ok(invitation.startsWith(origin + "/web/organization-invite#token="));
    await owner.getByRole("button", { name: "完成并隐藏" }).click();
    await owner.getByRole("button", { name: "授权码", exact: true }).click();
    async function issueCode() {
      await owner.getByRole("button", { name: "生成授权码" }).click();
      const copy = owner.getByRole("button", { name: "复制授权码" });
      await visible(copy);
      await copy.click();
      const code = await owner.evaluate(() => navigator.clipboard.readText());
      assert.ok(code.length >= 30);
      await owner.getByRole("button", { name: "完成并隐藏" }).click();
      return code;
    }
    const activation = await issueCode();
    const invitee = { username: "orgweb" + slug.slice(4), password: "Te5t" + randomUUID() };
    await admin.goto(invitation);
    await admin.getByRole("button", { name: "受邀注册", exact: true }).click();
    await admin.getByLabel("账号", { exact: true }).fill(invitee.username);
    await admin.getByLabel("显示名称").fill("模拟机构测试管理员");
    await admin.getByLabel("密码", { exact: true }).fill(invitee.password);
    await admin.getByRole("button", { name: "注册并接受邀请" }).click();
    await visible(admin.getByRole("heading", { name: "授权码管理", exact: true }));
    await visible(admin.getByText("未激活", { exact: true }));
    assert.equal(new URL(admin.url()).hash, "");
    const redeem = async (code) => {
      await admin.getByLabel("激活码 / 续期码").fill(code);
      await admin.getByRole("button", { name: "提交授权码" }).click();
      await visible(admin.getByText("兑换成功，机构授权已更新。", { exact: true }));
    };
    await redeem(activation);
    await admin.reload();
    await admin.getByLabel("公开机构名称").fill("模拟新品牌 " + slug);
    await admin.getByLabel("分享文案").fill("本机构独立的公开课程");
    await admin.getByRole("button", { name: "保存品牌资料" }).click();
    await visible(admin.getByText("品牌资料已保存，公开页面已更新。"));
    const centered = await admin.locator(".admin-brand-link").evaluate((link) => {
      const text = link.querySelector("strong").getBoundingClientRect();
      const container = link.getBoundingClientRect();
      return Math.abs(text.x + text.width / 2 - container.x - container.width / 2) <= 2;
    });
    assert.equal(centered, true, "The fallback name is centered within the sidebar link");
    const upload = admin.getByLabel("从电脑选择 Logo");
    const sample = await readFile(new URL("../../apps/admin-web/public/assets/admin-brand-logo.png", import.meta.url));
    await upload.setInputFiles({ name: "synthetic-school-logo.png", mimeType: "image/png", buffer: sample });
    await admin.getByRole("button", { name: "上传 Logo", exact: true }).click();
    await visible(admin.getByText("Logo 已上传并用于网站展示。"));
    const logoPath = await admin.getByLabel("Logo 资源路径").inputValue();
    assert.match(logoPath, /^\/assets\/organization-logo\/web-[a-f0-9]{8}\/[a-f0-9]{64}\.png$/u);
    const imageResponse = await admin.request.get(origin + logoPath);
    assert.equal(imageResponse.headers()["content-type"], "image/png");
    assert.deepEqual(await imageResponse.body(), sample);
    assert.equal((await admin.request.get(origin + logoPath.replace("/" + slug + "/", "/" + users.b.slug + "/"))).status(), 404);
    await admin.reload();
    assert.equal(await admin.getByLabel("Logo 资源路径").inputValue(), logoPath);
    const sidebarLogo = admin.locator(".admin-brand-link img");
    assert.equal(await sidebarLogo.getAttribute("src"), logoPath);
    assert.ok(await sidebarLogo.evaluate(async (image) => {
      await image.decode();
      const logo = image.getBoundingClientRect(), link = image.parentElement.getBoundingClientRect();
      return image.naturalWidth > 0 && Math.abs(logo.x + logo.width / 2 - link.x - link.width / 2) <= 2;
    }));
    await admin.getByLabel("分享文案").fill("模拟机构品牌读回检查");
    await admin.getByRole("button", { name: "保存品牌资料" }).click();
    await visible(admin.getByText("品牌资料已保存，公开页面已更新。"));
    assert.equal(await admin.getByLabel("Logo 资源路径").inputValue(), logoPath);
    const publicPage = await adminContext.newPage();
    await publicPage.goto(origin + "/web/org/" + slug);
    await visible(publicPage.getByRole("heading", { name: "模拟新品牌 " + slug }));
    const publicLogo = publicPage.getByRole("img", { name: "机构标识" });
    assert.equal(await publicLogo.getAttribute("src"), logoPath);
    assert.ok(await publicLogo.evaluate(async (image) => { await image.decode(); return image.naturalWidth > 0; }));
    assert.equal(await publicPage.getByRole("heading", { name: "模拟新品牌 " + slug }).evaluate((heading) =>
      heading.getBoundingClientRect().height <= 2 * parseFloat(getComputedStyle(heading).lineHeight) + 1), true);
    await screenshot(publicPage, "organization-entry.png");
    await screenshot(admin, "organization-logo-desktop.png");
    await admin.setViewportSize({ width: 390, height: 844 });
    assert.equal(await admin.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await screenshot(admin, "organization-logo-mobile.png");
    await admin.setViewportSize({ width: 1280, height: 720 });
    await publicPage.close();
    await owner.reload();
    await owner.getByLabel("搜索机构").fill(slug);
    await owner.getByRole("button", { name: "搜索", exact: true }).click();
    await owner.getByRole("button", { name: "管理" + name, exact: true }).click();
    await owner.getByRole("button", { name: "授权码", exact: true }).click();
    const statusFilter = owner.getByLabel("筛选状态");
    const redeemed = await statusFilter.locator('option[value="REDEEMED"]').innerText();
    await statusFilter.focus();
    await owner.getByRole("button", { name: "自定义选项" }).click();
    const choices = owner.getByRole("dialog", { name: "自定义选项" });
    await choices.getByLabel("查找选项").fill(redeemed);
    await choices.getByRole("button", { name: "置顶" + redeemed, exact: true }).click();
    await visible(choices.getByRole("button", { name: "取消置顶" + redeemed, exact: true }));
    await choices.getByRole("button", { name: redeemed, exact: true }).click();
    assert.equal(await statusFilter.inputValue(), "REDEEMED");
    await visible(owner.getByText(/激活码 ····/));
    assert.equal(await owner.getByRole("button", { name: "作废码", exact: true }).count(), 0);
    const renewal = await issueCode();
    await admin.reload();
    await redeem(renewal);
    await visible(admin.getByText("60 天", { exact: true }));
    await issueCode();
    await owner.getByLabel("筛选状态").selectOption("UNUSED");
    owner.once("dialog", (dialog) => dialog.accept());
    await owner.getByRole("button", { name: "作废码", exact: true }).click();
    await visible(owner.getByText("授权码已作废。", { exact: true }));
    await owner.getByRole("button", { name: "管理员邀请", exact: true }).click();
    await visible(owner.getByText(/已接受/));
    await owner.getByRole("button", { name: "授权调整", exact: true }).click();
    await visible(owner.getByRole("heading", { name: "调整机构授权" }));
    async function state(action, label) {
      await owner.getByRole("combobox", { name: /操作/ }).selectOption(action);
      if (action === "CONFIGURE") await owner.getByLabel("费用管理", { exact: true }).uncheck();
      await owner.getByLabel("操作原因").fill("模拟验收记录");
      owner.once("dialog", (d) => d.accept());
      const wait = issue(owner, "/state");
      await owner.getByRole("button", { name: "确认" + label, exact: true }).click();
      assert.equal((await wait).status(), 200);
      await visible(owner.getByText("机构授权已更新。", { exact: true }));
    }
    await state("CONFIGURE", "调整套餐");
    await admin.reload();
    await visible(
      admin
        .locator("dt")
        .filter({ hasText: "已开通功能" })
        .locator("+ dd")
        .filter({ hasText: "基础业务、教师上下班考勤" }),
    );
    await state("SUSPEND", "暂停");
    assert.equal((await admin.request.get(origin + logoPath)).status(), 404);
    const legacy = await adminContext.newPage();
    await legacy.goto(origin + "/home?slug=" + slug);
    await visible(legacy.getByText("机构服务暂不可用，请联系机构负责人。"));
    assert.equal(new URL(legacy.url()).searchParams.get("slug"), slug);
    assert.equal(
      (
        await legacy.goto(
          origin + "/web/visitor/contact?slug=" + slug + "&public_ref=" + users.a.publicRef,
        )
      ).status(),
      404,
    );
    await legacy.goto(origin + "/?public_ref=" + users.b.publicRef);
    await visible(legacy.getByRole("heading", { name: users.b.name }));
    await legacy.goto(origin + "/home");
    await legacy.waitForURL("**/home");
    await legacy.close();
    await admin.reload();
    await visible(admin.getByText("已暂停", { exact: true }));
    assert.equal(await admin.getByLabel("激活码 / 续期码").count(), 0);
    await state("RESUME", "恢复");
    await admin.reload();
    await visible(admin.getByText("使用中", { exact: true }));
    await state("REVOKE", "撤销");
    await state("REAUTHORIZE", "重新授权");
    await admin.reload();
    await visible(admin.getByText("未激活", { exact: true }));
    await owner.getByRole("button", { name: "授权审计", exact: true }).click();
    await visible(owner.getByText(/原因 模拟验收记录/));
    const multiContext = await browser.newContext(),
      multi = await multiContext.newPage();
    await login(multi, users.multi);
    await visible(multi.getByRole("heading", { name: "选择机构" }));
    await multi.getByRole("listitem").filter({ hasText: users.a.name }).getByRole("button").click();
    await multi.waitForURL("**/admin/institution");
    await multi.goto(origin + "/admin/account");
    await visible(multi.locator("#admin-account-tenant"));
    assert.equal(await multi.locator("#admin-account-tenant").inputValue(), users.a.name);
    assert.doesNotMatch(await multi.locator("main").innerText(), /申请所属机构|机构范围 [0-9a-f]{8}/i);
    await multi.goto(origin + "/web/org/" + users.a.slug);
    await multi.getByRole("link", { name: "进入成员工作台", exact: true }).click();
    await multi.waitForURL("**/admin/institution");
    const wrongOrganization = await multi.request.get(
      origin + "/web/workspace?organization=" + encodeURIComponent(users.b.publicRef),
      { maxRedirects: 0 },
    );
    assert.equal(wrongOrganization.status(), 307);
    assert.equal(new URL(wrongOrganization.headers().location, origin).pathname, "/web/organizations");
    assert.equal(await multi.getByRole("navigation", { name: "机构服务" }).count(), 0);
    await multi.getByRole("button", { name: "内部管理", exact: true }).click();
    await visible(multi.getByRole("link", { name: "授权码管理", exact: true }));
    await multi.getByRole("link", { name: "授权码管理", exact: true }).click();
    await multi.waitForURL("**/admin/licensing");
    const oldPage = await multiContext.newPage();
    const readMarker = "synthetic-pending-organization-read";
    await oldPage.addInitScript((marker) => {
      const send = window.fetch.bind(window);
      window.fetch = (input, init) => {
        if (input instanceof Request && input.headers.has(marker)) {
          input.signal.addEventListener("abort", () => sessionStorage.setItem(marker, "aborted"), { once: true });
        }
        return send(input, init);
      };
    }, readMarker);
    await oldPage.goto(origin + "/admin/institution");
    await oldPage.goto(origin + "/admin/licensing");
    await visible(oldPage.getByLabel("激活码 / 续期码"));
    const authorizedRead = Promise.withResolvers();
    const releaseRead = Promise.withResolvers();
    await oldPage.route("**/api/admin/me", async (route) => {
      if (!(readMarker in route.request().headers())) return route.continue();
      const upstream = await route.fetch();
      try {
        authorizedRead.resolve(upstream.status());
        await releaseRead.promise;
        await route.fulfill({ response: upstream });
      } finally {
        await upstream.dispose();
      }
    });
    try {
      await oldPage.evaluate((marker) => {
        void window.fetch("/api/admin/me", { headers: { [marker]: "1" } }).catch(() => {});
      }, readMarker);
      assert.equal(await authorizedRead.promise, 200);
      await multi.getByRole("link", { name: "选择机构", exact: true }).click();
      await multi.getByRole("listitem").filter({ hasText: users.b.name }).getByRole("button").click();
      await oldPage.waitForURL("**/web/parent/home", { timeout: 20000 });
      assert.equal(await oldPage.evaluate((marker) => sessionStorage.getItem(marker), readMarker), "aborted");
    } finally {
      releaseRead.resolve();
    }
    await multi.waitForURL("**/web/parent/home");
    await visible(multi.locator('[data-workspace-role="parent"]'));
    await multi.goto(origin + "/web/org/" + users.b.slug);
    await multi.getByRole("link", { name: "进入成员工作台", exact: true }).click();
    await multi.waitForURL("**/web/parent/home");
    await oldPage.goBack();
    await visible(oldPage.locator('[data-workspace-role="parent"]'));
    assert.equal(await oldPage.getByLabel("激活码 / 续期码").count(), 0);
    assert.equal(await multi.getByRole("link", { name: "平台所有者后台" }).count(), 0);
    assert.equal(await multi.getByRole("link", { name: "授权码管理" }).count(), 0);
    await multi.goto(origin + "/admin/owner");
    await multi.waitForURL("**/admin/owner/login");
    await visible(multi.getByRole("heading", { name: "平台所有者登录" }));
    await multi.goto(origin + "/web/org");
    assert.ok(await multi.locator("main h1").count());
    const teacherContext = await browser.newContext(),
      teacher = await teacherContext.newPage();
    await login(teacher, users.teacher);
    await visible(teacher.locator('[data-workspace-role="staff"]'));
    const menu = teacher.getByRole("navigation", { name: "老师任务" });
    await visible(menu);
    assert.equal(await teacher.locator("[data-staff-workbench-state] a[href='/web/staff/students']").count(), 0);
    assert.ok(await menu.evaluate((element) => element.getBoundingClientRect().bottom <= document.querySelector("main h1").getBoundingClientRect().top));
    const first = menu.locator("a").first();
    const second = menu.locator("a").nth(1);
    const secondUrl = await second.getAttribute("href");
    await first.focus();
    await first.press("Alt+ArrowRight");
    await teacher.reload();
    await teacher.waitForFunction((url) => document.querySelector('nav[aria-label="老师任务"] a')?.getAttribute("href") === url, secondUrl);
    await first.hover();
    await teacher.mouse.down();
    await visible(menu.locator("a[data-moving]"));
    await teacher.mouse.up();
    await second.click();
    await teacher.waitForFunction((url) => document.querySelector('nav[aria-label="老师任务"] a:nth-of-type(2)')?.getAttribute("href") === url, secondUrl);
    await teacher.goto(origin + "/web/account");
    await visible(teacher.getByText("所属机构", { exact: true }).first());
    assert.equal(await teacher.locator("#account-tenant").inputValue(), users.a.name);
    assert.doesNotMatch(await teacher.locator("main").innerText(), /申请所属机构|机构范围 [0-9a-f]{8}/i);
    await teacher.goto(origin + "/web/org/" + users.a.slug);
    await teacher.getByRole("link", { name: "进入成员工作台", exact: true }).click();
    await teacher.waitForURL("**/web/staff/workbench");
    assert.equal(await teacher.getByRole("link", { name: "授权码管理" }).count(), 0);
    assert.equal(await teacher.getByRole("link", { name: "平台所有者后台" }).count(), 0);
    await teacher.goto(origin + "/admin/licensing");
    await visible(teacher.locator('[data-workspace-role="staff"]'));
    assert.equal(await teacher.getByLabel("激活码 / 续期码").count(), 0);
    await owner.setViewportSize({ width: 390, height: 844 });
    const search = owner.getByLabel("搜索机构");
    await search.fill(slug);
    await search.press("Enter");
    await visible(owner.getByRole("button", { name: "管理" + name, exact: true }));
    assert.ok(
      await owner.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
      "owner controls fit a narrow screen",
    );
    await owner.goto(origin + "/admin/owner");
    const secondSlug = slug + "-two";
    const secondName = "模拟机构 " + secondSlug;
    await owner.locator("summary").filter({ hasText: "新建机构" }).click();
    await owner.getByLabel("机构名称", { exact: true }).fill(secondName);
    await owner.getByLabel("网址标识").fill(secondSlug);
    await owner.getByRole("button", { name: "创建机构", exact: true }).click();
    await visible(owner.getByRole("heading", { name: secondName, exact: true }));
    await owner.getByRole("button", { name: "签发管理员邀请" }).click();
    await copyInvite.click();
    const secondInvitation = await owner.evaluate(() => navigator.clipboard.readText());
    assert.ok(secondInvitation.startsWith(origin + "/web/organization-invite#token="));
    await owner.getByRole("button", { name: "完成并隐藏" }).click();

    const returning = await (await browser.newContext()).newPage();
    await returning.goto(secondInvitation);
    await returning.getByRole("button", { name: "使用已有账号" }).click();
    await returning.getByLabel("账号", { exact: true }).fill(invitee.username);
    await returning.getByLabel("密码", { exact: true }).fill(invitee.password);
    await returning.getByRole("button", { name: "登录并接受邀请" }).click();
    await visible(returning.getByRole("heading", { name: "授权码管理", exact: true }));
    await visible(returning.getByText(secondName, { exact: true }));
    await returning.getByRole("link", { name: "选择机构", exact: true }).click();
    const institutions = returning.getByRole("listitem");
    await visible(institutions.filter({ hasText: secondName }));
    assert.equal(await institutions.count(), 2);
    await owner.getByRole("button", { name: "退出平台", exact: true }).click();
    await owner.waitForURL("**/admin/owner/login");
    assert.equal((await owner.request.get(origin + "/api/admin/licensing/owner/organizations")).status(), 401);
  },
);
