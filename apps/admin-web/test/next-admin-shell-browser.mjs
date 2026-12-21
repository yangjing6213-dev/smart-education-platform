import { websiteRoleFixture } from "../../../tests/e2e/helpers/website-role-fixture.mjs";
import { queues } from "../src/app/admin/workbench/queue-summary.ts";
import { localProductionSite } from "../../../tests/e2e/helpers/organization-licensing-site.mjs";
import { beijingMonth } from "../src/app/admin/teacher-attendance/attendance-client.ts";
import { createServer as createHttpServer } from "node:http";
/* global Buffer, console, document, fetch, getComputedStyle, HTMLElement, process, structuredClone, URL, window */

import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { chromium } from "playwright";

const packageRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const routesPath = resolve(packageRoot, "src/app/admin-routes.ts");
const catchAllPagePath = resolve(packageRoot, "src/app/admin/[[...segments]]/page.page.tsx");
const fixtureOrganization = {
  id: "a11ce000-abcd-4000-8000-000000000064",
  slug: "synthetic-admin-school",
  name: "模拟管理校区",
  publicRef: "synthetic-admin-public",
  role: "INSTITUTION_ADMIN",
};
const fixtureCampusId = "00000000-0000-4000-8000-000000000065";
const originalOrganization = {
  ...fixtureOrganization,
  id: "a11ce000-abcd-4000-8000-000000000099",
  slug: "synthetic-original-school",
  name: "模拟原同芯校区",
  publicRef: "synthetic-original-public",
};
function fixtureAdminIdentity(campusDirectory = false, organization = fixtureOrganization) {
  const identity = websiteRoleFixture("admin");
  return {
    ...identity,
    memberships: identity.memberships.map((membership) => ({
      ...membership,
      tenant_id: organization.id,
      campus_ids: [fixtureCampusId],
    })),
    features: { campus_directory: campusDirectory },
  };
}
const expectedRoutes = [
  ["/admin/workbench", "管理员工作台"],
  ["/admin/institution", "校区概览"],
  ["/admin/learning", "学习辅助"],
  ["/admin/usage-guide", "使用指导"],
  ["/admin/home-content", "首页展示"],
  ["/admin/parent-reviews", "家长评价审核"],
  ["/admin/public-teachers", "教师团队"],
  ["/admin/meals", "餐食", "餐食内容管理"],
  ["/admin/fees", "费用管理"],
  ["/admin/student-transfers", "学生转班审核"],
  ["/admin/guides", "校区管理规范"],
  ["/admin/resources", "校区资源"],
  ["/admin/statistics", "运营统计"],
  ["/admin/learning-safety", "学习安全汇总"],
  ["/admin/classes", "班级清单"],
  ["/admin/growth-trail", "今日成长轨迹"],
  ["/admin/points", "积分管理"],
  ["/admin/teacher-attendance", "考勤管理"],
  ["/admin/campus-people", "校区名单"],
  ["/admin/staff-credentials", "资格证管理"],
  ["/admin/staff-operations", "老师工作管理"],
  ["/admin/staff-tasks", "任务分派与检查"],
  ["/admin/staff-daily-review", "老师工作日报"],
  ["/admin/monthly-feedback-review", "班级月度总结审核"],
  ["/admin/child-monthly-review", "孩子月报审核"],
  ["/admin/audit-logs", "审计日志"],
  ["/admin/privacy-requests", "隐私申请审核"],
  ["/admin/binding-review", "家长关系审核"],
  ["/admin/consent-review", "数据授权复核", "数据授权与留存复核"],
  ["/admin/leave-review", "请假审核"],
  ["/admin/care-record-review", "成长日报审核", "成长记录审核与发布"],
  ["/admin/notice-review", "通知审核", "通知审核与发布"],
  ["/admin/supply-request-review", "物资申请审核"],
  ["/admin/pickup-review", "接送异常处理"],
  ["/admin/health-incident-review", "健康异常审核", "健康异常审核与发布"],
  ["/admin/platform-operations", "平台运营"],
  ["/admin/accounts", "账号管理"],
  ["/admin/model-providers", "模型供应商"],
  ["/admin/licensing", "授权码管理"],
  ["/admin/account", "我的账号"],
];
const expectedNavigationGroups = [
  {
    label: "日常运营",
    hrefs: [
      "/admin/workbench",
      "/admin/institution",
      "/admin/learning",
      "/admin/accounts",
      "/admin/usage-guide",
      "/admin/staff-tasks",
      "/admin/classes",
      "/admin/growth-trail",
      "/admin/points",
      "/admin/teacher-attendance",
      "/admin/campus-people",
      "/admin/fees",
      "/admin/resources",
    ],
  },
  {
    label: "审核管理",
    hrefs: [
      "/admin/leave-review",
      "/admin/staff-daily-review",
      "/admin/care-record-review",
      "/admin/pickup-review",
      "/admin/health-incident-review",
      "/admin/notice-review",
      "/admin/binding-review",
      "/admin/supply-request-review",
      "/admin/parent-reviews",
      "/admin/student-transfers",
    ],
  },
  {
    label: "月度与统计",
    hrefs: [
      "/admin/monthly-feedback-review",
      "/admin/child-monthly-review",
      "/admin/statistics",
      "/admin/learning-safety",
    ],
  },
  {
    label: "展示内容管理",
    hrefs: [
      "/admin/home-content",
      "/admin/public-teachers",
      "/admin/meals",
    ],
  },
  {
    label: "内部管理",
    hrefs: [
      "/admin/licensing",
      "/admin/guides",
      "/admin/staff-credentials",
      "/admin/staff-operations",
      "/admin/consent-review",
      "/admin/privacy-requests",
      "/admin/audit-logs",
      "/admin/model-providers",
      "/admin/platform-operations",
      "/admin/account",
    ],
  },
];
const activityStamp = "2026-10-10T09:00:00.000Z";
const campusContentFixture = {
  media: [
    { id: "00000000-0000-4000-8000-000000000702", title: "教师介绍占位图", state: "REFERENCED" },
    { id: "00000000-0000-4000-8000-000000000703", title: "活动封面占位图", state: "AVAILABLE" },
  ].map((row) => ({
    ...row, mime: "image/png", sizeBytes: 90, checksum: "a".repeat(64),
    version: 1, expiresOn: null, updatedAt: activityStamp, references: [],
  })),
  activities: [
    { id: "00000000-0000-4000-8000-000000000704", title: "科学小实验", version: 2, status: "PUBLISHED" },
    { id: "00000000-0000-4000-8000-000000000705", title: "阅读分享", version: 1, status: "DRAFT" },
  ].map(({ status, ...record }) => {
    const fields = { ...record, summary: "模拟活动简介", body: "模拟活动内容", startDate: "2026-10-10", endDate: "2026-10-10", location: "虚构校区", images: [] };
    return {
      id: record.id, version: record.version, status, updatedAt: activityStamp,
      draft: { ...fields, privateNotes: "" },
      published: status === "PUBLISHED" ? { ...fields, publishedAt: activityStamp } : null,
    };
  }),
};
const browserRouteOrder = [
  expectedRoutes.find(([href]) => href === "/admin/monthly-feedback-review"),
  ...expectedRoutes.filter(([href]) => href !== "/admin/monthly-feedback-review" && href !== "/admin/platform-operations"),
];

test("Next admin navigation preserves existing destinations and adds migrated staff workflows", async () => {
  assert.ok(existsSync(routesPath), "Next admin route registry must be present.");
  const source = await readFile(routesPath, "utf8");
  const actualRoutes = [
    ...source.matchAll(/\{\s*href:\s*"([^"]+)"\s*,\s*label:\s*"([^"]+)"\s*\}/gu),
  ].map(([, href, label]) => [href, label]);

  assert.deepEqual(
    actualRoutes,
    expectedRoutes.map(([href, label]) => [href, label]),
  );
});

async function launchAdminBrowser(t, {
  legacy = false,
  platformOwner = false,
  campusDirectory = false,
  organization = fixtureOrganization,
  websiteRef = originalOrganization.publicRef,
  configuredBrand = { name: organization.name },
} = {}) {
  const token = "u".repeat(43);
  const license = {
    organizationId: organization.id,
    name: organization.name,
    status: "ACTIVE",
    plan: "STANDARD",
    features: ["core", "fees", "attendance"],
    endsAt: new Date(Date.now() + 90 * 86_400_000).toISOString(),
    remainingDays: 90,
    contact: "",
    brand: configuredBrand,
  };
  let platformUpstreamEndRows = 0;
  const upstream = createHttpServer((req, res) => {
    if (req.method === "GET" && req.url === "/admin/platform-operations") {
      const started = Date.now();
      const observeEnd = event => {
        if (platformUpstreamEndRows >= 64) return;
        platformUpstreamEndRows += 1;
        console.log("[admin-platform-upstream-end] " + JSON.stringify({
          method: "GET", pathname: "/admin/platform-operations", event,
          elapsedMs: Math.max(0, Date.now() - started),
          writableEnded: res.writableEnded, writableFinished: res.writableFinished,
        }));
      };
      res.once("finish", () => observeEnd("finish"));
      res.once("close", () => observeEnd("close"));
    }
    res.setHeader("content-type", "application/json");
    if (platformOwner && req.url === "/licensing/owner/context" && req.headers.authorization === "Bearer " + "o".repeat(43)) {
      res.writeHead(200);
      return res.end(JSON.stringify({ data: { owner: true } }));
    }
    const publicEntry = req.url === "/licensing/public/" + organization.slug ||
      (req.url === "/licensing/public-entry" && organization.id === originalOrganization.id);
    if (req.method === "GET" && publicEntry) {
      const { id, slug, name, publicRef } = organization;
      res.writeHead(200);
      return res.end(JSON.stringify({ data: { id, slug, name, publicRef, available: true, brand: configuredBrand } }));
    }
    const selected = req.headers["x-organization-selection"];
    if (selected !== undefined && selected !== organization.id) {
      res.writeHead(403);
      return res.end(JSON.stringify({ error: { code: "ORGANIZATION_MEMBERSHIP_REQUIRED" } }));
    }
    if (["/licensing/context", "/licensing/status", "/licensing/history"].includes(req.url)) {
      if (req.method !== "GET" || req.headers.authorization !== "Bearer " + token) {
        res.writeHead(401);
        return res.end(JSON.stringify({ error: { code: "UNAUTHENTICATED" } }));
      }
      const data = req.url === "/licensing/context"
        ? { owner: false, organizations: [organization], selectedId: organization.id }
        : req.url === "/licensing/status" ? license : [];
      res.writeHead(200);
      return res.end(JSON.stringify({ data }));
    }
    if (req.url === "/me" && req.headers.authorization === "Bearer " + token) {
      res.writeHead(200);
      res.end(JSON.stringify({ data: fixtureAdminIdentity(campusDirectory, organization) }));
    } else if (["/admin/platform-operations/access", "/admin/platform-operations"].includes(req.url) && req.headers.authorization === "Bearer " + token) {
      res.writeHead(403); res.end(JSON.stringify({ error: { code: "FORBIDDEN" } }));
    } else if (req.url === "/identity/account" && req.headers.authorization === "Bearer " + token) {
      res.writeHead(200); res.end(JSON.stringify({data:{
        actor_id:"00000000-0000-4000-8000-000000000041",username:"fixture.admin",display_name:"虚构受限管理员",account_status:"ACTIVE",
        memberships:[{tenant_id:organization.id,campus_ids:[fixtureCampusId],status:"ACTIVE",capabilities:["memberships:manage"]}]
      }}));
    } else { res.writeHead(404); res.end(JSON.stringify({ error: { code: "NOT_FOUND" } })); }
  });
  await new Promise(ok => upstream.listen(0, "127.0.0.1", ok));
  t.after(() => new Promise(ok => { upstream.closeAllConnections(); upstream.close(ok); }));
  const baseUrl = await localProductionSite(t, "http://127.0.0.1:" + upstream.address().port,
    websiteRef, { legacyAdmin: legacy });
  const actual = await chromium.launch({ headless: true, executablePath: process.env.ADMIN_WEB_BROWSER });
  t.after(() => actual.close());
  const newContext = async options => {
    const context = await actual.newContext(options);
    await context.addCookies(platformOwner ? [
      { name: "student_care_platform_owner_session", value: "o".repeat(43), url: baseUrl, httpOnly: true },
    ] : [
      { name: "student_care_session", value: token, url: baseUrl, httpOnly: true },
      { name: "student_care_org", value: organization.id, url: baseUrl, httpOnly: true },
    ]);
    return context;
  };
  const browser = {
    newContext,
    newPage: async options => (await newContext(options)).newPage(),
  };
  return { browser, baseUrl, nextMode: legacy ? "dev" : "production" };
}

test("care and health review confirmations are bound to one record and expire on refresh", async (t) => {
  const { browser, baseUrl } = await launchAdminBrowser(t);
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const identity = fixtureAdminIdentity();
  identity.memberships[0].capabilities.push("care:review", "care:publish", "health:review", "health:publish");
  await page.route("**/api/admin/me", route => route.fulfill({ json: { data: identity } }));
  for (const [path, endpoint, rowSelector, refreshLabel] of [
    ["care-record-review", "care-records", "[data-care-review-row]", "刷新记录"],
    ["health-incident-review", "health-incidents", "[data-health-incident-row]", "刷新审核列表"],
  ]) {
    const records = ["模拟学生甲", "模拟学生乙"].map((name, i) => {
      const id = "11111111-1111-4111-8111-11111111111" + i;
      const common = { id, status: "SUBMITTED", version: 1, published: false };
      return endpoint === "health-incidents" ? {
        ...common, student_label: name, created_by_label: "模拟老师", observation_label: "需要跟进",
      } : {
        ...common, student_display_ref: name, class_ref: "模拟班级", service_date: "2026-10-18",
        publication_version: 0, updated_at: "2026-10-19T01:00:00.000Z", actions: ["review"],
        values: { arrival: "ARRIVED_AS_PLANNED", homework: "COMPLETED", meal: "FINISHED",
          rest: "RESTED", activity: "PARTICIPATED", wellbeing: "ROUTINE" },
      };
    });
    await page.route("**/api/admin/staff/" + endpoint, route => {
      assert.equal(route.request().method(), "GET");
      return route.fulfill({ json: { data: records } });
    });
    await page.goto(baseUrl + "/admin/" + path);
    const rows = page.locator(rowSelector);
    const actions = rows.getByRole("button", { name: "审核通过" });
    const actionLocks = () => actions.evaluateAll(buttons => buttons.map(button => button.disabled));
    await actions.nth(1).waitFor();
    assert.deepEqual(await actionLocks(), [true, true]);
    await rows.first().getByRole("checkbox").check();
    assert.deepEqual(await actionLocks(), [false, true]);
    await rows.nth(1).getByRole("checkbox").check();
    assert.deepEqual(await actionLocks(), [true, false]);
    await page.getByRole("button", { name: refreshLabel, exact: true }).click();
    await actions.nth(1).waitFor();
    assert.deepEqual(await actionLocks(), [true, true]);
    assert.equal(await rows.getByRole("checkbox", { checked: true }).count(), 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    if (endpoint === "health-incidents") {
      records[0].status = "CONFIRMED";
      await page.getByRole("button", { name: refreshLabel, exact: true }).click();
      const summary = rows.first().locator("[data-health-incident-summary]");
      await summary.waitFor();
      const api = JSON.parse(await readFile(resolve(packageRoot, "../../packages/contracts/openapi/v1.json"), "utf8"));
      const labels = api.components.schemas.HealthIncidentParentProjection.properties.parentSummary.enum;
      assert.deepEqual(
        await summary.locator("option").evaluateAll(options => options.map(option => [option.value, option.textContent])),
        [["FOLLOW_UP_IN_PROGRESS", labels[0]], ["FOLLOW_UP_COMPLETED", labels[1]], ["PLEASE_CHECK_PAGE_LATER", labels[2]]],
      );
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    }
  }
});

test("owner keeps authorization changes tied to the selected institution, even during search", async (t) => {
  const { browser, baseUrl } = await launchAdminBrowser(t, { platformOwner: true });
  const page = await browser.newPage({ viewport: { width: 1365, height: 900 } });
  const organizations = [fixtureOrganization, originalOrganization].map((row, i) => ({
    id: row.id, name: i ? "模拟乙机构" : "模拟甲机构", slug: row.slug, status: "ACTIVE",
    endsAt: "2032-02-08T00:00:00Z", features: ["core"], brand: {},
  }));
  let mutations = 0;
  await page.route("**/api/admin/licensing/owner/organizations**", route => {
    const url = new URL(route.request().url());
    if (route.request().method() !== "GET") {
      mutations++;
      return route.abort();
    }
    const [, id, part] = url.pathname.split("/organizations").at(-1).split("/");
    const row = organizations.find(org => org.id === id);
    const data = !id ? organizations.filter(org => org.name.includes(url.searchParams.get("q") || ""))
      : !part ? { ...row, organizationId: id }
      : part === "entry-code" ? { path: "pages/home/index", officialCodeAvailable: false } : [];
    return route.fulfill({ json: { data } });
  });
  await page.goto(baseUrl + "/admin/owner");
  await page.getByRole("button", { name: "管理模拟甲机构" }).click();
  await page.getByRole("heading", { name: "模拟甲机构" }).waitFor();
  await page.getByLabel("搜索机构").fill("乙");
  await page.getByRole("button", { name: "搜索", exact: true }).click();
  await page.getByRole("heading", { name: "模拟甲机构" }).waitFor({ state: "detached" });
  const open = page.getByRole("button", { name: "管理模拟乙机构" });
  await open.click();
  await page.getByRole("heading", { name: "模拟乙机构" }).waitFor();
  await page.getByRole("button", { name: "授权调整" }).click();
  await page.getByRole("combobox", { name: "操作", exact: true }).selectOption("SUSPEND");
  await page.getByLabel("操作原因").fill("模拟核对");
  let confirmation;
  page.once("dialog", async dialog => { confirmation = dialog.message(); await dialog.dismiss(); });
  await page.getByRole("button", { name: "确认暂停", exact: true }).click();
  assert.match(confirmation, /模拟乙机构.*暂停.*2032.*基础业务/s);
  assert.equal(mutations, 0);
  for (const width of [1365, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    if (process.env.ADMIN_NEXT_EVIDENCE_DIR) {
      const evidence = resolve(process.env.ADMIN_NEXT_EVIDENCE_DIR);
      await mkdir(evidence, { recursive: true });
      await page.screenshot({ path: resolve(evidence, "owner-" + width + ".png"), fullPage: true });
    }
  }
  await page.getByRole("button", { name: "返回机构列表" }).click();
  await open.waitFor();
});

test("Microsoft YaHei takes priority across admin pages with a local OPPO Sans fallback and license link", { timeout: 90000 }, async (t) => {
  const { browser, baseUrl } = await launchAdminBrowser(t);
  const page = await browser.newPage({ viewport: { width: 1365, height: 900 } });
  const screenshots = process.env.ADMIN_WEB_FONT_EVIDENCE_DIR
    ? resolve(process.env.ADMIN_WEB_FONT_EVIDENCE_DIR)
    : resolve(packageRoot, "../../artifacts/rc-a1641/run/admin-font");
  try {
    await mkdir(screenshots, { recursive: true });
    await page.goto(`${baseUrl}/admin/login`, { waitUntil: "networkidle" });
    const loadFallback = () => page.evaluate(async () => {
      await document.fonts.load('400 16px "OPPO Sans 4.0"');
      await document.fonts.ready;
    });
    await loadFallback();
    const loginFont = await page.evaluate(() => ({
      family: getComputedStyle(document.body).fontFamily,
      loaded: document.fonts.check('400 16px "OPPO Sans 4.0"'),
      faces: Array.from(document.fonts).filter((face) => face.family === "OPPO Sans 4.0").map((face) => face.status),
      attribution: Boolean(document.querySelector('a[href="/web/visitor/terms"]')),
    }));
    assert.match(loginFont.family, /^"Microsoft YaHei".*"OPPO Sans 4\.0"/u);
    assert.equal(loginFont.loaded, true, "Standalone admin login must load the local OPPO Sans font.");
    assert.ok(loginFont.faces.includes("loaded"), "Standalone admin login must finish loading the bundled OPPO Sans face.");
    assert.equal(loginFont.attribution, true, "Standalone admin login must link to its font attribution and license.");
    await page.screenshot({ path: resolve(screenshots, "admin-login-desktop.png"), fullPage: true });

    await page.goto(`${baseUrl}/admin/institution`, { waitUntil: "load" });
    await page.getByRole("heading", { name: "校区概览", exact: true }).waitFor();
    await loadFallback();
    const workspaceFont = await page.evaluate(() => ({
      family: getComputedStyle(document.body).fontFamily,
      loaded: document.fonts.check('400 16px "OPPO Sans 4.0"'),
      faces: Array.from(document.fonts).filter((face) => face.family === "OPPO Sans 4.0").map((face) => face.status),
      attribution: Boolean(document.querySelector('a[href="/web/visitor/terms"]')),
    }));
    assert.match(workspaceFont.family, /^"Microsoft YaHei".*"OPPO Sans 4\.0"/u);
    assert.equal(workspaceFont.loaded, true, "Admin workspace must load the local OPPO Sans font.");
    assert.ok(workspaceFont.faces.includes("loaded"), "Admin workspace must finish loading the bundled OPPO Sans face.");
    assert.equal(workspaceFont.attribution, false, "The approved admin workspace omits the public footer; the standalone login retains the license link.");
    assert.equal(await page.locator(".site-footer").count(), 0, "Admin workspace must not render a footer.");
    assert.equal(await page.locator('#admin-navigation a[href="/admin/platform-operations"]').count(), 0, "An ordinary institution administrator must not receive platform-only navigation.");
    const license = await page.evaluate(async () => {
      const response = await fetch("/fonts/OPPO Sans 4.0 License Notice.txt");
      return { ok: response.ok, text: await response.text() };
    });
    assert.equal(license.ok, true, "Admin Web must serve the font license notice.");
    assert.match(license.text, /Copyright 2024 Guangdong OPPO Mobile Telecommunications Corp\., Ltd\./u);
    await page.screenshot({ path: resolve(screenshots, "admin-workspace-desktop.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await loadFallback();
    const mobileFont = await page.evaluate(() => ({
      family: getComputedStyle(document.body).fontFamily,
      loaded: document.fonts.check('400 16px "OPPO Sans 4.0"'),
    }));
    assert.match(mobileFont.family, /^"Microsoft YaHei".*"OPPO Sans 4\.0"/u);
    assert.equal(mobileFont.loaded, true, "Admin workspace must retain OPPO Sans on mobile.");
    await page.screenshot({ path: resolve(screenshots, "admin-workspace-mobile.png"), fullPage: true });
  } finally {
    await page.close();
  }
});

test("the campus overview header links to the website home independently of the institution brand", async (t) => {
  const { browser, baseUrl } = await launchAdminBrowser(t, { organization: fixtureOrganization });
  const page = await browser.newPage();
  await page.goto(baseUrl + "/admin/institution");
  const home = page.getByRole("link", { name: "网站首页", exact: true });
  await home.waitFor();
  assert.equal(await home.getAttribute("href"), "/home");
  assert.equal(await page.getByRole("link", { name: "模拟管理校区首页" }).getAttribute("href"), "/web/org/synthetic-admin-school");
});

test("Tongxin workbench presents the school brand, left-aligned search and internal license navigation", async (t) => {
  const { browser, baseUrl } = await launchAdminBrowser(t, {
    campusDirectory: true,
    organization: originalOrganization,
    configuredBrand: {},
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(baseUrl + "/admin/institution");
  await page.getByRole("heading", { name: "校区概览", exact: true }).waitFor();
  const home = page.getByRole("link", { name: "网站首页", exact: true });
  assert.equal(await home.getAttribute("href"), "/home");
  const brand = page.getByRole("link", { name: "同芯学园首页", exact: true });
  assert.equal(await brand.getAttribute("href"), "/home");
  const logo = brand.getByRole("img", { name: "同芯学园", exact: true });
  assert.ok(await logo.evaluate(async image => { await image.decode(); return image.naturalWidth > 0; }));
  assert.equal(await page.getByRole("navigation", { name: "机构服务" }).count(), 0);
  assert.equal(await page.getByRole("link", { name: "选择机构", exact: true }).count(), 0);
  const search = page.locator(".admin-workspace-bar .workspace-people-search");
  const title = await page.locator(".admin-workspace-bar > span").boundingBox();
  const position = await search.boundingBox();
  assert.ok(title && position && position.x - title.x - title.width <= 40, "Desktop search follows the left-hand title");
  await page.setViewportSize({ width: 390, height: 844 });
  const mobile = await search.boundingBox();
  const bar = await page.locator(".admin-workspace-bar").boundingBox();
  assert.ok(mobile && bar && mobile.x - bar.x <= 25, "Mobile search aligns to the workspace bar's left padding");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "内部管理", exact: true }).click();
  const historyResponse = page.waitForResponse(response =>
    response.url() === baseUrl + "/api/admin/licensing/history" && response.request().method() === "GET",
  );
  await page.locator("#admin-group-accounts-security").getByRole("link", { name: "授权码管理", exact: true }).click();
  const history = await historyResponse;
  assert.equal(history.status(), 200);
  assert.deepEqual(await history.json(), { data: [] });
  await page.waitForURL("**/admin/licensing");
  await page.getByRole("heading", { name: "授权码管理", exact: true }).waitFor();
  await page.getByRole("heading", { name: "同芯学园", exact: true }).waitFor();
  await page.getByLabel("激活码 / 续期码").waitFor();
});

test("workbench keeps square actions usable on narrow screens and retries only unavailable queues", async (t) => {
  const { browser, baseUrl } = await launchAdminBrowser(t, { campusDirectory: true, organization: originalOrganization });
  const page = await browser.newPage({ viewport: { width: 1365, height: 900 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  let bindingReads = 0;
  let empty = false;
  let urgent = false;
  let monthly = false;
  await page.route("**/api/admin/directory/campuses", route => route.fulfill({ json: { data: { campus_id: fixtureCampusId } } }));
  let nextOverride = {};
  await page.route("**/api/admin/workbench-summary", route => {
    assert.equal(route.request().headers()["x-workbench-summary"], "counts");
    const selected = route.request().headers()["x-workbench-queue"];
    const data = {};
    for (const { endpoint } of queues) {
      if (selected && selected !== endpoint) continue;
      if (endpoint === "staff/guardian-binding/applications") bindingReads++;
      const waiting = endpoint === "pickup-exceptions" && urgent ? 1
        : ["monthly-feedback","child-monthly-reports"].includes(endpoint) && monthly ? 1
        : endpoint === "staff/guardian-binding/applications" && !empty ? 1
        : endpoint === "staff/leave-requests" && !empty ? 2 : 0;
      data[endpoint] = {waiting, publish:0, oldest:null};
    }
    Object.assign(data, nextOverride);
    nextOverride = {};
    return route.fulfill({json:{data}});
  });
  await page.route("**/api/admin/identity/campuses", route => route.fulfill({
    json: { data: { campuses: [
      { id: fixtureCampusId, tenant_id: originalOrganization.id, name: "模拟东校区" },
      { id: "00000000-0000-4000-8000-000000000066", tenant_id: originalOrganization.id, name: "模拟西校区" },
    ], selected_id: fixtureCampusId } },
  }));
  await page.goto(baseUrl + "/admin/workbench");
  const pending = page.getByRole("region", { name: "审核待办", exact: true });
  const quickLinks = page.getByRole("region", { name: "常用工作", exact: true });
  await pending.getByText("共 3 项待处理").waitFor();
  await pending.getByText("11 类暂无待办").waitFor();
  const start = page.getByRole("link", { name: "开始处理" });
  assert.equal(await start.getAttribute("href"), "/admin/leave-review");
  await page.getByRole("combobox", { name: "当前校区" }).waitFor();
  const hero = page.locator("[data-page-hero]");
  assert.match(await hero.evaluate(node => getComputedStyle(node, "::after").backgroundImage), /reading\.webp/);
  assert.match(await pending.getByRole("listitem").first().innerText(), /请假审核/);
  const refresh = pending.getByRole("button", { name: "刷新待办", exact: true });
  assert.equal(await pending.getByRole("link", { name: "去处理，请假审核" }).getAttribute("href"), "/admin/leave-review");
  const illustration = await hero.evaluate(node => {
    const style = getComputedStyle(node, "::after");
    return { width: Number.parseFloat(style.width), direction: getComputedStyle(node).flexDirection };
  });
  assert.equal(illustration.direction, "row");
  assert.ok(illustration.width >= 220 && illustration.width <= 310);
  const originalSize = page.viewportSize();
  for (const width of [1365, 1280, 1024, 900, 768, 600, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    if (width < 900) await page.locator(".admin-sidebar").waitFor({ state: "hidden" });
    const inbox = page.getByRole("button", { name: "站内信息", exact: true });
    assert.equal(await inbox.count(), 1);
    assert.equal(await inbox.evaluate(button => getComputedStyle(button).position), "fixed");
    const message = await inbox.boundingBox();
    const right = width - message.x - message.width;
    const bottom = 900 - message.y - message.height;
    assert.ok(right >= 8 && right <= 32 && bottom >= 8 && bottom <= 32, "站内信息固定在右下角");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    for (const region of [hero, pending, quickLinks]) {
      assert.equal(await region.evaluate((node) => getComputedStyle(node).borderRadius), "0px");
      assert.deepEqual(await region.evaluate((node) => {
        const elements = [...node.querySelectorAll("button, a, summary")];
        return elements.filter((item) => getComputedStyle(item).borderRadius !== "8px").map((item) => item.tagName);
      }), []);
      assert.equal(await region.evaluate((node) => node.scrollWidth <= node.clientWidth), true);
    }
    const columns = await quickLinks.getByRole("link").evaluateAll((links) =>
      new Set(links.map((link) => link.getBoundingClientRect().left)).size);
    assert.equal(columns, (await quickLinks.boundingBox()).width >= 828 ? 4 : 2);
    if (process.env.ADMIN_NEXT_EVIDENCE_DIR) {
      const evidence = resolve(process.env.ADMIN_NEXT_EVIDENCE_DIR);
      await mkdir(evidence, { recursive: true });
      await page.screenshot({ path: resolve(evidence, "workbench-" + width + ".png"), fullPage: true, animations: "disabled" });
    }
  }
  await page.setViewportSize(originalSize);
  urgent = true;
  await refresh.click();
  await pending.getByText("共 4 项待处理").waitFor();
  assert.equal(await start.getAttribute("href"), "/admin/pickup-review");
  urgent = false;
  nextOverride = {"staff/leave-requests":"UNAVAILABLE"};
  await refresh.click();
  const retry = pending.getByRole("button", { name: "重试，请假审核" });
  await retry.waitFor();
  await pending.getByRole("link", { name: "去处理，家长关系审核" }).waitFor();
  await pending.getByText("已读取 1 项待处理").waitFor();
  const beforeRetry = bindingReads;
  await retry.click();
  await pending.getByRole("link", { name: "去处理，请假审核" }).waitFor();
  assert.equal(bindingReads, beforeRetry);
  nextOverride = {"staff/guardian-binding/applications":"FORBIDDEN"};
  await refresh.click();
  await quickLinks.locator('a[href="/admin/binding-review"]').waitFor({ state: "detached" });
  assert.equal(await pending.getByText("家长关系审核").count(), 0);
  empty = true;
  await refresh.click();
  await pending.getByText("查看全部审核入口").click();
  assert.equal(await pending.getByRole("link").count(), 13);
  assert.equal(await start.count(), 0);
  monthly = true;
  await refresh.click();
  await pending.getByText("共 2 项待处理").waitFor();
  for (const [title, path] of [["班级月度总结审核", "monthly-feedback-review"], ["孩子月报审核", "child-monthly-review"]]) {
    assert.equal(await pending.getByRole("link", { name: "去处理，" + title }).getAttribute("href"), "/admin/" + path);
  }
  monthly = false;
  nextOverride = {"daily-reports":{}};
  await refresh.click();
  await pending.getByRole("button", { name: "重试，老师工作日报" }).waitFor();
  await hero.getByText("部分待办读取失败").waitFor();
  assert.equal(await hero.getByText("暂无待办").count(), 0);
  const campus = page.getByRole("combobox", { name: "当前校区" });
  const draft = page.getByLabel("校区名称", { exact: true });
  let confirmation;
  await draft.fill("模拟待建校区");
  page.once("dialog", async dialog => { confirmation = dialog.message(); await dialog.dismiss(); });
  await campus.selectOption({ label: "模拟西校区" });
  assert.match(confirmation, /未保存/);
  assert.equal(await campus.inputValue(), fixtureCampusId);
  assert.equal(await draft.inputValue(), "模拟待建校区");
  assert.deepEqual(errors, []);
});

test("ordinary institution admin has no platform navigation or platform configuration", { timeout: 90000 }, async (t) => {
  const { browser, baseUrl } = await launchAdminBrowser(t);
  const page = await browser.newPage({ viewport: { width: 1365, height: 900 } });
  const { createHash } = await import("node:crypto");
  function createPlatformReadinessWitness(ownedPage, ownOrigin, now = () => Date.now()) {
    const started = now(), rows = [], byRequest = new WeakMap();
    let phase = "SETUP", droppedRequests = 0, diagnosticErrors = 0, failureHash = null;
    const elapsed = () => Math.max(0, Math.round(now() - started));
    const digest = value => createHash("sha256").update(String(value)).digest("hex");
    const rowFor = request => {
      if (byRequest.has(request)) return byRequest.get(request);
      const url = new URL(request.url());
      if (url.origin !== ownOrigin || url.hostname !== "127.0.0.1") return null;
      const method = request.method(), resourceType = request.resourceType();
      if (rows.length === 64 || url.pathname.length > 256 || !/^[A-Z]{1,16}$/.test(method) || !/^[a-z]{1,24}$/.test(resourceType)) {
        droppedRequests += 1; byRequest.set(request, null); return null;
      }
      const row = { method, pathname: url.pathname, resourceType, elapsedMs: elapsed(), status: null, finished: false, failureHash: null };
      rows.push(row); byRequest.set(request, row); return row;
    };
    const safe = action => value => { try { action(value); } catch { diagnosticErrors += 1; } };
    const listeners = [
      ["request", safe(request => { rowFor(request); })],
      ["response", safe(response => {
        const row = rowFor(response.request());
        if (row) {
          row.status = response.status();
          if (response.url() === ownOrigin + "/api/admin/platform-operations" && response.request().method() === "GET") {
            row.responseElapsedMs = elapsed();
            const headers = response.headers();
            row.responseHeaders = Object.fromEntries(["content-type", "content-length", "transfer-encoding", "content-encoding", "connection"].map(name =>
              [name, headers[name] === undefined ? null : String(headers[name]).slice(0, 256)]));
          }
        }
      })],
      ["requestfinished", safe(request => { const row = rowFor(request); if (row) row.finished = true; })],
      ["requestfailed", safe(request => { const row = rowFor(request); if (row) row.failureHash = digest(request.failure()?.errorText ?? "UNAVAILABLE"); })],
    ];
    for (const [event, listener] of listeners) ownedPage.on(event, listener);
    return {
      phase(value) {
        if (!["GOTO_DOMCONTENTLOADED", "EXPECTED_403", "DENIED_UI", "WAIT_NETWORKIDLE", "COMPLETE"].includes(value)) throw new Error("UNKNOWN_DIAGNOSTIC_PHASE");
        phase = value;
      },
      failed(error) { failureHash = digest(error?.message ?? error); },
      selectedByAssertion(response) {
        try {
          if (response.url() !== ownOrigin + "/api/admin/platform-operations" || response.request().method() !== "GET") return;
          const row = rowFor(response.request());
          if (row) { row.selectedByAssertion = true; row.selectedElapsedMs = elapsed(); }
        } catch { diagnosticErrors += 1; }
      },
      stop() {
        for (const [event, listener] of listeners) { try { ownedPage.off(event, listener); } catch { diagnosticErrors += 1; } }
        return { phase, elapsedMs: elapsed(), failureHash, droppedRequests, diagnosticErrors, requests: rows.map(row => ({ ...row })) };
      },
    };
  }
  const readinessWitness = createPlatformReadinessWitness(page, new URL(baseUrl).origin);
  try {
    const denied = page.waitForResponse((response) => response.url() === `${baseUrl}/api/admin/platform-operations` && response.request().method() === "GET");
    readinessWitness.phase("GOTO_DOMCONTENTLOADED");
    await page.goto(`${baseUrl}/admin/platform-operations`, { waitUntil: "domcontentloaded" });
    readinessWitness.phase("EXPECTED_403");
    const response = await denied;
    readinessWitness.selectedByAssertion(response);
    assert.equal(response.status(), 403);
    assert.equal("data" in await response.json(), false);
    readinessWitness.phase("DENIED_UI");
    await page.getByRole("status").filter({ hasText: "此功能仅供获授权的平台管理员使用，机构管理员无权访问。" }).waitFor();
    assert.equal(await page.getByRole("navigation", { name: "机构服务" }).count(), 0);
    assert.equal(await page.locator('#admin-group-accounts-security a[href="/admin/licensing"]').count(), 1);
    assert.equal(await page.getByRole("link", { name: "平台所有者后台" }).count(), 0);
    assert.equal(await page.locator('#admin-navigation a[href="/admin/platform-operations"]').count(), 0);
    assert.equal(await page.locator("[data-platform-tenant], [data-platform-case]").count(), 0);
    // The shared inbox has a dialog-close form even when platform access is denied.
    assert.equal(await page.locator('form:not(dialog.website-inbox-dialog > header > form[method="dialog"])').count(), 0);
    readinessWitness.phase("WAIT_NETWORKIDLE");
    await page.waitForLoadState("networkidle", { timeout: 30000 });
    readinessWitness.phase("COMPLETE");
  } catch (error) {
    readinessWitness.failed(error);
    throw error;
  } finally {
    console.log("[admin-platform-readiness] " + JSON.stringify(readinessWitness.stop()));
    await page.close();
  }
});

test("institution administrators can create, suspend, and restore managed accounts", async (t) => {
  const { browser, baseUrl } = await launchAdminBrowser(t);
  const page = await browser.newPage({ viewport: { width: 1365, height: 900 } });
  const tenantId = fixtureOrganization.id;
  const campusId = fixtureCampusId;
  const adminId = "00000000-0000-4000-8000-000000000066";
  let rows = [
    { actor_id: adminId, username: "admin.demo", display_name: "合成机构管理员", account_status: "ACTIVE", role: "INSTITUTION_ADMIN" },
    { actor_id: "00000000-0000-4000-8000-000000000067", username: "staff.demo", display_name: "合成老师", account_status: "ACTIVE", role: "STAFF" },
  ];
  const calls = [];
  const external = [];
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== baseUrl) {
      external.push(url.origin);
      return route.abort();
    }
    if (!url.pathname.startsWith("/api/admin/")) return route.continue();
    const method = route.request().method();
    calls.push({ method, path: url.pathname, query: url.search, body: route.request().postDataJSON() });
    if (url.pathname === "/api/admin/identity/campuses")
      return route.fulfill({json:{data:{campuses:[{id:campusId,tenant_id:tenantId,name:"虚构校区"}],selected_id:campusId}}});
    if (url.pathname === "/api/admin/directory")
      return route.fulfill({json:{data:{campus:{id:campusId,tenant_id:tenantId,name:"虚构校区"},classes:[{name:"虚构一班",status:"ACTIVE",version:1}],staff:[],students:[{
        id:"00000000-0000-4000-8000-000000000069",name:"虚构绑定学生",age:9,gender:"UNDISCLOSED",school:"虚构学校",grade:"三年级",class_ref:"虚构一班",care_type:"LUNCH",contacts:[],emergency_contact:{name:"",phone:""},record_status:"ACTIVE",version:1,attendance_status:"NORMAL",bound_guardians:[]
      }]}}});
    if (url.pathname === "/api/admin/identity/account")
      return route.fulfill({ json: { data: {
        actor_id: adminId,
        username: "admin.demo",
        display_name: "合成机构管理员",
        account_status: "ACTIVE",
        memberships: [{ tenant_id: tenantId, campus_ids: [campusId], status: "ACTIVE", capabilities: ["memberships:manage"] }],
      } } });
    if (url.pathname === "/api/admin/identity/managed-accounts" && method === "GET")
      return route.fulfill({ json: { data: rows } });
    if (url.pathname === "/api/admin/identity/managed-accounts" && method === "POST") {
      const body = route.request().postDataJSON();
      assert.deepEqual(Object.keys(body).sort(), ["campus_id", "display_name", "guardian", "password", "role", "username"]);
      if (calls.filter(call => call.method === "POST" && call.path === url.pathname).length === 1)
        return route.fulfill({ status: 409, json: { error: { code: "USERNAME_UNAVAILABLE" } } });
      assert.equal(body.campus_id,campusId);
      assert.deepEqual(body.guardian,{student_id:"00000000-0000-4000-8000-000000000069",relation:"母亲",phone:"00000000000",confirmed:true});
      const created = { actor_id: "00000000-0000-4000-8000-000000000068", username: body.username, display_name: body.display_name, account_status: "ACTIVE", role: body.role };
      rows = [...rows, created];
      return route.fulfill({ status: 201, json: { data: { ...created, password_hash: "must-not-render" } } });
    }
    if (/^\/api\/admin\/identity\/managed-accounts\/[0-9a-f-]+\/status$/u.test(url.pathname) && method === "PATCH") {
      const actorId = url.pathname.split("/")[5];
      const body = route.request().postDataJSON();
      rows = rows.map((row) => row.actor_id === actorId ? { ...row, account_status: body.status } : row);
      return route.fulfill({ json: { data: { updated: true, status: body.status, password_hash: "must-not-render" } } });
    }
    return route.fulfill({ status: 404, json: { error: { code: "NOT_FOUND" } } });
  });

  try {
    await page.goto(`${baseUrl}/admin/accounts`);
    await page.getByRole("heading", { name: "账号管理", exact: true }).waitFor();
    const teacherRow = page.getByRole("region", { name: "老师", exact: true }).getByRole("row", { name: /staff\.demo/u });
    await teacherRow.waitFor();
    await teacherRow.getByRole("button", { name: "停用", exact: true }).click();
    await teacherRow.getByText("已停用", { exact: true }).waitFor();
    await teacherRow.getByRole("button", { name: "恢复", exact: true }).click();
    await teacherRow.getByText("正常", { exact: true }).waitFor();
    const ownRow = page.locator(`[data-managed-account="${adminId}"]`);
    await ownRow.waitFor();
    assert.equal(await ownRow.getByRole("button", { name: "停用", exact: true }).count(), 0);
    await page.getByLabel("登录用户名").fill("parent.demo");
    await page.getByLabel("显示姓名").fill("合成家长");
    await page.getByLabel("角色").selectOption("GUARDIAN");
    await page.getByLabel("初始密码").fill("trial-123");
    await page.getByLabel("所属校区",{exact:true}).selectOption(campusId);
    await page.getByLabel("绑定学生",{exact:true}).selectOption("00000000-0000-4000-8000-000000000069");
    await page.getByLabel("与学生的关系（可自定义）",{exact:true}).fill("母亲");
    await page.getByLabel("家长联系电话",{exact:true}).fill("00000000000");
    const consentText = "我已核对学生与监护人关系，并已取得所需授权。";
    const consent = page.getByLabel(consentText, { exact: true });
    const consentLabel = page.getByText(consentText, { exact: true });
    for (const width of [390, 1365]) {
      await page.setViewportSize({ width, height: 900 });
      if (width === 390) await page.locator(".admin-sidebar").waitFor({ state: "hidden" });
      const layout = await consent.evaluate((input) => {
        const box = input.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(input.labels[0].lastChild);
        const [first, ...rest] = range.getClientRects();
        return {
          offset: box.top + box.height / 2 - first.top - first.height / 2,
          gap: first.left - box.right,
          aligned: rest.every(line => Math.abs(line.left - first.left) < 1),
        };
      });
      if (process.env.ADMIN_ACCOUNTS_EVIDENCE_DIR) {
        await mkdir(process.env.ADMIN_ACCOUNTS_EVIDENCE_DIR, { recursive: true });
        await consentLabel.screenshot({
          animations: "disabled",
          path: resolve(process.env.ADMIN_ACCOUNTS_EVIDENCE_DIR, `consent-${width}.png`),
        });
      }
      assert.ok(Math.abs(layout.offset) <= 2 && layout.gap >= 8 && layout.aligned, JSON.stringify({width, ...layout}));
    }
    await consentLabel.click();
    assert.ok(await consent.isChecked());
    const createRegion = page.getByRole("region", { name: "创建账号", exact: true });
    const create = createRegion.getByRole("button", { name: "创建账号", exact: true });
    const error = createRegion.getByRole("alert");
    await page.getByLabel("登录用户名").fill("short");
    await create.click();
    await error.getByText("用户名至少 6 个字符", { exact: true }).waitFor();
    assert.equal(calls.filter(call => call.method === "POST").length, 0);
    await page.getByLabel("登录用户名").fill("parent.demo");
    await create.click();
    await error.getByText("这个用户名已被使用，请换一个用户名。", { exact: true }).waitFor();
    const buttonBox = await create.boundingBox();
    const errorBox = await error.boundingBox();
    assert.ok(errorBox.x >= buttonBox.x + buttonBox.width);
    assert.equal(await error.evaluate(node => getComputedStyle(node).color), "rgb(155, 48, 40)");
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await page.setViewportSize({ width: 1365, height: 900 });
    await create.click();
    await page.getByText("合成家长", { exact: true }).waitFor();
    assert.equal(await error.count(), 0);
    assert.equal(await page.getByLabel("初始密码").inputValue(), "");
    assert.doesNotMatch(await page.locator("body").innerText(), /must-not-render|trial-123/u);

    const newRow = page.locator('[data-managed-account="00000000-0000-4000-8000-000000000068"]');
    await newRow.getByRole("button", { name: "停用", exact: true }).click();
    await newRow.getByText("已停用", { exact: true }).waitFor();
    await newRow.getByRole("button", { name: "恢复", exact: true }).click();
    await newRow.getByText("正常", { exact: true }).waitFor();
    assert.equal(await page.getByRole("region", { name: "家长", exact: true }).getByRole("row", { name: /parent\.demo/u }).count(), 1);
    const accountCalls = calls.filter((call) => call.path.endsWith("managed-accounts"));
    assert.equal(accountCalls.filter((call) => call.method === "POST").length, 2);
    assert.ok(accountCalls.filter((call) => call.method === "GET").length >= 4);
    assert.equal(calls.filter((call) => call.path.endsWith("/status")).length, 4);
    assert.equal(accountCalls.every((call) => call.query === `?tenant_id=${tenantId}`), true);

    if (process.env.ADMIN_ACCOUNTS_EVIDENCE_DIR) {
      const evidenceDir = resolve(process.env.ADMIN_ACCOUNTS_EVIDENCE_DIR);
      await mkdir(evidenceDir, { recursive: true });
      await page.evaluate(() => {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        window.scrollTo(0, 0);
      });
      await page.screenshot({ path: resolve(evidenceDir, "desktop.png"), fullPage: true });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileState = await page.evaluate(() => ({
      width: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      layoutClass: document.querySelector(".admin-layout").className,
      mobileQuery: window.matchMedia("(max-width: 760px)").matches,
      menuWidth: document.querySelector(".nav-toggle").getBoundingClientRect().width,
    }));
    assert.equal(mobileState.width, 390);
    assert.equal(mobileState.scrollWidth, 390);
    assert.ok(mobileState.menuWidth > 0);
    await page.waitForFunction(() => getComputedStyle(document.querySelector(".admin-sidebar")).visibility === "hidden");
    await page.getByText("在账号列表左右滑动，可查看角色、状态和操作。", { exact: true }).waitFor();
    const accountTable = page.locator("[data-managed-accounts-table]").filter({ has: newRow });
    const tableGeometry = await accountTable.evaluate((element) => ({
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
    }));
    assert.ok(tableGeometry.scrollWidth > tableGeometry.clientWidth, JSON.stringify(tableGeometry));
    await accountTable.evaluate((element) => { element.scrollLeft = element.scrollWidth; });
    const mobileSuspend = newRow.getByRole("button", { name: "停用", exact: true });
    const mobileSuspendBox = await mobileSuspend.boundingBox();
    assert.ok(
      mobileSuspendBox && mobileSuspendBox.x >= 0 && mobileSuspendBox.x + mobileSuspendBox.width <= 390,
      JSON.stringify(mobileSuspendBox),
    );
    if (process.env.ADMIN_ACCOUNTS_EVIDENCE_DIR) {
      await page.locator('section[aria-labelledby="managed-account-list-title"]').screenshot({ path: resolve(process.env.ADMIN_ACCOUNTS_EVIDENCE_DIR, "mobile-actions.png") });
    }
    await mobileSuspend.click();
    await newRow.getByText("已停用", { exact: true }).waitFor();
    await accountTable.evaluate((element) => { element.scrollLeft = element.scrollWidth; });
    await newRow.getByRole("button", { name: "恢复", exact: true }).click();
    await newRow.getByText("正常", { exact: true }).waitFor();
    await accountTable.evaluate((element) => { element.scrollLeft = 0; });
    await page.waitForFunction(() => getComputedStyle(document.querySelector(".admin-sidebar")).visibility === "hidden");
    const menuToggle = page.getByRole("button", { name: "打开菜单", exact: true });
    assert.equal(await menuToggle.locator("svg.lucide-menu").count(), 1);
    await menuToggle.click();
    await page.waitForFunction(() => getComputedStyle(document.querySelector(".admin-sidebar")).visibility === "visible");
    assert.equal(await page.locator("main").getAttribute("inert"), "");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => getComputedStyle(document.querySelector(".admin-sidebar")).visibility === "hidden");
    assert.equal(await page.locator(".nav-toggle").getAttribute("aria-expanded"), "false");
    assert.equal(await page.locator("main").getAttribute("inert"), null);
    assert.equal(await page.locator(".nav-toggle").evaluate((button) => button === document.activeElement), true);
    if (process.env.ADMIN_ACCOUNTS_EVIDENCE_DIR) {
      const evidenceDir = resolve(process.env.ADMIN_ACCOUNTS_EVIDENCE_DIR);
      await mkdir(evidenceDir, { recursive: true });
      await page.evaluate(() => {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        window.scrollTo(0, 0);
      });
      await page.screenshot({ path: resolve(evidenceDir, "mobile.png"), fullPage: true });
    }
    assert.deepEqual(external, []);
  } finally {
    await page.close();
  }
});

test("invited login returns reviewers to the original page and rejects unsafe destinations", async (t) => {
  const { browser, baseUrl } = await launchAdminBrowser(t);
  const fallback = "/admin/institution";
  const notice = "/admin/notice-review";
  const transfer = "/admin/student-transfers";
  const homeContent = "/admin/home-content";
  const account = "/admin/account";
  for (const [requested, expected, loginLink] of [
    [notice, notice, "前往管理端登录"],
    [transfer, transfer, "重新登录"],
    [homeContent, homeContent, "前往管理端登录"],
    [account, account, "前往登录"],
    ["/admin/unknown", fallback],
    ["//external.invalid", fallback],
    [null, fallback],
  ]) {
    await t.test(requested, async () => {
      const page = await browser.newPage();
      let logins = 0;
      const externalRequests = [];
      try {
        await page.route("**/*", (route) => {
          const url = new URL(route.request().url());
          if (url.origin !== baseUrl) {
            externalRequests.push(url.origin);
            return route.abort();
          }
          if (!url.pathname.startsWith("/api/admin/")) return route.continue();
          if (url.pathname.startsWith("/api/admin/licensing/")) return route.continue();
          if (url.pathname === "/api/admin/identity/login" && route.request().method() === "POST") {
            logins += 1;
            return route.fulfill({ json: { data: {} } });
          }
          if (logins && url.pathname === "/api/admin/me")
            return route.fulfill({ json: { data: fixtureAdminIdentity() } });
          if (!logins || expected === fallback) return route.fulfill({ status: 401, json: {} });
          if (url.pathname === "/api/admin/identity/profile-change-requests") {
            assert.equal(url.searchParams.get("tenant_id"), fixtureOrganization.id);
            return route.fulfill({ json: { data: [] } });
          }
          if (url.pathname === "/api/admin/identity/account")
            return route.fulfill({
              json: {
                data: {
                  actor_id: "synthetic-reviewer",
                  username: "reviewer-demo",
                  display_name: "合成审核员",
                  account_status: "ACTIVE",
                  memberships: fixtureAdminIdentity().memberships,
                },
              },
            });
          if (url.pathname === "/api/admin/student-transfers")
            return route.fulfill({
              json: {
                data: {
                  canRequest: false,
                  canReview: true,
                  students: [],
                  destinationClasses: [],
                  requests: [],
                },
              },
            });
          if (url.pathname === "/api/admin/me")
            return route.fulfill({
              json: {
                data: { actor_id: "00000000-0000-4000-8000-000000000041",
                  display_name: "合成审核员",
                  memberships: [{ status: "ACTIVE", capabilities: ["notice:review"] }],
                },
              },
            });
          if (url.pathname === "/api/admin/staff/notices/review")
            return route.fulfill({ json: { data: [] } });
          return route.fulfill({ status: 404, json: {} });
        });
        if (expected === fallback) {
          const loginPath = requested
            ? "/admin/login?next=" + encodeURIComponent(requested)
            : "/admin/login";
          await page.goto(baseUrl + loginPath);
        } else {
          await page.goto(baseUrl + requested);
          await page
            .getByRole("link", {
              name: loginLink,
              exact: true,
            })
            .click();
          await page.waitForURL((url) => url.pathname === "/admin/login");
          assert.equal(new URL(page.url()).searchParams.get("next"), requested);
        }
        assert.equal(await page.getByRole("navigation", { name: "当前位置" }).locator('a[href="/home"]').count(), 1);
        assert.equal(
          await page.getByText("无法登录？请联系机构管理员核对账号或重置密码。", { exact: true }).count(),
          1,
        );
        await page.locator("#admin-login-username").fill("reviewer-demo");
        await page.locator("#admin-login-password").fill("synthetic-input-only");
        await page.getByRole("button", { name: "登录", exact: true }).click();
        await page.waitForURL((url) => url.pathname !== "/admin/login");
        assert.equal(page.url(), baseUrl + expected);
        if (expected !== fallback) {
          if (expected === account) {
            await page.getByRole("heading", { name: "我的账号", exact: true }).waitFor();
            await page.getByText("reviewer-demo", { exact: true }).waitFor();
            assert.equal(await page.locator("#admin-account-tenant").inputValue(), fixtureOrganization.name);
          } else if (expected === homeContent) {
            await page.getByRole("heading", { name: "首页展示", exact: true }).waitFor();
          } else {
            const state =
              expected === notice ? "data-notice-review-state" : "data-student-transfers-state";
            await page.locator("[" + state + '="READY"]').waitFor();
          }
        }
        assert.equal(logins, 1);
        assert.deepEqual(externalRequests, []);
      } finally {
        await page.close();
      }
    });
  }
});

test("fees recover the invited session and keep revoked records hidden after late reads", async (t) => {
  const { browser, baseUrl } = await launchAdminBrowser(t);
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  const feesPath = "/api/admin/fees";
  const student = { id: "00000000-0000-4000-8000-000000000501", label: "合成收费学生" };
  const document = {
    id: "00000000-0000-4000-8000-000000000502",
    version: 1,
    documentType: "BILL",
    title: "合成班级费用",
    studentId: student.id,
    studentLabel: student.label,
    period: "2026-10",
    amountMinor: 12345,
    status: "AVAILABLE",
    validFrom: "2026-10-01",
    validTo: "2026-10-31",
    summary: "合成费用说明",
    synthetic: true,
  };
  const snapshot = { data: { students: [student], documents: [document], synthetic: true } };
  let readStatus = 401,
    writeStatus = 403,
    writes = 0,
    holdRead = false;
  let pendingRead;
  const external = [];
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== baseUrl) {
      external.push(url.origin);
      return route.abort();
    }
    if (url.pathname === "/api/admin/identity/login" && route.request().method() === "POST") {
      readStatus = 200;
      return route.fulfill({ json: { data: {} } });
    }
    if (url.pathname !== feesPath && url.pathname !== feesPath + "/" + document.id + "/revoke")
      return route.continue();
    if (route.request().method() === "POST") {
      writes += 1;
      return route.fulfill({ status: writeStatus, contentType: "text/plain", body: "" });
    }
    if (holdRead) {
      holdRead = false;
      pendingRead.resolve(route);
      return;
    }
    return readStatus === 200
      ? route.fulfill({ json: snapshot })
      : route.fulfill({ status: readStatus, contentType: "text/plain", body: "" });
  });
  const panel = page.locator("[data-fees-state]");
  const login = page.locator('a[href="/admin/login?next=%2Fadmin%2Ffees"]');
  const refresh = page.getByRole("button", { name: "刷新列表" });
  const ready = page.locator('[data-fees-state="READY"]');
  const expectHidden = async (status) => {
    await page
      .locator('[data-fees-state="' + (status === 401 ? "AUTH" : "DENIED") + '"]')
      .waitFor();
    assert.equal(await login.count(), status === 401 ? 1 : 0);
    assert.equal(
      await panel.locator("form, [data-fee-document], select, input, textarea").count(),
      0,
    );
    for (const text of [student.label, document.title, "123.45"])
      assert.ok(!(await panel.innerText()).includes(text));
  };
  try {
    await page.goto(baseUrl + "/admin/fees");
    await expectHidden(401);
    await login.click();
    await page.locator("#admin-login-username").fill("fees-demo");
    await page.locator("#admin-login-password").fill("synthetic-input-only");
    await page.getByRole("button", { name: "登录", exact: true }).click();
    await page.waitForURL(baseUrl + "/admin/fees");
    await ready.waitFor();
    for (const status of [403, 503]) {
      readStatus = status;
      await refresh.click();
      if (status === 403) await expectHidden(status);
      else await page.locator('[data-fees-state="ERROR"]').waitFor();
      readStatus = 200;
      await refresh.click();
      await ready.waitFor();
    }
    for (const operation of ["create", "revoke"]) {
      for (const status of [401, 403]) {
        if (operation === "create") {
          await panel.locator('select[name="student_id"]').selectOption(student.id);
          for (const [field, value] of Object.entries({
            title: "待保存费用",
            period: "2026-10",
            amount: "1.23",
            valid_from: "2026-10-01",
            valid_to: "2026-10-31",
            summary: "合成说明",
          }))
            await panel.locator('[name="' + field + '"]').fill(value);
        }
        writeStatus = status;
        pendingRead = Promise.withResolvers();
        holdRead = true;
        await refresh.click();
        const read = await pendingRead.promise;
        const previousWrites = writes;
        const button = panel.getByRole("button", {
          name: operation === "create" ? "保存并供家长查看" : "撤回",
          exact: true,
        });
        await button.evaluate((element) => {
          element.click();
          element.click();
        });
        await expectHidden(status);
        const response = page.waitForResponse(
          (r) => r.url() === baseUrl + feesPath && r.request().method() === "GET",
        );
        await read.fulfill({ json: snapshot });
        await (await response).finished();
        await page.evaluate(
          () =>
            new Promise((done) =>
              window.requestAnimationFrame(() => window.requestAnimationFrame(done)),
            ),
        );
        await expectHidden(status);
        assert.equal(writes, previousWrites + 1);
        await refresh.click();
        await ready.waitFor();
      }
    }
    assert.deepEqual(external, []);
  } finally {
    await page.close();
  }
});

test("Next admin serves the left navigation, right content, and mobile drawer", async (t) => {
  assert.ok(existsSync(catchAllPagePath), "Next admin route page must be present.");
  const browserErrors = [];
  const providerDeniedConsoleErrors = [];
  const providerDeniedResponses = [];
  const notFoundResponses = [];
  let expectedAdminUnauthorizedResponses = 0;
  let expectedHomeDraftNotFoundResponses = 0;
  const failedRequests = [];
  const adminMeResponseEvents = [];
  const adminMeFinishedEvents = [];
  const adminMeRequestStarts = new WeakMap();
  const modelProviderRequestStarts = new WeakMap();
  const adminMeResponseStatuses = new WeakMap();
  const adminMeHeaderReads = [];
  const mainFrameNavigations = [];
  let diagnosticSequence = 0;
  const externalRequests = [];
  let expectedMembership503ConsoleError = false;
  let expectedMonthlyFeedback503ConsoleError = false;
  let expectedMonthlyFeedback503Responses = 0;
  let expectedMonthlyFeedback409ConsoleError = false;
  let expectedStaffCredentials503ConsoleError = false;
  let expectedStaffCredentials503Responses = 0;
  let modelProviderForbiddenReadConfirmed = false;
  const localApiOrigin = "http://127.0.0.1:4319";
  const reviewerId = "33333333-3333-4333-8333-333333333333";
  const handles = new Map();
  let learningInstitutionSetting = { enabled: false, version: 0 };
  const feeStudent = { id: "00000000-0000-4000-8000-000000000501", label: "示例学生甲" };
  const feeDocuments = [];
  const feeRequests = [];
  const transferStudent = { ...feeStudent, classRef: "合成甲班" };
  const transferRows = [];
  const transferRequests = [];
  let transferReviewer = false;
  let transferNextDay = false;
  const transferProjection = (row) => ({
    ...row,
    isOwnRequest: !transferReviewer,
    canReview: transferReviewer && row.status === "PENDING",
    canApprove: transferReviewer && transferNextDay && row.status === "PENDING",
  });
  const privacyRows = new Map([
    [
      "owner-east",
      [
        {
          id: "77777777-7777-4777-8777-777777777777",
          version: 1,
          type: "ACCESS",
          status: "SUBMITTED",
          createdAt: "2026-10-14T08:00:00.000Z",
          updatedAt: "2026-10-14T08:00:00.000Z",
          dataChanged: false,
        },
      ],
    ],
    ["owner-west", []],
  ]);
  const eastRows = [
    {
      id: "11111111-1111-4111-8111-111111111111",
      version: 1,
      status: "PENDING",
      relationship: "GUARDIAN",
      studentId: "22222222-2222-4222-8222-222222222222",
      studentAlias: "student-alpha",
      studentLabel: "示例学生甲",
      campusLabel: "示例东校区",
      classLabel: "示例三年级甲班",
      guardianLabel: "模拟家长甲",
    },
    {
      id: "44444444-4444-4444-8444-444444444444",
      version: 1,
      status: "PENDING",
      relationship: "GUARDIAN",
      studentId: "55555555-5555-4555-8555-555555555555",
      studentAlias: "student-beta",
      studentLabel: "示例学生乙",
      campusLabel: "示例东校区",
      classLabel: "示例三年级乙班",
      guardianLabel: "模拟家长乙",
    },
  ];
  const membershipRows = {
    "owner-east": [
      {
        actorId: "66666666-6666-4666-8666-666666666666",
        version: 1,
        profile: "teacher-east",
        label: "模拟教师甲",
        role: "教师",
        tenantId: "00000000-0000-4000-8000-000000000100",
        campusId: "00000000-0000-4000-8000-000000000101",
        classIds: ["00000000-0000-4000-8000-000000000103"],
        status: "ACTIVE",
        capabilities: ["care-records:write"],
      },
    ],
    "owner-west": [
      {
        actorId: "77777777-7777-4777-8777-777777777778",
        version: 1,
        profile: "teacher-west",
        label: "模拟教师乙",
        role: "教师",
        tenantId: "00000000-0000-4000-8000-000000000100",
        campusId: "00000000-0000-4000-8000-000000000102",
        classIds: ["00000000-0000-4000-8000-000000000104"],
        status: "ACTIVE",
        capabilities: ["care-records:write"],
      },
    ],
    "owner-other-tenant": [],
  };
  const membershipEvents = [];
  let failNextMembershipRead = false;
  const staffCredentialRows = {
    "owner-east": [
      {
        id: "88888888-8888-4888-8888-888888888882",
        version: 1,
        staffId: "66666666-6666-4666-8666-666666666666",
        staffLabel: "模拟教师甲",
        staffRole: "教师",
        category: "TEACHING_QUALIFICATION",
        issueDate: "2025-01-01",
        expiryDate: "2026-10-30",
        expiryStatus: "EXPIRING_SOON",
        responsibleRole: "CAMPUS_OWNER",
        updatedAt: "2026-10-16T08:00:00.000Z",
        history: [],
      },
    ],
    "owner-west": [],
    "owner-other-tenant": [],
  };
  let nextCredentialId = 1;
  let failNextStaffCredentialRead = false;
  const makeMonthlyFeedbackRow = (id, month) => ({
    id,
    version: 1,
    sourceVersion: 1,
    status: "SUBMITTED",
    month,
    classRef: "合成班级甲",
    audience: "STAFF_INTERNAL",
    sourceCounts: { GROWTH_RECORD: 1, ATTENDANCE_OVERVIEW: 0, STAFF_DAILY: 1 },
    supplements: {
      learningParticipation: "PROGRESSING",
      dailyHabits: "KEEP_WATCHING",
      activityParticipation: "PROGRESSING",
      familySchoolCollaboration: "FOLLOW_UP",
    },
    actions: ["confirm", "return"],
  });
  const monthlyFeedbackRows = [
    makeMonthlyFeedbackRow("88888888-8888-4888-8888-888888888881", "2026-10"),
    makeMonthlyFeedbackRow("99999999-9999-4999-8999-999999999991", "2026-09"),
  ];
  let failNextMonthlyFeedbackRead = false;
  let invalidateNextMonthlyFeedbackRead = false;
  let conflictNextMonthlyFeedbackWrite = false;
  let monthlySignedIn = false;
  const monthlySessionToken = "m".repeat(43);
  const monthlyApiRequests = [];
  const monthlyLegacyRequests = [];
  const localApiCalls = [];
  const mediaAssets = [
    {
      id: "00000000-0000-4000-8000-000000000701",
      alias: "teacher-profile-placeholder",
      title: "教师介绍占位图",
      version: 1,
      type: "IMAGE",
      status: "REFERENCED",
      expiresOn: "2026-12-31",
      references: [
        {
          id: "00000000-0000-4000-8000-000000000801",
          label: "教师介绍",
          kind: "TEACHER_INTRO",
        },
      ],
    },
    {
      id: "00000000-0000-4000-8000-000000000703",
      alias: "activity-cover-placeholder",
      title: "活动封面占位图",
      version: 1,
      type: "IMAGE",
      status: "AVAILABLE",
      expiresOn: "2026-12-31",
      references: [],
    },
  ];
  const fulfillJson = (route, body, status = 200) =>
    route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify(body),
    });
  // This scenario also exercises panels that only exist in the local synthetic preview.
  const { browser, baseUrl, nextMode } = await launchAdminBrowser(t, {
    legacy: true, campusDirectory: true, organization: originalOrganization,
  });
  const page = await browser.newPage({
    viewport: { width: 1365, height: 900 },
  });
  // The campus selector's authorized option value is distinct from the protected record IDs below.
  const communityCampus = {
    id: "7ca4c065-76a1-4000-8000-000000000001",
    tenant_id: "7ca4c064-76a1-4000-8000-000000000001",
    name: "虚构校区",
  };
  const communityFixture={campuses:[{id:communityCampus.id,name:communityCampus.name}],teachers:[],reviews:[]};
  const communityWrites=[];
  await page.route("**/api/admin/community**",async route=>{
    const u=new URL(route.request().url()),method=route.request().method();
    if(u.pathname==="/api/admin/community"&&method==="GET")return fulfillJson(route,{data:communityFixture});
    if(/^\/api\/admin\/community\/teachers\/[0-9a-f-]+$/u.test(u.pathname)&&method==="POST"){
      const body=route.request().postDataJSON(),id=u.pathname.split("/").pop(),prior=communityFixture.teachers.find(t=>t.id===id);
      assert.equal(body.version,prior?.version??0);
      communityWrites.push(body);
      const row={...body,id,campus_id:communityCampus.id,has_photo:false,version:body.version+1};
      communityFixture.teachers=communityFixture.teachers.filter(t=>t.id!==id).concat(row);
      return fulfillJson(route,{data:{saved:true}},201);
    }
    return route.fallback();
  });
  await page.route("**/api/admin/directory", (route) => route.fulfill({
    headers: { "x-directory-draft": "d".repeat(64) },
    json: { data: {
      campus: communityCampus,
      classes: new URL(page.url()).pathname === "/admin/institution"
        ? [{ name: "fixture-class", display_name: "虚构一班", status: "ACTIVE", version: 1 }]
        : [],
      students: [], staff: [],
    } },
  }));
  const pointsOption = { id: "00000000-0000-4000-8000-000000000111", kind: "AWARD", label: "合成学习奖励", points: 9, version: 1, active: true };
  const pointStudents = ["00000000-0000-4000-8000-000000000112", "00000000-0000-4000-8000-000000000113"];
  const points = {
    campus_id: communityCampus.id, options: [pointsOption],
    ranking: [{ student_id: pointStudents[0], class_ref: "合成班", score: 3, balance: 3 }, { student_id: pointStudents[1], class_ref: "合成班", score: 9, balance: 8 }],
    history: [{ id: "00000000-0000-4000-8000-000000000114", student_id: pointStudents[1], kind: "AWARD", label: pointsOption.label, delta: 9, at: activityStamp }],
  };
  await page.route("**/api/admin/directory/points", (route) => {
    if (route.request().method() === "POST") {
      const request = route.request().postDataJSON();
      assert.equal(request.campus_id, communityCampus.id);
      const leader = points.ranking[1];
      if (request.action === "APPLY") {
        assert.equal(request.option_id, pointsOption.id);
        assert.equal(request.student_id, leader.student_id);
        assert.equal(request.points, 12);
        leader.score += request.points;
        leader.balance += request.points;
        points.history.unshift({ id: request.id, student_id: request.student_id, kind: "AWARD",
          label: pointsOption.label, delta: request.points, at: activityStamp, revision: 0 });
      } else if (request.action === "EDIT_RECORD" || request.action === "DELETE_RECORD") {
        const old = points.history[0];
        assert.equal(request.record_id, old.id);
        assert.equal(request.revision, old.revision);
        if (request.action === "EDIT_RECORD") {
          assert.equal(request.points, 17);
          leader.score += request.points - old.delta;
          leader.balance += request.points - old.delta;
          old.delta = request.points;
          old.revision++;
        } else {
          leader.score -= old.delta;
          leader.balance -= old.delta;
          points.history.shift();
        }
      } else {
        assert.equal(request.action, "DELETE_OPTION");
        assert.equal(request.option_id, pointsOption.id);
        assert.equal(request.option_version, 1);
        points.options = [];
      }
    }
    return fulfillJson(route, { data: points });
  });
  await page.route("**/api/admin/directory/campuses", (route) =>
    fulfillJson(route, { data: { campus_id: communityCampus.id } }));
  await page.route(/\/api\/admin\/content(?:\/|$)/u, (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/admin/content/gallery") return fulfillJson(route, { data: null, allowLegacyPresets: true });
    const payloads = {
      "/api/admin/content": campusContentFixture,
      "/api/admin/content/introductions": { campusId: communityCampus.id, campusName: communityCampus.name, introduction: null },
    };
    return Object.hasOwn(payloads, pathname) ? fulfillJson(route, { data: payloads[pathname] }) : route.fallback();
  });
  const workbenchEndpoint = "/api/admin/workbench-summary";
  await page.route("**/api/admin/fees/collections", (route) =>
    fulfillJson(route, { data: null }));
  const classRows = [];
  await page.route("**/api/admin/directory/classes",route=>{
    if (route.request().method() === "POST") {
      const draft = route.request().postDataJSON();
      assert.equal(draft.name, "合成新班");
      classRows.push({ ref: "synthetic-new-class", name: draft.name, status: "ACTIVE", version: 1, teachers: [], students: 0, normal: 0, on_leave: 0, withdrawn: 0 });
    }
    return fulfillJson(route,{data:{campus:communityCampus,classes:classRows}});
  });
  await page.route("**/api/admin/directory/classes/archive", route => {
    assert.equal(route.request().method(), "POST");
    assert.deepEqual(route.request().postDataJSON(), { class_ref: "synthetic-new-class", campus_id: communityCampus.id, version: 1 });
    classRows.splice(0);
    return fulfillJson(route, { data: { saved: true } });
  });
  await page.route("**/api/admin/identity/campuses",route=>fulfillJson(route,{data:{campuses:[communityCampus],selected_id:communityCampus.id}}));
  await page.route("**/api/admin/identity/**",async route=>{
    const u=new URL(route.request().url());
    if(u.pathname==="/api/admin/identity/account"){
      if(["/admin/accounts","/admin/account"].includes(new URL(page.url()).pathname))return fulfillJson(route,{error:{code:"UNAUTHENTICATED"}},401);
      return fulfillJson(route,{data:{actor_id:reviewerId,username:"qa.admin",display_name:"虚构管理员",account_status:"ACTIVE",memberships:[{tenant_id:communityCampus.tenant_id,campus_ids:[communityCampus.id],status:"ACTIVE",capabilities:["memberships:manage"]}]}});
    }
    return route.fallback();
  });
  // UI contract mocks only. readScope is a declared fixture view, not evidence of backend authorization.
  const currentAdminStaffApi = await import("../../../packages/contracts/src/campus-staff-operations.ts");
  const currentAdminGovernanceApi = await import("../../../packages/contracts/src/campus-governance.ts");
  const currentAdminPolicies = currentAdminGovernanceApi.governancePolicies();
  const currentAdminStamp = () => new Date().toISOString();
  const currentAdminStaffId = "50000000-0000-4000-8000-000000000461";
  const currentAdminBindingId = "54000000-0000-4000-8000-000000000461";
  const currentAdminFixture = {
    scopeDeclaration: { tenant_id: communityCampus.tenant_id, campus_id: communityCampus.id },
    readScope: "PRIMARY",
    staffCatalog: { staff: [{ id: currentAdminStaffId, name: "模拟老师·当前校区", active: true }], records: [] },
    consents: currentAdminPolicies.map((policy, index) => {
      const authorizedAt = new Date(Date.now() - (policy.retentionDays + 1) * 86400000).toISOString();
      return {
        id: `${51 + index}000000-0000-4000-8000-000000000461`, bindingId: currentAdminBindingId, version: 1,
        purposeKey: policy.key, purposeTitle: policy.title, noticeVersion: policy.noticeVersion,
        consentVersion: policy.consentVersion, policyVersion: policy.policyVersion,
        necessity: policy.necessity, dataClasses: [...policy.dataClasses], authorizedAt, revokedAt: null,
        status: "ACTIVE", retentionDays: policy.retentionDays,
        retainUntil: new Date(Date.parse(authorizedAt) + policy.retentionDays * 86400000).toISOString(),
        retentionStatus: "REVIEW_DUE", retentionOutcomeNotice: null, reviewVersion: 0, dataChanged: false,
      };
    }),
    privacyRequests: [{
      id: "55000000-0000-4000-8000-000000000461", bindingId: currentAdminBindingId, version: 1,
      type: "DELETE", status: "SUBMITTED", createdAt: currentAdminStamp(), updatedAt: currentAdminStamp(),
      response: null, dataChanged: false,
    }],
    consentReviewActions: {},
    requests: [],
  };
  assert(currentAdminStaffApi.parseCampusStaffCatalog(currentAdminFixture.staffCatalog));
  assert(currentAdminFixture.consents.every(currentAdminGovernanceApi.parseGovernanceConsent));
  assert(currentAdminFixture.privacyRequests.every(currentAdminGovernanceApi.parsePrivacyRecord));
  function currentAdminBegin(route) {
    const request = route.request(), url = new URL(request.url()), method = request.method(), headers = request.headers();
    const entry = { method, path: url.pathname, body: null, scope: currentAdminFixture.readScope, status: null };
    currentAdminFixture.requests.push(entry);
    let invalid = !!url.search || !!url.hash || Object.keys(headers).some(name =>
      ["x-tenant-id", "x-campus-id", "x-user-id", "x-actor-id", "x-member-id", "x-role", "x-roles", "x-campus-selection"].includes(name.toLowerCase()));
    if (method === "POST") {
      if (!headers["content-type"]?.startsWith("application/json")) invalid = true;
      try { entry.body = request.postDataJSON(); } catch { invalid = true; }
    }
    const reply = (body, status = 200) => { entry.status = status; return fulfillJson(route, body, status); };
    const reject = (status, code) => reply({ error: { code, message: "模拟接口拒绝该请求。" } }, status);
    return { url, method, body: entry.body, invalid, reply, reject };
  }
  function currentAdminScopeResult(call, empty, primary, code) {
    if (currentAdminFixture.readScope === "DENIED") return call.reject(403, code);
    if (currentAdminFixture.readScope === "EMPTY_OTHER_CAMPUS") return call.reply({ data: empty });
    if (currentAdminFixture.readScope !== "PRIMARY") return call.reject(400, code);
    return call.reply({ data: primary });
  }
  await page.route("**/api/admin/staff-operations**", async route => {
    const call = currentAdminBegin(route), base = "/api/admin/staff-operations", code = "STAFF_OPERATIONS_REQUEST_FAILED";
    if (call.invalid) return call.reject(400, code);
    if (call.url.pathname === base && call.method === "GET")
      return currentAdminScopeResult(call, { staff: [], records: [] }, currentAdminFixture.staffCatalog, code);
    const update = /^\/api\/admin\/staff-operations\/([0-9a-f-]+)\/state$/iu.exec(call.url.pathname);
    if (call.url.pathname !== base && !(update && currentAdminGovernanceApi.governanceUuid(update[1]))) return call.reject(404, code);
    if (call.method !== "POST") return call.reject(405, code);
    if (currentAdminFixture.readScope !== "PRIMARY") return call.reject(403, code);
    if (!update) {
      const input = currentAdminStaffApi.parseStaffOperationCreate(call.body);
      if (!input) return call.reject(400, code);
      if (currentAdminFixture.staffCatalog.records.some(row => row.id === input.id)) return call.reject(409, code);
      const staffId = input.kind === "RECRUITMENT" ? null : input.details.staffId;
      if (staffId && !currentAdminFixture.staffCatalog.staff.some(row => row.id === staffId && row.active)) return call.reject(403, code);
      const stamp = currentAdminStamp(), record = {
        id: input.id, kind: input.kind, staffId, version: 1,
        status: input.kind === "RECRUITMENT" ? "TO_CONTACT" : "PENDING_REVIEW",
        details: { ...input.details }, createdAt: stamp, updatedAt: stamp,
        history: [{ version: 1, action: "STAFF_OPERATION_CREATED", occurredAt: stamp }],
      };
      assert(currentAdminStaffApi.parseStaffOperationRecord(record));
      currentAdminFixture.staffCatalog.records.push(record);
      return call.reply({ data: record }, 201);
    }
    const body = call.body;
    if (!currentAdminGovernanceApi.governanceExact(body, ["version", "status", "nextFollowUpDate", "confirmed"]) ||
        !currentAdminGovernanceApi.governanceVersion(body.version) || body.confirmed !== true || typeof body.status !== "string") return call.reject(400, code);
    const index = currentAdminFixture.staffCatalog.records.findIndex(row => row.id === update[1]), prior = currentAdminFixture.staffCatalog.records[index];
    if (!prior) return call.reject(404, code);
    if (prior.version !== body.version || prior.status === body.status) return call.reject(409, code);
    if (prior.staffId && !currentAdminFixture.staffCatalog.staff.some(row => row.id === prior.staffId && row.active)) return call.reject(403, code);
    const states = Object.keys(currentAdminStaffApi.STAFF_OPERATION_STATES[prior.kind]);
    if (!states.includes(body.status)) return call.reject(400, code);
    if (prior.kind === "RECRUITMENT") {
      if (typeof body.nextFollowUpDate !== "string" || !/^\d{4}-\d\d-\d\d$/u.test(body.nextFollowUpDate) ||
          !Number.isFinite(Date.parse(body.nextFollowUpDate)) || new Date(body.nextFollowUpDate).toISOString().slice(0, 10) !== body.nextFollowUpDate) return call.reject(400, code);
    } else if (body.nextFollowUpDate !== null) return call.reject(400, code);
    const allowed = prior.kind === "RECRUITMENT"
      ? prior.status !== "CLOSED" && (body.status === "CLOSED" || states.indexOf(body.status) === states.indexOf(prior.status) + 1)
      : prior.kind === "MATERIAL"
        ? prior.status === "PENDING_REVIEW" && ["REVIEWED", "NEEDS_FOLLOW_UP"].includes(body.status) || prior.status === "NEEDS_FOLLOW_UP" && body.status === "REVIEWED"
        : prior.status === "PENDING_REVIEW" && ["CONFIRMED", "FOLLOW_UP"].includes(body.status) || prior.status === "FOLLOW_UP" && body.status === "CONFIRMED";
    if (!allowed) return call.reject(409, code);
    const stamp = currentAdminStamp(), record = {
      ...prior, version: prior.version + 1, status: body.status, updatedAt: stamp,
      details: prior.kind === "RECRUITMENT" ? { ...prior.details, nextFollowUpDate: body.nextFollowUpDate } : { ...prior.details },
      history: [...prior.history, { version: prior.version + 1, action: "STAFF_OPERATION_" + body.status, occurredAt: stamp }],
    };
    assert(currentAdminStaffApi.parseStaffOperationRecord(record));
    currentAdminFixture.staffCatalog.records[index] = record;
    return call.reply({ data: record });
  });
  await page.route("**/api/admin/governance/consents**", async route => {
    const call = currentAdminBegin(route), base = "/api/admin/governance/consents", code = "GOVERNANCE_REQUEST_FAILED";
    if (call.invalid) return call.reject(400, code);
    if (call.url.pathname === base && call.method === "GET") return currentAdminScopeResult(call, [], currentAdminFixture.consents, code);
    const review = /^\/api\/admin\/governance\/consents\/([0-9a-f-]+)\/review$/iu.exec(call.url.pathname);
    if (!review || !currentAdminGovernanceApi.governanceUuid(review[1])) return call.reject(call.url.pathname === base ? 405 : 404, code);
    if (call.method !== "POST") return call.reject(405, code);
    if (currentAdminFixture.readScope !== "PRIMARY") return call.reject(403, code);
    const body = call.body;
    if (!currentAdminGovernanceApi.governanceExact(body, ["version", "reviewVersion", "action", "confirmed"]) ||
        !currentAdminGovernanceApi.governanceVersion(body.version) || !Number.isSafeInteger(body.reviewVersion) || body.reviewVersion < 0 ||
        !["REVIEWED", "REQUIRED_HOLD"].includes(body.action) || body.confirmed !== true) return call.reject(400, code);
    const index = currentAdminFixture.consents.findIndex(row => row.id === review[1]), prior = currentAdminFixture.consents[index];
    if (!prior) return call.reject(404, code);
    if (prior.version !== body.version || prior.reviewVersion !== body.reviewVersion || currentAdminFixture.consentReviewActions[prior.id] === body.action) return call.reject(409, code);
    const record = {
      ...prior, reviewVersion: prior.reviewVersion + 1,
      retainUntil: new Date(Date.now() + prior.retentionDays * 86400000).toISOString(),
      retentionStatus: body.action === "REQUIRED_HOLD" ? "REQUIRED_HOLD" : "WITHIN_PERIOD",
      retentionOutcomeNotice: body.action === "REQUIRED_HOLD"
        ? "已记录人工保留复核；不延长家长授权，不自动删除资料。"
        : "负责人已核对留存事项；不代表资料已删除。",
      dataChanged: false,
    };
    assert(currentAdminGovernanceApi.parseGovernanceConsent(record));
    currentAdminFixture.consents[index] = record;
    currentAdminFixture.consentReviewActions[prior.id] = body.action;
    return call.reply({ data: record });
  });
  await page.route("**/api/admin/governance/privacy-requests**", async route => {
    const call = currentAdminBegin(route), base = "/api/admin/governance/privacy-requests", code = "GOVERNANCE_REQUEST_FAILED";
    if (call.invalid) return call.reject(400, code);
    if (call.url.pathname === base && call.method === "GET") return currentAdminScopeResult(call, [], currentAdminFixture.privacyRequests, code);
    const review = /^\/api\/admin\/governance\/privacy-requests\/([0-9a-f-]+)\/review$/iu.exec(call.url.pathname);
    if (!review || !currentAdminGovernanceApi.governanceUuid(review[1])) return call.reject(call.url.pathname === base ? 405 : 404, code);
    if (call.method !== "POST") return call.reject(405, code);
    if (currentAdminFixture.readScope !== "PRIMARY") return call.reject(403, code);
    const body = call.body;
    if (!currentAdminGovernanceApi.governanceExact(body, ["version", "action", "response", "confirmed"]) ||
        !currentAdminGovernanceApi.governanceVersion(body.version) || body.confirmed !== true ||
        !(body.action === "START" ? body.response === null : body.action === "RESPOND" && currentAdminGovernanceApi.governanceText(body.response, 500))) return call.reject(400, code);
    const index = currentAdminFixture.privacyRequests.findIndex(row => row.id === review[1]), prior = currentAdminFixture.privacyRequests[index];
    if (!prior) return call.reject(404, code);
    if (prior.version !== body.version || (body.action === "START" ? prior.status !== "SUBMITTED" : prior.status !== "IN_REVIEW")) return call.reject(409, code);
    const record = { ...prior, version: prior.version + 1, status: body.action === "START" ? "IN_REVIEW" : "RESPONDED", response: body.response, updatedAt: currentAdminStamp(), dataChanged: false };
    assert(currentAdminGovernanceApi.parsePrivacyRecord(record));
    currentAdminFixture.privacyRequests[index] = record;
    return call.reply({ data: record });
  });
  let privacyDeniedPhase = "INACTIVE", privacyDeniedUiVerified = false;
  const privacyDeniedResponses = [], privacyDeniedConsoleErrors = [];
  const attendanceMonth = beijingMonth();
  const replayEndpointsByPage = new Map([
    ["/admin/guides", ["/api/admin/content/files/guides"]],
    ["/admin/resources", ["/api/admin/content/files/resources"]],
    ["/admin/teacher-attendance/schedule", [
      "/api/admin/identity/campuses", "/api/admin/teacher-attendance?month=" + attendanceMonth,
    ]],
    ["/admin/teacher-attendance", ["/api/admin/teacher-attendance?month=" + beijingMonth()]],
    ["/admin/public-teachers", ["/api/admin/community"]],
    ["/admin/parent-reviews", ["/api/admin/community"]],
    ["/admin/staff-operations", ["/api/admin/staff-operations"]],
    ["/admin/consent-review", ["/api/admin/governance/consents"]],
    ["/admin/privacy-requests", ["/api/admin/governance/privacy-requests"]],
    ["/admin/institution", ["/api/admin/directory"]],
    ["/admin/licensing", ["/api/admin/licensing/history"]],
    ["/admin/points", ["/api/admin/directory", "/api/admin/directory/points"]],
    ["/admin/workbench", [
      workbenchEndpoint, "/api/admin/directory/campuses",
    ]],
    ["/admin/home-content", ["/api/admin/content", "/api/admin/content/gallery", "/api/admin/content/introductions"]],
  ].map(([route, endpoints]) => [baseUrl + route, endpoints.map((endpoint) => baseUrl + endpoint)]));
  const workspaceUrls = new Set(browserRouteOrder.map(([route]) => baseUrl + route));
  const isReplayRead = (pageUrl, requestUrl) =>
    replayEndpointsByPage.get(pageUrl)?.includes(requestUrl) ||
    (workspaceUrls.has(pageUrl) && requestUrl === baseUrl + "/api/admin/identity/campuses");
  const replayRequestStarts = new WeakMap(), replayResponseStatuses = new WeakMap();
  const readCountByVisit = new Map(), completedSecondReadByVisit = new Map();
  page.on("response", (response) => {
    const url = new URL(response.url());
    if (replayRequestStarts.has(response.request())) replayResponseStatuses.set(response.request(), response.status());
    if (url.origin === baseUrl && response.status() === 404)
      notFoundResponses.push({ method: response.request().method(), path: url.pathname });
    if (url.origin === baseUrl && url.pathname === "/api/admin/model-providers" && response.request().method() === "GET" && response.status() === 403)
      providerDeniedResponses.push(response.status());
    if (privacyDeniedPhase === "DENIED_REFRESH" && currentAdminFixture.readScope === "DENIED" &&
        page.url() === baseUrl + "/admin/privacy-requests" &&
        response.url() === baseUrl + "/api/admin/governance/privacy-requests" &&
        response.request().method() === "GET" && response.status() === 403)
      privacyDeniedResponses.push({ request: response.request(), phase: privacyDeniedPhase });
    if (url.origin === baseUrl && url.pathname === "/api/admin/me") {
      adminMeResponseStatuses.set(response.request(), response.status());
      adminMeResponseEvents.push({
        sequence: ++diagnosticSequence,
        at: Date.now(),
        status: response.status(),
        pageUrl: page.url(),
        requestStart: adminMeRequestStarts.get(response.request()) ?? null,
      });
    }
    if (
      url.origin === baseUrl &&
      url.pathname.startsWith("/api/admin/") &&
      response.status() === 401
    )
      expectedAdminUnauthorizedResponses += 1;
  });
  page.on("requestfinished", (request) => {
    const url = new URL(request.url());
    const start = replayRequestStarts.get(request);
    if (start?.attempt === 2 && replayResponseStatuses.get(request) === 200 &&
        page.url() === start.pageUrl && mainFrameNavigations.at(-1)?.sequence === start.navigationSequence) {
      completedSecondReadByVisit.set(start.key, ++diagnosticSequence);
    }
    if (url.origin !== baseUrl || url.pathname !== "/api/admin/me") return;
    adminMeFinishedEvents.push({
      sequence: ++diagnosticSequence,
      finishedAt: Date.now(),
      status: adminMeResponseStatuses.get(request) ?? null,
      pageUrl: page.url(),
      requestStart: adminMeRequestStarts.get(request) ?? null,
    });
  });
  page.on("pageerror", (error) => browserErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (privacyDeniedPhase === "DENIED_REFRESH" && currentAdminFixture.readScope === "DENIED" &&
        page.url() === baseUrl + "/admin/privacy-requests" &&
        text === "Failed to load resource: the server responded with a status of 403 (Forbidden)" &&
        message.location().url === baseUrl + "/api/admin/governance/privacy-requests") {
      privacyDeniedConsoleErrors.push({ phase: privacyDeniedPhase, responseIndex: privacyDeniedResponses.length - 1 });
      return;
    }
    if (text.includes("403 (Forbidden)") && message.location().url === `${baseUrl}/api/admin/model-providers`) {
      providerDeniedConsoleErrors.push(text);
      return;
    }
    if (expectedMembership503ConsoleError && text.includes("503 (Service Unavailable)")) {
      expectedMembership503ConsoleError = false;
      return;
    }
    if (expectedMonthlyFeedback503ConsoleError && text.includes("503 (Service Unavailable)")) {
      expectedMonthlyFeedback503ConsoleError = false;
      return;
    }
    if (expectedMonthlyFeedback409ConsoleError && text.includes("409 (Conflict)")) {
      expectedMonthlyFeedback409ConsoleError = false;
      return;
    }
    if (expectedStaffCredentials503ConsoleError && text.includes("503 (Service Unavailable)")) {
      expectedStaffCredentials503ConsoleError = false;
      return;
    }
    browserErrors.push(text);
  });
  page.on("request", (request) => {
    const requestUrl = new URL(request.url());
    if (
      requestUrl.pathname.startsWith("/local/") &&
      (requestUrl.pathname.includes("monthly-feedback") ||
        new URL(page.url()).pathname === "/admin/monthly-feedback-review")
    )
      monthlyLegacyRequests.push({ method: request.method(), path: requestUrl.pathname });
    if (requestUrl.origin === baseUrl && requestUrl.pathname === "/api/admin/model-providers") {
      modelProviderRequestStarts.set(request, {
        sequence: ++diagnosticSequence,
        startedAt: Date.now(),
        method: request.method(),
        pageUrl: page.url(),
      });
    }
    const visit = mainFrameNavigations.at(-1);
    if (nextMode === "dev" && visit?.url === page.url() &&
        isReplayRead(visit.url, request.url()) && request.method() === "GET" &&
        request.resourceType() === "fetch" && !request.isNavigationRequest() && request.frame() === page.mainFrame()) {
      const key = visit.sequence + ":" + request.url();
      const attempt = (readCountByVisit.get(key) ?? 0) + 1;
      readCountByVisit.set(key, attempt);
      replayRequestStarts.set(request, { key, attempt, pageUrl: visit.url, navigationSequence: visit.sequence });
    }
    if (new URL(request.url()).pathname !== "/api/admin/me") return;
    let frameUrl = "unavailable";
    try {
      frameUrl = request.frame().url();
    } catch {
      // Keep the diagnostic record if the request frame is already detached.
    }
    const requestStart = {
      sequence: ++diagnosticSequence,
      startedAt: Date.now(),
      method: request.method(),
      pageUrl: page.url(),
      frameUrl,
      hasSessionCookie: null,
    };
    adminMeRequestStarts.set(request, requestStart);
    adminMeHeaderReads.push(
      request
        .allHeaders()
        .then((headers) => {
          requestStart.hasSessionCookie = (headers.cookie ?? "")
            .split(";")
            .some((part) => part.trim().startsWith("student_care_admin_session="));
        })
        .catch(() => undefined),
    );
  });
  page.on("framenavigated", (frame) => {
    if (frame !== page.mainFrame()) return;
    mainFrameNavigations.push({
      sequence: ++diagnosticSequence,
      at: Date.now(),
      url: frame.url(),
    });
  });
  page.on("requestfailed", (request) => {
    failedRequests.push({
      url: request.url(),
      error: request.failure()?.errorText ?? "unknown",
      resourceType: request.resourceType(),
      isNavigationRequest: request.isNavigationRequest(),
      pageUrl: page.url(),
      requestStart:
        adminMeRequestStarts.get(request) ?? modelProviderRequestStarts.get(request) ?? replayRequestStarts.get(request) ?? null,
      failureSequence: ++diagnosticSequence,
      failedAt: Date.now(),
    });
  });
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/favicon.ico") return route.fulfill({ status: 204, body: "" });
    if (url.origin === baseUrl && url.pathname === "/api/admin/student-transfers") {
      if (route.request().method() === "GET")
        return fulfillJson(route, {
          data: {
            canRequest: !transferReviewer,
            canReview: transferReviewer,
            students: transferReviewer ? [] : [transferStudent],
            destinationClasses: transferReviewer ? [] : ["合成甲班", "合成乙班"],
            requests: transferRows.map(transferProjection),
          },
        });
      const body = route.request().postDataJSON();
      transferRequests.push(body);
      const row = {
        id: "00000000-0000-4000-8000-000000000603",
        studentId: transferStudent.id,
        studentLabel: transferStudent.label,
        sourceClassRef: "合成甲班",
        destinationClassRef: body.destination_class_ref,
        status: "PENDING",
        version: 1,
        requestedAt: "2026-10-30T08:00:00.000Z",
        reviewedAt: null,
        events: [
          {
            action: "CREATED",
            actorId: "11111111-1111-4111-8111-111111111111",
            version: 1,
            occurredAt: "2026-10-30T08:00:00.000Z",
          },
        ],
      };
      transferRows.push(row);
      return fulfillJson(route, { data: transferProjection(row) });
    }
    if (
      url.origin === baseUrl &&
      /^\/api\/admin\/student-transfers\/[^/]+\/review$/u.test(url.pathname)
    ) {
      const body = route.request().postDataJSON();
      transferRequests.push(body);
      const row = transferRows.find((entry) => entry.id === url.pathname.split("/")[4]);
      assert.ok(row);
      assert.equal(transferReviewer, true);
      assert.equal(transferNextDay, true, "申请当天不得提交转班批准。");
      assert.equal(body.expected_version, row.version);
      row.status = body.decision === "APPROVE" ? "APPROVED" : "REJECTED";
      row.version = 2;
      row.reviewedAt = "2026-10-31T08:01:00.000Z";
      row.events.push({
        action: row.status,
        actorId: reviewerId,
        version: 2,
        occurredAt: row.reviewedAt,
      });
      return fulfillJson(route, { data: transferProjection(row) });
    }
    if (url.origin === baseUrl && url.pathname === "/api/admin/fees") {
      if (route.request().method() === "GET")
        return fulfillJson(route, {
          data: { synthetic: true, students: [feeStudent], documents: feeDocuments },
        });
      const body = route.request().postDataJSON();
      feeRequests.push({ method: "POST", path: url.pathname, body });
      assert.deepEqual(Object.keys(body).sort(), [
        "amount_minor",
        "document_type",
        "period",
        "student_id",
        "summary",
        "title",
        "valid_from",
        "valid_to",
      ]);
      const document = {
        id: "00000000-0000-4000-8000-000000000502",
        version: 1,
        documentType: body.document_type,
        title: body.title,
        studentId: body.student_id,
        studentLabel: feeStudent.label,
        period: body.period,
        amountMinor: body.amount_minor,
        status: "AVAILABLE",
        validFrom: body.valid_from,
        validTo: body.valid_to,
        summary: body.summary,
        synthetic: true,
      };
      feeDocuments.unshift(document);
      return fulfillJson(route, { data: document }, 201);
    }
    if (url.origin === baseUrl && /^\/api\/admin\/fees\/[0-9a-f-]+\/revoke$/iu.test(url.pathname)) {
      const body = route.request().postDataJSON();
      feeRequests.push({ method: "POST", path: url.pathname, body });
      const document = feeDocuments.find((row) => row.id === url.pathname.split("/")[4]);
      assert.ok(document);
      assert.equal(body.expected_version, document.version);
      document.version += 1;
      document.status = "REVOKED";
      return fulfillJson(route, {
        data: {
          id: document.id,
          version: document.version,
          status: document.status,
          synthetic: true,
        },
      });
    }
    if (url.origin === baseUrl && url.pathname === "/api/admin/learning-institution-setting") {
      const request = route.request();
      if (request.method() === "GET")
        return fulfillJson(route, { data: learningInstitutionSetting });
      if (request.method() === "POST") {
        const body = JSON.parse(request.postData() ?? "{}");
        assert.deepEqual(Object.keys(body).sort(), ["enabled", "expectedVersion"]);
        if (body.expectedVersion !== learningInstitutionSetting.version)
          return fulfillJson(route, { error: { code: "CONFLICT_STATE" } }, 409);
        learningInstitutionSetting = {
          enabled: body.enabled,
          version: learningInstitutionSetting.version + 1,
        };
        return fulfillJson(route, { data: learningInstitutionSetting });
      }
      return fulfillJson(route, { error: { code: "NOT_FOUND" } }, 404);
    }
    if (url.origin === localApiOrigin && url.pathname.startsWith("/local/")) {
      const request = route.request();
      const method = request.method();
      localApiCalls.push({ method, path: url.pathname });
      if (url.pathname === "/local/sessions" && method === "POST") {
        const profile = JSON.parse(request.postData() ?? "{}").profile;
        if (
          !Object.hasOwn(membershipRows, profile) &&
          profile !== "owner-east" &&
          profile !== "owner-west" &&
          profile !== "platform-admin"
        )
          return fulfillJson(route, { error: { code: "UNAVAILABLE" } }, 403);
        const handle =
          profile === "owner-east"
            ? "e".repeat(43)
            : profile === "owner-west"
              ? "w".repeat(43)
              : profile === "platform-admin"
                ? "p".repeat(43)
                : "o".repeat(43);
        handles.set(handle, profile);
        return fulfillJson(route, { handle }, 201);
      }
      const authorization = request.headers().authorization ?? "";
      const profile = handles.get(authorization.replace(/^Bearer /u, ""));
      if (!profile) return fulfillJson(route, { error: { code: "UNAUTHORIZED" } }, 401);
      if (url.pathname === "/local/session" && method === "GET")
        return fulfillJson(route, {
          mode: "local-synthetic",
          profile,
          actorId: reviewerId,
          label:
            profile === "owner-east"
              ? "示例东校区负责人"
              : profile === "owner-west"
                ? "示例西校区负责人"
                : "示例另一机构负责人",
          tenantId:
            profile === "platform-admin"
              ? null
              : request.headers().referer?.includes("/admin/leave-review")
                ? "00000000-0000-4000-8000-000000000064"
                : profile === "owner-other-tenant"
                  ? "00000000-0000-4000-8000-000000000200"
                  : "00000000-0000-4000-8000-000000000100",
          campusId:
            profile === "platform-admin"
              ? null
              : request.headers().referer?.includes("/admin/leave-review")
                ? "00000000-0000-4000-8000-000000000065"
                : profile === "owner-east"
                  ? "00000000-0000-4000-8000-000000000101"
                  : profile === "owner-west"
                    ? "00000000-0000-4000-8000-000000000102"
                    : "00000000-0000-4000-8000-000000000201",
          classIds: profile === "platform-admin" ? [] : ["00000000-0000-4000-8000-000000000103"],
          actions: [
            "binding:review",
            "audit:read",
            "learning:safety-summary",
            "supply:review",
            "supply:claim",
            "health:review",
            "health:supplement",
            "health:publish",
            "health:revoke",
            "leave:review",
            "privacy:review",
            "task:read",
            "task:assign",
            "task:check",
            "task:cancel",
            "membership:manage",
            "feedback:read",
            "feedback:review",
            "feedback:publish",
            ...(profile === "platform-admin" ? ["media:summary"] : []),
            ...(profile === "owner-east" || profile === "owner-west"
              ? ["media:read", "media:manage", "learning:institution-setting"]
              : []),
          ],
        });
      if (url.pathname === "/local/media-assets" && method === "GET")
        return fulfillJson(route, {
          assets: profile === "owner-east" ? mediaAssets : [],
        });
      if (url.pathname === "/local/media-asset-events" && method === "GET")
        return fulfillJson(route, []);
      if (url.pathname === "/local/media-asset-summary" && method === "GET")
        return fulfillJson(route, {
          total: 10,
          available: 5,
          referenced: 2,
          expired: 1,
          archived: 1,
          revoked: 1,
          deleted: 0,
        });
      if (url.pathname === "/local/memberships" && method === "GET" && failNextMembershipRead) {
        failNextMembershipRead = false;
        expectedMembership503ConsoleError = true;
        return fulfillJson(route, { error: { code: "UNAVAILABLE" } }, 503);
      }
      if (url.pathname === "/local/memberships" && method === "GET")
        return fulfillJson(route, membershipRows[profile] ?? []);
      if (url.pathname === "/local/membership-events" && method === "GET")
        return fulfillJson(route, profile === "owner-east" ? membershipEvents : []);
      if (url.pathname === "/local/fee-summary" && method === "GET")
        return fulfillJson(route, {
          scope: "platform",
          synthetic: true,
          totalDocuments: 9,
          activeDocuments: 5,
          paidDocuments: 2,
          unavailableDocuments: 4,
          documentTypes: ["AGREEMENT", "BILL", "FEE_ITEM", "RECEIPT"],
        });
      if (url.pathname === "/local/fee-ledger-summary" && method === "GET")
        return fulfillJson(route, {
          scope: "platform",
          synthetic: true,
          entryCount: 4,
          countsByType: { CHARGE: 2, PAYMENT: 1, REFUND: 1 },
        });
      if (url.pathname === "/local/learning-safety-summary" && method === "GET")
        return fulfillJson(route, {
          metricVersion: "LEARNING_SAFETY_V2",
          totalSessions: 8,
          activeSessions: 1,
          completedSessions: 4,
          closedSessions: 2,
          expiredSessions: 1,
          hintRequests: 12,
          teacherFollowUps: 2,
          refusedActions: 1,
          teacherHandoffs: 1,
          fixedGuidanceSessions: 8,
          firstAttemptSuccesses: 2,
          hintAssistedSuccesses: 4,
          mainAnswerAttempts: 12,
          consolidationAnswered: 8,
          consolidationCorrect: 6,
          postHintAnswerRate: { numerator: 4, denominator: 6, percent: 66.7 },
          consolidationCompletionRate: {
            numerator: 6,
            denominator: 8,
            percent: 75,
          },
          teacherInterventionRate: {
            numerator: 2,
            denominator: 8,
            percent: 25,
          },
          answerErrorRate: { numerator: 2, denominator: 12, percent: 16.7 },
          severeSafetyEvents: 0,
        });
      const membershipMatch = url.pathname.match(/^\/local\/memberships\/([^/]+)$/u);
      if (membershipMatch && method === "PATCH") {
        const row = membershipRows[profile]?.find(({ actorId }) => actorId === membershipMatch[1]);
        const submitted = JSON.parse(request.postData() ?? "{}");
        if (!row || submitted.version !== row.version || profile === "owner-other-tenant")
          return fulfillJson(route, { error: { code: "STATE_CONFLICT" } }, 409);
        if (!["ACTIVE", "SUSPENDED", "REVOKED"].includes(submitted.status))
          return fulfillJson(route, { error: { code: "INVALID_INPUT" } }, 400);
        const fromStatus = row.status;
        row.status = submitted.status;
        row.version += 1;
        membershipEvents.push({
          actorId: reviewerId,
          targetActorId: row.actorId,
          fromStatus,
          toStatus: row.status,
          occurredAt: "2026-10-16T08:00:00.000Z",
        });
        return fulfillJson(route, row);
      }
      if (url.pathname === "/local/staff-credentials" && method === "GET") {
        if (failNextStaffCredentialRead) {
          failNextStaffCredentialRead = false;
          expectedStaffCredentials503ConsoleError = true;
          expectedStaffCredentials503Responses += 1;
          return fulfillJson(route, { error: { code: "UNAVAILABLE" } }, 503);
        }
        return fulfillJson(route, staffCredentialRows[profile] ?? []);
      }
      if (url.pathname === "/local/staff-credentials" && method === "POST") {
        const submitted = JSON.parse(request.postData() ?? "{}");
        const staff = membershipRows[profile]?.find(
          ({ actorId, status }) => actorId === submitted.staffId && status === "ACTIVE",
        );
        if (!staff || profile !== "owner-east")
          return fulfillJson(route, { error: { code: "FORBIDDEN" } }, 403);
        const row = {
          id: `aaaaaaaa-aaaa-4aaa-8aaa-${String(nextCredentialId++).padStart(12, "0")}`,
          version: 1,
          staffId: staff.actorId,
          staffLabel: staff.label,
          staffRole: staff.role,
          category: submitted.category,
          issueDate: submitted.issueDate,
          expiryDate: submitted.expiryDate,
          expiryStatus:
            submitted.expiryDate < "2026-10-16"
              ? "EXPIRED"
              : submitted.expiryDate <= "2026-11-15"
                ? "EXPIRING_SOON"
                : "VALID",
          responsibleRole: submitted.responsibleRole,
          updatedAt: "2026-10-16T08:20:00.000Z",
          history: [],
        };
        staffCredentialRows[profile].push(row);
        return fulfillJson(route, row, 201);
      }
      const credentialMatch = url.pathname.match(/^\/local\/staff-credentials\/([^/]+)$/u);
      if (credentialMatch && method === "PATCH") {
        const row = staffCredentialRows[profile]?.find(({ id }) => id === credentialMatch[1]);
        const submitted = JSON.parse(request.postData() ?? "{}");
        if (!row || row.version !== submitted.version)
          return fulfillJson(route, { error: { code: "STATE_CONFLICT" } }, 409);
        row.history.push({
          version: row.version,
          issueDate: row.issueDate,
          expiryDate: row.expiryDate,
          responsibleRole: row.responsibleRole,
          updatedAt: row.updatedAt,
        });
        Object.assign(row, submitted, {
          version: row.version + 1,
          expiryStatus:
            submitted.expiryDate < "2026-10-16"
              ? "EXPIRED"
              : submitted.expiryDate <= "2026-11-15"
                ? "EXPIRING_SOON"
                : "VALID",
          updatedAt: "2026-10-16T08:30:00.000Z",
        });
        return fulfillJson(route, row);
      }
      if (url.pathname === "/local/meals" && method === "GET") return fulfillJson(route, []);
      if (
        method === "GET" &&
        [
          "/local/staff-tasks",
          "/local/staff-task-review",
          "/local/staff-task-assignees",
          "/local/student-options",
        ].includes(url.pathname)
      )
        return fulfillJson(route, []);
      if (url.pathname === "/local/binding-applications" && method === "GET")
        return fulfillJson(route, profile === "owner-east" ? eastRows : []);
      if (url.pathname === "/local/supply-requests-review" && method === "GET")
        return fulfillJson(route, []);
      if (url.pathname === "/local/supply-requests" && method === "GET")
        return fulfillJson(route, []);
      if (url.pathname === "/local/supply-summary" && method === "GET")
        return fulfillJson(route, {
          synthetic: true,
          counts: {
            DRAFT: 0,
            SUBMITTED: 0,
            CONFIRMED: 0,
            RETURNED: 0,
            READY: 0,
            OUT_OF_STOCK: 0,
            CANCELLED: 0,
            CLAIMED: 0,
          },
        });
      if (url.pathname === "/local/health-incident-review" && method === "GET")
        return fulfillJson(route, []);
      if (url.pathname === "/local/leave-requests" && method === "GET")
        return fulfillJson(route, []);
      if (url.pathname === "/local/privacy-requests" && method === "GET")
        return fulfillJson(route, privacyRows.get(profile) ?? []);
      if (url.pathname === "/local/audit" && method === "GET") return fulfillJson(route, []);
      const reviewMatch = url.pathname.match(/^\/local\/binding-applications\/([^/]+)\/review$/u);
      if (reviewMatch && method === "POST") {
        if (profile !== "owner-east")
          return fulfillJson(route, { error: { code: "FORBIDDEN" } }, 403);
        const row = eastRows.find((candidate) => candidate.id === reviewMatch[1]);
        const submitted = JSON.parse(request.postData() ?? "{}");
        if (!row || row.status !== "PENDING" || submitted.version !== row.version)
          return fulfillJson(route, { error: { code: "STATE_CONFLICT" } }, 409);
        row.status = submitted.action === "approve" ? "APPROVED" : "REJECTED";
        row.version += 1;
        return fulfillJson(route, row);
      }
      const privacyReviewMatch = url.pathname.match(
        /^\/local\/privacy-requests\/([^/]+)\/review$/u,
      );
      if (privacyReviewMatch && method === "POST") {
        if (profile !== "owner-east")
          return fulfillJson(route, { error: { code: "UNAVAILABLE" } }, 403);
        const row = privacyRows.get(profile)?.find(({ id }) => id === privacyReviewMatch[1]);
        const submitted = JSON.parse(request.postData() ?? "{}");
        const expectedStatus = submitted.action === "START" ? "SUBMITTED" : "IN_REVIEW";
        if (!row || row.status !== expectedStatus || submitted.version !== row.version)
          return fulfillJson(route, { error: { code: "STATE_CONFLICT" } }, 409);
        row.status = submitted.action === "START" ? "IN_REVIEW" : "SIMULATED_COMPLETE";
        row.version += 1;
        row.updatedAt = "2026-10-14T08:10:00.000Z";
        return fulfillJson(route, row);
      }
      return fulfillJson(route, { error: { code: "UNAVAILABLE" } }, 403);
    }
    if (
      url.origin === baseUrl &&
      url.pathname === "/api/admin/me" &&
      route.request().method() === "GET"
    )
      return fulfillJson(route, { error: { code: "UNAUTHENTICATED" } }, 401);
    if (url.origin !== baseUrl) {
      externalRequests.push(url.origin);
      return route.abort();
    }
    if (new URL(page.url()).pathname === "/admin/workbench" && url.pathname === workbenchEndpoint && route.request().headers()["x-workbench-summary"] === "counts") {
      const data = Object.fromEntries(queues.map(({endpoint}) => [endpoint, {
        waiting: ["staff/guardian-binding/applications", "staff/leave-requests"].includes(endpoint) ? 1 : 0,
        publish: 0, oldest: null,
      }]));
      return fulfillJson(route, {data});
    }
    if (url.pathname.startsWith("/api/admin/community") || url.pathname.startsWith("/api/admin/identity/") || url.pathname === "/api/admin/directory" || url.pathname === "/api/admin/directory/classes" || url.pathname === "/api/admin/directory/classes/archive" || url.pathname === "/api/admin/directory/points" || url.pathname === "/api/admin/directory/campuses" || url.pathname === "/api/admin/fees/collections" || url.pathname.startsWith("/api/admin/content") || url.pathname.startsWith("/api/admin/staff-operations") || url.pathname.startsWith("/api/admin/governance/consents") || url.pathname.startsWith("/api/admin/governance/privacy-requests"))
      return route.fallback();
    return route.continue();
  });

  await page.route("**/api/admin/growth-trail/feed", (route) => {
    assert.equal(route.request().method(), "POST");
    return route.fulfill({
      json: { data: { role: "admin", scope: "a".repeat(32), classes: [], records: [], more: false } },
    });
  });

  const monthlyApiFixture = async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (
      url.origin !== baseUrl ||
      !(
        ["/api/admin/identity/login", "/api/admin/me", "/api/admin/monthly-feedback"].includes(
          url.pathname,
        ) || url.pathname.startsWith("/api/admin/monthly-feedback/")
      )
    )
      return route.fallback();
    const method = request.method();
    const headers = await request.allHeaders();
    const authenticated =
      monthlySignedIn &&
      (headers.cookie ?? "")
        .split(";")
        .some((part) => part.trim() === "student_care_admin_session=" + monthlySessionToken);
    const submitted = request.postData() ? request.postDataJSON() : undefined;
    monthlyApiRequests.push({
      method,
      path: url.pathname,
      authenticated,
      ...(url.pathname.startsWith("/api/admin/monthly-feedback") ? { body: submitted } : {}),
    });
    assert.equal(url.search, "", "Monthly requests must not supply client scope or query fields.");
    if (url.pathname === "/api/admin/identity/login" && method === "POST") {
      assert.deepEqual(submitted, {
        username: "monthly-reviewer-demo",
        password: "synthetic-only-password",
      });
      monthlySignedIn = true;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: {
          "set-cookie":
            "student_care_admin_session=" +
            monthlySessionToken +
            "; Path=/api/admin; HttpOnly; SameSite=Lax",
        },
        body: JSON.stringify({ data: { expires_at: "2099-01-01T00:00:00.000Z" } }),
      });
    }
    if (!authenticated) return fulfillJson(route, { error: { code: "UNAUTHENTICATED" } }, 401);
    if (url.pathname === "/api/admin/me" && method === "GET")
      return fulfillJson(route, {
        data: { actor_id: "00000000-0000-4000-8000-000000000041",
          display_name: "合成月度审核员",
          memberships: [
            {
              status: "ACTIVE",
              capabilities: [
                "identity:read",
                "feedback:read",
                "feedback:review",
                "feedback:publish",
              ],
            },
          ],
        },
      });
    const envelope = (data) => ({
      data,
      request_id: "00000000-0000-4000-8000-000000000345",
    });
    if (url.pathname === "/api/admin/monthly-feedback" && method === "GET") {
      if (failNextMonthlyFeedbackRead) {
        failNextMonthlyFeedbackRead = false;
        expectedMonthlyFeedback503ConsoleError = true;
        expectedMonthlyFeedback503Responses += 1;
        return fulfillJson(route, { error: { code: "UNAVAILABLE" } }, 503);
      }
      if (invalidateNextMonthlyFeedbackRead) {
        invalidateNextMonthlyFeedbackRead = false;
        const row = monthlyFeedbackRows[0];
        row.status = "REVIEW_REQUIRED";
        row.version += 1;
        row.sourceVersion += 1;
        row.sourceCounts.GROWTH_RECORD += 1;
        row.actions = [];
      }
      return fulfillJson(route, envelope({ records: monthlyFeedbackRows, canCreate: false }));
    }
    const match = url.pathname.match(
      /^\/api\/admin\/monthly-feedback\/([0-9a-f-]{36})\/(review|publish)$/iu,
    );
    if (!match || method !== "POST")
      return fulfillJson(route, { error: { code: "NOT_FOUND_SCOPED" } }, 404);
    assert.deepEqual(
      Object.keys(submitted).sort(),
      match[2] === "review" ? ["action", "version"] : ["version"],
    );
    assert.equal(Number.isSafeInteger(submitted.version) && submitted.version > 0, true);
    const row = monthlyFeedbackRows.find(({ id }) => id === match[1]);
    assert.ok(row, "The page must act on an actual row returned by its list.");
    assert.equal(submitted.version, row.version, "The page must send the last confirmed version.");
    if (conflictNextMonthlyFeedbackWrite) {
      conflictNextMonthlyFeedbackWrite = false;
      row.version += 1;
      row.sourceVersion += 1;
      row.status = "REVIEW_REQUIRED";
      row.actions = [];
      expectedMonthlyFeedback409ConsoleError = true;
      return fulfillJson(route, { error: { code: "CONFLICT_STATE" } }, 409);
    }
    if (match[2] === "review") {
      assert.ok(["CONFIRM", "RETURN"].includes(submitted.action));
      assert.ok(row.actions.includes(submitted.action === "CONFIRM" ? "confirm" : "return"));
      row.status = submitted.action === "CONFIRM" ? "CONFIRMED" : "RETURNED";
      row.actions = row.status === "CONFIRMED" ? ["return", "publish"] : [];
    } else {
      assert.equal(row.status, "CONFIRMED");
      assert.ok(row.actions.includes("publish"));
      row.status = "PUBLISHED";
      row.actions = [];
    }
    row.version += 1;
    return fulfillJson(route, envelope(row));
  };
  await page.goto(`${baseUrl}/admin/institution`, { waitUntil: "networkidle" });
  assert.equal(await page.locator("h1").innerText(), "校区概览");
  await page.getByRole("heading", { name: "班级与负责老师", exact: true }).waitFor();
  assert.equal(await page.locator("[data-learning-institution-setting]").count(), 0, "学习辅助使用独立页面。");
  const overviewContrast = await page.locator("#main-content").evaluate((panel) => {
    const relativeLuminance = (color) => {
      const [red, green, blue] = color.match(/[\d.]+/gu).slice(0, 3).map(Number);
      const linear = [red, green, blue].map((channel) => {
        const normalized = channel / 255;
        return normalized <= 0.04045
          ? normalized / 12.92
          : ((normalized + 0.055) / 1.055) ** 2.4;
      });
      return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
    };
    const checks = [
      ["[data-page-hero] > p", "[data-page-hero]"],
      [".campus-overview-stats dt", ".workspace-card"],
      [".campus-composition dt", ".workspace-card"],
      [".workspace-table :is(th, td)", ".workspace-card"],
    ];
    return checks.flatMap(([selector, backgroundSelector]) => {
      return [...panel.querySelectorAll(selector)].map((element) => {
        // A transparent heading or nested card shows its ancestor's surface, not black.
        let surface = element.closest(backgroundSelector);
        if (!surface) throw new Error("缺少校区概览背景容器 " + backgroundSelector);
        while (surface && getComputedStyle(surface).backgroundColor === "rgba(0, 0, 0, 0)")
          surface = surface.parentElement;
        if (!surface) throw new Error("无法确认校区概览背景色 " + selector);
        const background = getComputedStyle(surface).backgroundColor;
        if (!background.startsWith("rgb(")) throw new Error("需要核实半透明背景 " + background);
        const backgroundLuminance = relativeLuminance(background);
        const foregroundLuminance = relativeLuminance(getComputedStyle(element).color);
        const ratio =
          (Math.max(foregroundLuminance, backgroundLuminance) + 0.05) /
          (Math.min(foregroundLuminance, backgroundLuminance) + 0.05);
        return { selector, text: element.textContent.trim(), ratio };
      });
    });
  });
  assert.equal(overviewContrast.length, 12, "校区概览应覆盖校区、统计和班级表格中的小字。");
  assert.ok(
    overviewContrast.every(({ ratio }) => ratio >= 4.5),
    `校区概览小字对比度必须至少为4.5:1：${JSON.stringify(overviewContrast)}`,
  );
  const navigation = page.locator("#admin-navigation");
  assert.equal(await navigation.locator("a").count(), browserRouteOrder.length);
  assert.equal(await navigation.locator('a[href="/admin/platform-operations"]').count(), 0, "Platform access is independently authorized, not granted to the institution fixture.");
  assert.equal(await navigation.locator('a svg.lucide-triangle[aria-hidden="true"]').count(), 0, "Second-level menu links must not show disclosure triangles.");
  const groups = navigation.locator("[data-admin-nav-group]");
  assert.equal(await groups.count(), expectedNavigationGroups.length);
  for (const [index, expectedGroup] of expectedNavigationGroups.entries()) {
    const group = groups.nth(index);
    assert.equal(await group.locator("h2").innerText(), expectedGroup.label);
    assert.deepEqual(
      await group.locator("a").evaluateAll((anchors) =>
        anchors.map((anchor) => anchor.getAttribute("href")),
      ),
      expectedGroup.hrefs.filter((href) => href !== "/admin/platform-operations"),
    );
    const toggle = group.locator("[data-admin-group-toggle]");
    assert.equal(await toggle.count(), 1);
    const expectedExpanded = expectedGroup.hrefs.includes("/admin/institution");
    assert.equal(await toggle.getAttribute("aria-expanded"), String(expectedExpanded));
    assert.equal(await group.locator(".admin-nav-links").isVisible(), expectedExpanded);
    await toggle.click();
    assert.equal(await toggle.getAttribute("aria-expanded"), String(!expectedExpanded));
    assert.equal(await group.locator(".admin-nav-links").isVisible(), !expectedExpanded);
    await toggle.click();
    assert.equal(await toggle.getAttribute("aria-expanded"), String(expectedExpanded));
    assert.equal(await group.locator(".admin-nav-links").isVisible(), expectedExpanded);
    const sizes = await group.evaluate((element) => ({
      primary: Number.parseFloat(getComputedStyle(element.querySelector("h2 button")).fontSize),
      secondary: Number.parseFloat(getComputedStyle(element.querySelector("a")).fontSize),
    }));
    assert.ok(sizes.primary > sizes.secondary, "First-level menu typography must be larger than second-level links.");
  }
  const operationsToggle = navigation.locator('[data-admin-nav-group="operations"] [data-admin-group-toggle]');
  if (await operationsToggle.getAttribute("aria-expanded") === "false") await operationsToggle.click();
  await navigation.getByRole("link", { name: "学习辅助", exact: true }).click();
  await page.waitForURL("**/admin/learning");
  const institutionSettingPanel = page.locator("[data-learning-institution-setting]");
  await institutionSettingPanel.waitFor();
  await page.getByText("已关闭", { exact: true }).waitFor();
  await institutionSettingPanel.getByRole("button", { name: "开启学习辅助" }).click();
  await page.getByText("本校区已保存开启设置。", { exact: true }).waitFor();
  await institutionSettingPanel.getByRole("button", { name: "关闭学习辅助" }).click();
  await page.getByText("本校区已保存关闭设置。", { exact: true }).waitFor();
  const teacherAttendanceSample = {
    teacher_id: "00000000-0000-4000-8000-000000000081",
    campus_id: "00000000-0000-4000-8000-000000000082",
    correction_id: "00000000-0000-4000-8000-000000000083",
    reviewed: false,
    exceptions: [],
    savedRules: [],
  };
  const attendanceRule = (day, pointName, latitude, start) => ({
    id: day,
    effective_date: attendanceMonth + day,
    enabled: true,
    point_name: pointName,
    latitude,
    longitude: 5,
    accuracy: 8,
    weekdays: [1, 2, 3, 4, 5],
    slots: [
      ["AM_IN", "07:30", start, "10:00"],
      ["AM_OUT", "11:15", "12:00", "12:45"],
      ["PM_IN", "13:00", "14:00", "15:30"],
      ["PM_OUT", "17:00", "18:00", "20:00"],
    ].map(([slot, open, target, close]) => ({
      slot,
      open,
      target,
      close,
      enabled: true,
      grace: 5,
    })),
  });
  await page.route("**/api/admin/teacher-attendance**", async (route) => {
    const url = new URL(route.request().url());
    const { teacher_id, campus_id, correction_id, reviewed } = teacherAttendanceSample;
    if (url.pathname.endsWith("/corrections/" + correction_id + "/review")) {
      assert.equal(route.request().method(), "POST");
      assert.deepEqual(route.request().postDataJSON(), {
        decision: "APPROVED",
        reason: "已核对模拟班表",
      });
      teacherAttendanceSample.reviewed = true;
      return fulfillJson(route, { data: { saved: true } });
    }
    if (url.pathname.endsWith("/exceptions")) {
      assert.equal(route.request().method(), "POST");
      const change = route.request().postDataJSON();
      if (change.action === "SAVE_SCHEDULE") {
        assert.equal(change.teacher_id, teacher_id);
        assert.equal(change.campus_id, campus_id);
        for (const item of change.changes) {
          teacherAttendanceSample.exceptions.push({ date: item.date, teacher_id, slots: [], reason: "模拟老师排班", schedule_override: item.mode, revision: "fixture-calendar-revision" });
        }
      } else teacherAttendanceSample.exceptions.push(change);
      return fulfillJson(route, { data: { saved: true } });
    }
    if (url.pathname.endsWith("/rules")) {
      assert.equal(route.request().method(), "POST");
      teacherAttendanceSample.savedRules.unshift({
        ...route.request().postDataJSON(),
        id: "saved-rule",
      });
      return fulfillJson(route, { data: { saved: true } });
    }
    assert.equal(route.request().method(), "GET");
    const month = url.searchParams.get("month");
    const date = month + "-01",
      campus_name = "模拟考勤校区",
      teacher_name = "模拟考勤老师";
    const summary = {
      scheduled_days: 1,
      due_days: 1,
      punched_days: Number(reviewed),
      onsite_days: 0,
      complete_days: Number(reviewed),
      abnormal_days: Number(!reviewed),
      late_count: 0,
      early_count: 0,
      missing_count: Number(!reviewed),
      manual_count: Number(reviewed),
    };
    return fulfillJson(route, {
      data: {
        today: new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 7) + "-01",
        month,
        campus_id,
        campus_name,
        summary,
        days: [
          {
            date,
            teacher_name,
            teacher_id,
            slots: [
              {
                slot: "AM_IN",
                campus_id,
                campus_name,
                target: "08:30",
                open: "07:30",
                close: "10:00",
                status: reviewed ? "NORMAL" : "MISSING",
                actual_time: reviewed ? "08:27" : null,
                source: reviewed ? "MANUAL" : null,
                can_correct: false,
              },
            ],
          },
        ],
        corrections: [
          {
            id: correction_id,
            date,
            campus_id,
            teacher_id,
            teacher_name,
            slot: "AM_IN",
            actual_time: "08:27",
            reason: "模拟漏卡",
            status: reviewed ? "APPROVED" : "PENDING",
            review_reason: reviewed ? "已核对模拟班表" : null,
            can_review: !reviewed,
          },
        ],
        teachers: [{ id: teacher_id, name: teacher_name, start_date: date }],
        rules: [
          ...teacherAttendanceSample.savedRules,
          attendanceRule("-15", "模拟新校门", 20, "09:00"),
          attendanceRule("-01", "模拟原校门", 10, "08:30"),
        ],
        exceptions: teacherAttendanceSample.exceptions.filter(
          (item) => item.date.slice(0, 7) === month,
        ),
        campus_reports: [{ campus_id, campus_name, summary }],
      },
    });
  });
  const fileRows = { guides: [], resources: [] };
  const fileUploads = new Map();
  const fileCalls = [];
  let fileNumber = 0;
  await page.route(/\/api\/admin\/content\/files\/(?:guides|resources)(?:\/|$)/u, route => {
    const request = route.request();
    const [, folder, id, action] = new URL(request.url()).pathname.split("/").slice(4);
    const rows = fileRows[folder];
    const method = request.method();
    fileCalls.push({ folder, action, method, type: request.headers()["content-type"], bytes: request.postDataBuffer()?.length });
    if (method === "GET" && !id) return fulfillJson(route, { data: { campusId: fixtureCampusId, files: rows } });
    if (method === "GET" && ["file", "text"].includes(action)) return route.fulfill({
      contentType: action === "text" ? "text/plain; charset=utf-8" : "text/plain",
      body: "虚构校区规范中文预览",
    });
    assert.equal(request.headers()["x-file-campus"], fixtureCampusId);
    if (method === "POST" && !id) {
      const {name, sizeBytes} = request.postDataJSON();
      const fileId = "00000000-0000-4000-8000-" + String(100 + ++fileNumber).padStart(12, "0");
      fileUploads.set(fileId, { file: { id: fileId, name, title: name, description: "", sizeBytes, mime: "text/plain", version: 1, updatedAt: activityStamp }, receivedBytes: 0 });
      return fulfillJson(route, { data: { id: fileId } }, 201);
    }
    const upload = fileUploads.get(id);
    if (action === "parts") {
      assert.equal(request.headers()["content-type"], "application/octet-stream");
      upload.receivedBytes += request.postDataBuffer().length;
      return fulfillJson(route, { data: { receivedBytes: upload.receivedBytes } }, 201);
    }
    if (action === "finish") {
      assert.equal(upload.file.sizeBytes, upload.receivedBytes);
      rows.push(upload.file);
      return fulfillJson(route, { data: upload.file }, 201);
    }
    const rowIndex = rows.findIndex(row => row.id === id);
    assert.ok(rowIndex >= 0);
    const {version, title, description} = request.postDataJSON();
    assert.equal(rows[rowIndex].version, version);
    if (action === "remove") {
      rows.splice(rowIndex, 1);
      return fulfillJson(route, { data: { deleted: true } }, 201);
    }
    assert.equal(method, "PATCH");
    Object.assign(rows[rowIndex], { title, description, version: version + 1 });
    return fulfillJson(route, { data: rows[rowIndex] });
  });
  for (const [href, label, pageTitle = label] of browserRouteOrder) {
    const link = page.locator(`#admin-navigation a[href="${href}"]`);
    const group = link.locator("xpath=ancestor::section[@data-admin-nav-group]");
    const groupToggle = group.locator("[data-admin-group-toggle]");
    if (await groupToggle.getAttribute("aria-expanded") === "false") await groupToggle.click();
    await link.waitFor({ state: "visible" });
    assert.equal(await link.innerText(), label);
    if (href === "/admin/staff-credentials") {
      // Reset this shared fixture before page load so the client reads the active membership.
      membershipRows["owner-east"][0].status = "ACTIVE";
    }
    const anonymousDailyResponse =
      href === "/admin/staff-daily-review"
        ? page.waitForResponse(
            (response) =>
              response.url() === `${baseUrl}/api/admin/me` &&
              response.request().method() === "GET" &&
              response.status() === 401,
          )
        : null;
    const restrictedModelProvidersResponse =
      href === "/admin/model-providers"
        ? page.waitForResponse(
            (response) =>
              response.url() === `${baseUrl}/api/admin/model-providers` &&
              response.request().method() === "GET",
          )
        : null;
    await link.click();
    await page.waitForURL(`**${href}`);
    await page.waitForLoadState("networkidle");
    if (["/admin/public-teachers", "/admin/parent-reviews"].includes(href))
      await page.locator("[data-community-state=READY]").waitFor();
    assert.equal(await page.locator("h1").innerText(), pageTitle);
    await page.waitForFunction(
      (expectedTitle) => document.title === expectedTitle,
      `${pageTitle} | 同芯学园管理端`,
    );
    assert.equal(await page.title(), `${pageTitle} | 同芯学园管理端`);
    if (process.env.ADMIN_NEXT_EVIDENCE_DIR) {
      const routesDir = resolve(process.env.ADMIN_NEXT_EVIDENCE_DIR, "routes");
      await mkdir(routesDir, { recursive: true });
      const originalViewport = page.viewportSize();
      try {
        for (const width of [1365, 390]) {
          await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
          await page.evaluate(() => document.fonts.ready.then(() => true));
          const geometry = await page.evaluate(() => ({
            width: document.documentElement.scrollWidth,
            title: document.querySelector("h1")?.getBoundingClientRect().width,
            inputHeight: Array.from(document.querySelectorAll('main input:is([type="text"], [type="search"])'))
              .filter(field => field.getBoundingClientRect().height > 0)
              .map(field => field.getBoundingClientRect().height),
          }));
          const label = href.slice(1).replaceAll("/", "-");
          await page.screenshot({ path: resolve(routesDir, label + "-" + width + ".png"), animations: "disabled" });
          assert.ok(geometry.title > 0 && geometry.width <= width, href + " " + JSON.stringify(geometry));
          assert.ok(geometry.inputHeight.every(height => height >= 44), href + " " + JSON.stringify(geometry));
        }
      } finally {
        await page.setViewportSize(originalViewport);
      }
    }
    if (href === "/admin/institution") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      await page.getByRole("row", { name: /虚构一班.*待分配/u }).waitFor();
      assert.equal(await page.getByLabel("校区人数与班级").getByText("1 个", { exact: true }).count(), 1);
      await page.getByRole("link", { name: "查看班级清单", exact: true }).waitFor();
      if (process.env.ADMIN_INSTITUTION_OVERVIEW_EVIDENCE_DIR) {
        const evidenceDir = resolve(process.env.ADMIN_INSTITUTION_OVERVIEW_EVIDENCE_DIR);
        await mkdir(evidenceDir, { recursive: true });
        await page.screenshot({ path: resolve(evidenceDir, "desktop.png"), fullPage: true });
      }
    } else if (href === "/admin/learning") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      await page.locator("[data-learning-institution-setting]").getByRole("button", {
        name: "开启学习辅助", exact: true,
      }).waitFor();
    } else if (href === "/admin/workbench") {
      const quickLinks = page.getByRole("region", { name: "常用工作", exact: true });
      for (const destination of ["/admin/binding-review", "/admin/care-record-review", "/admin/home-content", "/admin/public-teachers"]) {
        await quickLinks.locator(`a[href="${destination}"]`).waitFor();
      }
      const pending = page.getByRole("region", { name: "审核待办", exact: true });
      for (const task of ["家长关系审核", "请假审核"]) {
        await pending.getByRole("listitem").filter({ hasText: task }).getByText("1 项待处理", { exact: true }).waitFor();
      }
      await pending.getByRole("button", { name: "刷新待办", exact: true }).click();
      await pending.getByRole("listitem").filter({ hasText: "请假审核" }).getByText("1 项待处理", { exact: true }).waitFor();
    } else if (href === "/admin/growth-trail") {
      await page.getByText("当前校区还没有已发布的班级笔记", { exact: true }).waitFor();
      assert.equal(await page.getByRole("button", { name: "写笔记" }).count(), 0);
    } else if (href === "/admin/points") {
      await page.getByRole("heading", { name: "积分排行榜", exact: true }).waitFor();
      const ranking = page.getByRole("region", { name: "积分排行榜" });
      const meters = ranking.locator("meter");
      await meters.first().waitFor();
      const [firstWidth, secondWidth] = await meters.evaluateAll(elements => elements.map(node => node.value));
      assert.ok(firstWidth > secondWidth && firstWidth < 100);
      assert.equal((await meters.first().boundingBox()).x, (await meters.last().boundingBox()).x);
      const history = page.getByRole("region", { name: "积分记录" });
      const options = page.getByRole("region", { name: "积分规则与奖品" });
      assert.ok((await history.boundingBox()).y < (await options.boundingBox()).y);
      assert.equal(await history.locator("details").getAttribute("open"), null);
      assert.equal(await options.locator("details").getAttribute("open"), null);
      await history.locator("summary").click();
      await options.locator("summary").click();
      await history.getByText(/合成学习奖励/u).waitFor();
      const apply = page.getByRole("region", { name: "奖扣与兑换" });
      await apply.locator('select[name="student"]').selectOption(pointStudents[1]);
      await apply.getByLabel("积分项目").selectOption(pointsOption.id);
      assert.equal(await apply.getByLabel("本次积分").inputValue(), "9");
      await apply.getByLabel("本次积分").fill("12");
      await apply.getByRole("button", { name: "确认登记" }).click();
      await page.getByText("积分已更新。", { exact: true }).waitFor();
      const grown = await meters.first().evaluate(node => node.value);
      assert.ok(grown > firstWidth);
      const inserted = history.getByRole("listitem").first();
      await inserted.getByRole("button", { name: "编辑记录" }).click();
      await inserted.getByLabel("更正积分").fill("17");
      await inserted.getByRole("button", { name: "保存更正" }).click();
      await page.getByText("积分记录已更正。", { exact: true }).waitFor();
      assert.ok(await meters.first().evaluate(node => node.value) > grown);
      page.once("dialog", dialog => dialog.accept());
      await inserted.getByRole("button", { name: "删除记录" }).click();
      await page.getByText("积分记录已删除。", { exact: true }).waitFor();
      assert.deepEqual(await meters.evaluateAll(elements => elements.map(node => node.value)), [firstWidth, secondWidth]);
      await page.setViewportSize({ width: 390, height: 844 });
      assert.equal((await meters.first().boundingBox()).x, (await meters.last().boundingBox()).x);
      await page.setViewportSize({ width: 1365, height: 900 });
      page.once("dialog", dialog => dialog.dismiss());
      await options.getByRole("button", { name: "删除", exact: true }).click();
      await options.getByText(/合成学习奖励/u).waitFor();
      page.once("dialog", dialog => dialog.accept());
      await options.getByRole("button", { name: "删除", exact: true }).click();
      await page.getByText("积分项目已删除。", { exact: true }).waitFor();
      assert.equal(await options.getByText(/合成学习奖励/u).count(), 0);
      assert.equal(await history.getByText(/合成学习奖励/u).count(), 1);
      assert.deepEqual(await meters.evaluateAll(elements => elements.map(node => node.value)), [firstWidth, secondWidth]);
    } else if (href === "/admin/usage-guide") {
      const guide = page.locator(".usage-guide-reader");
      const topic = guide.locator("details").filter({ hasText: "导航、校区与日常运营顺序" });
      await topic.locator("summary").click();
      const screenshot = topic.getByRole("img", { name: /使用指导/u });
      await screenshot.waitFor();
      assert.ok(await screenshot.evaluate(async (image) => {
        await image.decode();
        return image.naturalWidth > 0;
      }));
    } else if (href === "/admin/staff-tasks") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      await page.locator("[data-admin-task-state='UNAUTHENTICATED']").waitFor();
      assert.equal(await page.locator("[data-admin-task-form]").count(), 0);
      assert.equal(await page.locator("[data-admin-task-card]").count(), 0);
      const taskLogin = page.getByRole("link", { name: "登录管理工作台", exact: true });
      assert.equal(
        await taskLogin.getAttribute("href"),
        "/admin/login?next=%2Fadmin%2Fstaff-tasks",
      );
      const taskSessionToken = "t".repeat(43);
      let taskSignedIn = false;
      const taskApiRequests = [];
      const taskApiFixture = async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        if (
          url.origin !== baseUrl ||
          !["/api/admin/identity/login", "/api/admin/me", "/api/admin/tasks"].includes(url.pathname)
        )
          return route.fallback();
        const method = request.method();
        const headers = await request.allHeaders();
        const authenticated =
          taskSignedIn &&
          (headers.cookie ?? "")
            .split(";")
            .some((part) => part.trim() === "student_care_admin_session=" + taskSessionToken);
        taskApiRequests.push({ method, path: url.pathname, authenticated });
        if (url.pathname === "/api/admin/identity/login" && method === "POST") {
          assert.deepEqual(JSON.parse(request.postData() ?? "{}"), {
            username: "task-reviewer-demo",
            password: "synthetic-only-password",
          });
          taskSignedIn = true;
          return route.fulfill({
            status: 200,
            contentType: "application/json",
            headers: {
              "set-cookie":
                "student_care_admin_session=" +
                taskSessionToken +
                "; Path=/api/admin; HttpOnly; SameSite=Lax",
            },
            body: JSON.stringify({ data: { expires_at: "2099-01-01T00:00:00.000Z" } }),
          });
        }
        if (!authenticated) return fulfillJson(route, { error: { code: "UNAUTHENTICATED" } }, 401);
        if (url.pathname === "/api/admin/me" && method === "GET")
          return fulfillJson(route, {
            data: { actor_id: "00000000-0000-4000-8000-000000000041",
              display_name: "模拟任务审核员",
              memberships: [
                { status: "ACTIVE", capabilities: ["identity:read", "task:read", "task:check"] },
              ],
            },
          });
        if (url.pathname === "/api/admin/tasks" && method === "GET")
          return fulfillJson(route, { data: { tasks: [], choices: [], canAssign: false } });
        return fulfillJson(route, { error: { code: "NOT_FOUND" } }, 404);
      };
      await page.route("**/api/admin/**", taskApiFixture);
      try {
        await taskLogin.click();
        await page.waitForURL("**/admin/login?next=%2Fadmin%2Fstaff-tasks");
        await page.locator("#admin-login-username").fill("task-reviewer-demo");
        await page.locator("#admin-login-password").fill("synthetic-only-password");
        await page.getByRole("button", { name: "登录", exact: true }).click();
        await page.waitForURL("**/admin/staff-tasks");
        const tasks = page.locator("[data-admin-task-state='READY']");
        await tasks.waitFor();
        assert.equal(await page.locator("[data-admin-task-card]").count(), 0);
        assert.match(await tasks.innerText(), /当前校区还没有任务/u);
        assert.equal(
          taskApiRequests.filter(
            ({ method, path }) => method === "POST" && path === "/api/admin/identity/login",
          ).length,
          1,
        );
        for (const path of ["/api/admin/me", "/api/admin/tasks"]) {
          const reads = taskApiRequests.filter((request) => request.path === path);
          assert.ok(reads.length > 0);
          assert.ok(reads.every((request) => request.method === "GET" && request.authenticated));
        }
      } finally {
        await page.unroute("**/api/admin/**", taskApiFixture);
        await page.context().clearCookies({ name: "student_care_admin_session" });
      }
    } else if (href === "/admin/staff-daily-review") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      assert.equal(await page.locator("[data-staff-daily-review-panel]").count(), 1);
      await page.getByRole("heading", { name: "待审核日报" }).waitFor();
      await page.locator("[data-staff-daily-review-state='UNAUTHENTICATED']").waitFor();
      assert.equal(await (await anonymousDailyResponse).finished(), null);
      const reportId = "11111111-1111-4111-8111-111111111111";
      const auditToken = "a".repeat(43);
      const dailyRow = {
        id: reportId,
        version: 2,
        date: "2026-10-29",
        authorLabel: "合成教师甲",
        status: "SUBMITTED",
        values: {
          arrival: "ARRIVED_AS_PLANNED",
          homework: "COMPLETED",
          activity: "PARTICIPATED",
          classroom: "ROUTINE",
          followUp: "NONE",
        },
        sourceCounts: { TASK: 0, ATTENDANCE: 0, CARE_RECORD: 0, PICKUP: 0, PICKUP_EXCEPTION: 0 },
        learningSummary: null,
        actions: ["confirm", "return"],
      };
      const auditEvents = [
        {
          action: "CREATED",
          reportVersion: 1,
          actorLabel: "合成教师甲",
          initiatedByLabel: "合成教师甲",
          occurredAt: "2026-10-29T08:00:00.000Z",
        },
        {
          action: "SUBMITTED",
          reportVersion: 2,
          actorLabel: "合成教师甲",
          initiatedByLabel: "合成教师甲",
          occurredAt: "2026-10-29T08:10:00.000Z",
        },
      ];
      const auditRequests = [];
      const dailyAuditFixture = async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.origin !== baseUrl || (url.pathname !== "/api/admin/me" &&
          url.pathname !== "/api/admin/daily-reports" && !url.pathname.startsWith("/api/admin/daily-reports/"))) {
          return route.fallback();
        }
        auditRequests.push({ path: url.pathname, method: request.method() });
        if (url.pathname === "/api/admin/me")
          return route.fulfill({
            json: {
              data: { actor_id: "00000000-0000-4000-8000-000000000041",
                display_name: "合成审核人",
                memberships: [{ status: "ACTIVE", capabilities: ["daily:review"] }],
              },
            },
          });
        if (url.pathname === "/api/admin/daily-reports" && request.method() === "GET")
          return route.fulfill({ json: { data: { records: [dailyRow] } } });
        if (
          url.pathname === `/api/admin/daily-reports/${reportId}/audit-events` &&
          request.method() === "GET"
        )
          return route.fulfill({ json: { data: { events: auditEvents } } });
        return route.fulfill({ status: 404, json: { error: { message: "not found" } } });
      };
      await page.route("**/api/admin/**", dailyAuditFixture);
      try {
        await page.context().addCookies([
          {
            name: "student_care_admin_session",
            value: auditToken,
            url: baseUrl,
            httpOnly: true,
            sameSite: "Lax",
          },
        ]);
        await page.reload();
        await page.locator("[data-staff-daily-review-state='READY']").waitFor();
        const toggle = page.locator(`[data-staff-daily-audit-toggle="${reportId}"]`);
        await toggle.click();
        const timeline = page.locator(`[data-staff-daily-audit-events="${reportId}"]`);
        await timeline.getByText("提交审核 · 第 2 版", { exact: true }).waitFor();
        assert.equal(await timeline.locator("ol li").count(), 2);
        assert.match(await timeline.innerText(), /合成教师甲/u);
        assert.doesNotMatch(await timeline.innerText(), /11111111-1111/u);
        assert.ok(
          auditRequests.some(
            ({ path, method }) =>
              path === `/api/admin/daily-reports/${reportId}/audit-events` && method === "GET",
          ),
        );
      } finally {
        await page.unroute("**/api/admin/**", dailyAuditFixture);
        await page.context().clearCookies({ name: "student_care_admin_session" });
      }
    } else if (href === "/admin/staff-credentials") {
      const panel = page.locator("[data-staff-credentials-state]");
      await panel.waitFor();
      await page.locator("[data-staff-credentials-state='READY']").waitFor();
      assert.equal(await page.locator("[data-staff-credential-row]").count(), 1);
      assert.equal(await page.getByText("模拟教师甲", { exact: true }).count(), 1);
      const bodyText = await page.locator("body").innerText();
      assert.doesNotMatch(bodyText, /00000000-0000-4000|66666666|88888888/u);
      const bodyHtml = await page.locator("body").evaluate((body) => body.innerHTML);
      assert.equal(/00000000-0000-4000|66666666|88888888/u.test(bodyHtml), false, "Protected credential identifiers must not appear in the page HTML.");

      const desktopLayout = await page.evaluate(() => {
        const sidebar = document.querySelector(".admin-sidebar").getBoundingClientRect();
        const content = document.querySelector(".admin-main").getBoundingClientRect();
        return {
          sidebarLeft: sidebar.left,
          sidebarWidth: sidebar.width,
          contentLeft: content.left,
        };
      });
      assert.equal(desktopLayout.sidebarLeft, 0);
      assert.ok(desktopLayout.contentLeft >= desktopLayout.sidebarWidth);
      if (process.env.ADMIN_STAFF_CREDENTIALS_EVIDENCE_DIR) {
        const evidenceDir = resolve(process.env.ADMIN_STAFF_CREDENTIALS_EVIDENCE_DIR);
        await mkdir(evidenceDir, { recursive: true });
        await page.screenshot({
          path: resolve(evidenceDir, "desktop.png"),
          fullPage: true,
        });
        for (const width of [390, 320]) {
          await page.setViewportSize({
            width,
            height: width === 390 ? 844 : 568,
          });
          await page.waitForFunction(
            () =>
              getComputedStyle(document.querySelector(".admin-sidebar")).visibility === "hidden",
          );
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
          await page.screenshot({
            path: resolve(evidenceDir, width === 390 ? "mobile-390.png" : "mobile-320.png"),
            fullPage: true,
          });
        }
        await page.setViewportSize({ width: 1365, height: 900 });
      }

      const createForm = page.locator("[data-credential-create]");
      await createForm.locator("[data-credential-issue-date]").fill("2026-01-01");
      await createForm.locator("[data-credential-expiry-date]").fill("2027-01-01");
      await createForm.getByRole("button", { name: "新增资格材料" }).click();
      await page.waitForFunction(
        () => document.querySelectorAll("[data-staff-credential-row]").length === 2,
      );
      const firstCredential = page.locator("[data-staff-credential-row='0']");
      const editDetails = firstCredential.locator("[data-credential-edit]");
      await editDetails.locator("summary").click();
      await editDetails.locator('input[name="expiryDate"]').fill("2026-10-15");
      await editDetails.getByRole("button", { name: "保存变更" }).click();
      await firstCredential.locator('[data-credential-status="EXPIRED"]').waitFor();
      assert.equal(await firstCredential.locator("[data-credential-history] li").count(), 1);

      await page.locator("#staff-credentials-profile").selectOption("owner-west");
      await page.locator("[data-staff-credentials-profile='owner-west']").waitFor();
      await page.getByText("当前校区暂无资格材料。", { exact: true }).waitFor();
      assert.equal(await page.locator("[data-staff-credential-row]").count(), 0);
      await page.locator("#staff-credentials-profile").selectOption("owner-other-tenant");
      await page.locator("[data-staff-credentials-profile='owner-other-tenant']").waitFor();
      await page.getByText("当前授权校区暂无可管理的老师资料。", { exact: true }).waitFor();
      await page.locator("#staff-credentials-profile").selectOption("owner-east");
      await page.locator("[data-staff-credentials-profile='owner-east']").waitFor();
      assert.equal(await page.locator("[data-staff-credential-row]").count(), 2);

      failNextStaffCredentialRead = true;
      await page.getByRole("button", { name: "刷新资料" }).click();
      await page.locator("[data-staff-credentials-state='DENIED']").waitFor();
      assert.equal(await page.locator("[data-staff-credential-row]").count(), 0);
      await page.getByRole("button", { name: "重新连接" }).click();
      await page.locator("[data-staff-credentials-state='READY']").waitFor();
      assert.equal(await page.locator("[data-staff-credential-row]").count(), 2);
      assert.equal(expectedStaffCredentials503Responses, 1);
      assert.equal(expectedStaffCredentials503ConsoleError, false);
      assert.equal(
        localApiCalls.filter(
          ({ method, path }) => method === "POST" && path === "/local/staff-credentials",
        ).length,
        1,
      );
      assert.equal(
        localApiCalls.filter(
          ({ method, path }) =>
            method === "PATCH" && /^\/local\/staff-credentials\/[0-9a-f-]{36}$/iu.test(path),
        ).length,
        1,
      );
    } else if (href === "/admin/staff-operations") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      await page.getByRole("status").filter({ hasText: "已读取当前校区资料。" }).waitFor();
      for (const kind of ["MATERIAL", "REVIEW", "RECRUITMENT"])
        assert.equal(await page.locator("section[data-staff-operation-kind='" + kind + "'] form").count(), 1);
      assert.equal(await page.locator("article[data-staff-operation-id]").count(), 0);
      const beforeCalls = localApiCalls.length;
      const staffOperationLabels = {
        REVIEWED: "已核对", NEEDS_FOLLOW_UP: "需跟进", CONFIRMED: "负责人已确认", FOLLOW_UP: "需持续跟进",
        CONTACTED: "已沟通", INTERVIEW_SCHEDULED: "待面试", INTERVIEW_COMPLETED: "面试已完成", OFFERED: "进入录用流程", CLOSED: "已结束跟进",
      };
      const operationMonth = new Date().toISOString().slice(0, 7);
      const operationFollowUpDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      const operationArticle = id => page.locator("article[data-staff-operation-id='" + id + "']");
      const createOperation = async (kind, overrides = {}) => {
        const section = page.locator("section[data-staff-operation-kind='" + kind + "']"), form = section.locator("form");
        const details = kind === "MATERIAL"
          ? { staffId: currentAdminFixture.staffCatalog.staff[0].id, period: operationMonth, category: "TRAINING_COMPLETED", responsibleRole: "CAMPUS_OWNER", ...overrides }
          : kind === "REVIEW"
            ? { staffId: currentAdminFixture.staffCatalog.staff[0].id, period: operationMonth, area: "CLASSROOM_SUPPORT", outcome: "ROUTINE_PROGRESS", supportAction: "NONE", ...overrides }
            : { position: "TEACHER", source: "PUBLIC_INQUIRY", responsibleRole: "ADMIN", nextFollowUpDate: operationFollowUpDate, ...overrides };
        for (const [name, value] of Object.entries(details)) {
          const field = form.locator("[name='" + name + "']");
          if (await field.evaluate(element => element.tagName === "SELECT")) await field.selectOption(value);
          else await field.fill(value);
        }
        const confirmation = form.locator("input[name='confirmed']");
        assert.equal(await confirmation.isChecked(), false);
        await confirmation.check();
        const previousIds = new Set(currentAdminFixture.staffCatalog.records.map(row => row.id));
        const responseWait = page.waitForResponse(response => response.url() === baseUrl + "/api/admin/staff-operations" && response.request().method() === "POST");
        await form.getByRole("button", { name: "保存记录", exact: true }).click();
        const response = await responseWait; assert.equal(response.status(), 201);
        const saved = (await response.json()).data;
        assert.equal(previousIds.has(saved.id), false); assert.equal(saved.kind, kind); assert.equal(saved.version, 1);
        assert.deepEqual(saved.details, details); assert.equal(saved.history.length, 1);
        const article = operationArticle(saved.id); await article.waitFor();
        await article.getByText("查看 1 条处理记录", { exact: true }).waitFor();
        assert.equal(currentAdminFixture.staffCatalog.records.find(row => row.id === saved.id).version, 1);
        return saved.id;
      };
      const advanceOperation = async (id, status, nextFollowUpDate) => {
        const prior = currentAdminFixture.staffCatalog.records.find(row => row.id === id), version = prior.version;
        const article = operationArticle(id), button = article.getByRole("button", { name: staffOperationLabels[status], exact: true });
        assert.equal(await button.isEnabled(), false);
        if (nextFollowUpDate !== undefined) await article.getByLabel("下次跟进日期", { exact: true }).fill(nextFollowUpDate);
        await article.getByLabel("已人工核对本次处理", { exact: true }).check();
        assert.equal(await button.isEnabled(), true);
        const responseWait = page.waitForResponse(response => response.url() === baseUrl + "/api/admin/staff-operations/" + id + "/state" && response.request().method() === "POST");
        await button.click(); const response = await responseWait; assert.equal(response.status(), 200);
        const saved = (await response.json()).data; assert.equal(saved.id, id); assert.equal(saved.version, version + 1); assert.equal(saved.status, status);
        if (saved.kind === "RECRUITMENT") {
          assert.equal(saved.details.nextFollowUpDate, nextFollowUpDate ?? prior.details.nextFollowUpDate);
          await article.getByText("版本 " + saved.version + " · " + saved.details.nextFollowUpDate, { exact: true }).waitFor();
        }
        assert.equal(saved.history.length, saved.version); assert.deepEqual(saved.history.map(row => row.version), Array.from({ length: saved.version }, (_, index) => index + 1));
        await article.getByText("查看 " + saved.version + " 条处理记录", { exact: true }).waitFor();
        assert.match(await article.getByRole("heading", { level: 3 }).innerText(), new RegExp(staffOperationLabels[status]));
        assert.equal(currentAdminFixture.staffCatalog.records.find(row => row.id === id).version, saved.version);
      };
      const firstMaterialId = await createOperation("MATERIAL"), firstReviewId = await createOperation("REVIEW"), firstRecruitmentId = await createOperation("RECRUITMENT");
      assert.equal(await page.locator("article[data-staff-operation-id]").count(), 3);
      const layout = await page.evaluate(() => {
        const sidebar = document.querySelector(".admin-sidebar").getBoundingClientRect();
        const content = document.querySelector(".admin-main").getBoundingClientRect();
        return {
          sidebarLeft: sidebar.left,
          sidebarWidth: sidebar.width,
          contentLeft: content.left,
        };
      });
      assert.equal(layout.sidebarLeft, 0);
      assert.ok(layout.contentLeft >= layout.sidebarWidth);
      if (process.env.ADMIN_STAFF_OPERATIONS_EVIDENCE_DIR) {
        const evidenceDir = resolve(process.env.ADMIN_STAFF_OPERATIONS_EVIDENCE_DIR);
        await mkdir(evidenceDir, { recursive: true });
        await page.screenshot({
          path: resolve(evidenceDir, "desktop.png"),
          fullPage: true,
        });
        for (const width of [390, 320]) {
          await page.setViewportSize({
            width,
            height: width === 390 ? 844 : 568,
          });
          await page.waitForFunction(
            () =>
              getComputedStyle(document.querySelector(".admin-sidebar")).visibility === "hidden",
          );
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
          await page.screenshot({
            path: resolve(evidenceDir, width === 390 ? "mobile-390.png" : "mobile-320.png"),
            fullPage: true,
          });
        }
        await page.setViewportSize({ width: 1365, height: 900 });
      }
      await advanceOperation(firstMaterialId, "NEEDS_FOLLOW_UP");
      await advanceOperation(firstMaterialId, "REVIEWED");
      const secondMaterialId = await createOperation("MATERIAL");
      await advanceOperation(secondMaterialId, "REVIEWED");
      await advanceOperation(firstReviewId, "CONFIRMED");
      const secondReviewId = await createOperation("REVIEW", { area: "FAMILY_COMMUNICATION" });
      await advanceOperation(secondReviewId, "FOLLOW_UP");
      await advanceOperation(secondReviewId, "CONFIRMED");
      const updatedOperationFollowUpDate = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
      await advanceOperation(firstRecruitmentId, "CONTACTED", updatedOperationFollowUpDate);
      for (const status of ["INTERVIEW_SCHEDULED", "INTERVIEW_COMPLETED", "OFFERED", "CLOSED"])
        await advanceOperation(firstRecruitmentId, status);
      const secondRecruitmentId = await createOperation("RECRUITMENT");
      await advanceOperation(secondRecruitmentId, "CLOSED");
      assert.equal(await page.locator("article[data-staff-operation-id]").count(), 6);
      for (const kind of ["MATERIAL", "REVIEW", "RECRUITMENT"])
        assert.equal(currentAdminFixture.staffCatalog.records.filter(row => row.kind === kind).length, 2);
      const persistedOperations = structuredClone(currentAdminFixture.staffCatalog);
      await page.getByRole("button", { name: "刷新资料", exact: true }).click();
      await page.getByRole("status").filter({ hasText: "已读取当前校区资料。" }).waitFor();
      for (const row of persistedOperations.records) await operationArticle(row.id).getByText("查看 " + row.version + " 条处理记录", { exact: true }).waitFor();
      assert.deepEqual(currentAdminFixture.staffCatalog, persistedOperations);
      for (const row of currentAdminFixture.staffCatalog.records.filter(row => row.kind === "RECRUITMENT"))
        assert.equal(row.details.nextFollowUpDate, row.id === firstRecruitmentId ? updatedOperationFollowUpDate : operationFollowUpDate);
      const renderedText = await page.locator("body").innerText(), renderedHtml = await page.locator("body").innerHTML();
      assert.equal(renderedText.includes(currentAdminFixture.staffCatalog.staff[0].id), false, "Internal membership ids are not visible teacher labels.");
      assert.doesNotMatch(renderedHtml, /work-material-synthetic|performance-review-synthetic|recruitment-lead-synthetic/u);
      assert.equal(localApiCalls.length, beforeCalls, "Current persistent UI must use its scoped BFF endpoints, not the obsolete direct local API.");
      assert.equal(currentAdminFixture.requests.filter(row => row.method === "POST" && row.path === "/api/admin/staff-operations").length, 6);
      assert.equal(currentAdminFixture.requests.filter(row => row.method === "POST" && row.path.endsWith("/state")).length, 12);
      assert.equal(currentAdminFixture.requests.some(row => row.method === "DELETE"), false);
    } else if (href === "/admin/child-monthly-review") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      await page.locator("[data-child-monthly-review-state='UNAUTHENTICATED']").waitFor();
      await page.waitForLoadState("networkidle");
      let expired = false;
      const childApiFixture = async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.origin !== baseUrl || url.pathname !== "/api/admin/child-monthly-reports")
          return monthlyApiFixture(route);
        assert.equal(request.method(), "GET");
        assert.equal(url.search, "");
        const headers = await request.allHeaders();
        assert.ok(monthlySignedIn);
        assert.ok(
          (headers.cookie ?? "").includes("student_care_admin_session=" + monthlySessionToken),
        );
        if (expired)
          return route.fulfill({
            status: 401,
            contentType: "application/json",
            headers: {
              "set-cookie":
                "student_care_admin_session=; Path=/api/admin; Max-Age=0; HttpOnly; SameSite=Lax",
            },
            body: JSON.stringify({ error: { code: "UNAUTHENTICATED" } }),
          });
        return fulfillJson(route, { data: { records: [], students: [] } });
      };
      await page.route("**/api/admin/**", childApiFixture);
      try {
        const login = page.getByRole("link", { name: "登录审核账号", exact: true });
        assert.equal(
          new URL(await login.getAttribute("href"), baseUrl).searchParams.get("next"),
          href,
        );
        await login.click();
        await page.waitForURL((url) => url.pathname === "/admin/login");
        await page.locator("#admin-login-username").fill("monthly-reviewer-demo");
        await page.locator("#admin-login-password").fill("synthetic-only-password");
        await page.getByRole("button", { name: "登录", exact: true }).click();
        await page.waitForURL("**/admin/child-monthly-review");
        await page.locator("[data-child-monthly-review-state='READY']").waitFor();
        assert.equal(await page.locator("[data-child-monthly-review-row]").count(), 0);
        await page.getByText("当前授权范围暂无孩子个人月报。", { exact: true }).waitFor();
        expired = true;
        await page.locator("[data-child-monthly-review-refresh]").click();
        await page.locator("[data-child-monthly-review-state='UNAUTHENTICATED']").waitFor();
        assert.equal(await page.locator("[data-child-monthly-review-row]").count(), 0);
        assert.equal(await page.getByText("当前审核人：", { exact: false }).count(), 0);
        await page.getByRole("link", { name: "登录审核账号", exact: true }).waitFor();
        await page.waitForLoadState("networkidle");
      } finally {
        monthlySignedIn = false;
        await page.unroute("**/api/admin/**", childApiFixture);
        await page.context().clearCookies({ name: "student_care_admin_session" });
      }
    } else if (href === "/admin/monthly-feedback-review") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      await page.locator("[data-monthly-feedback-state='UNAUTHENTICATED']").waitFor();
      await page.route("**/api/admin/**", monthlyApiFixture);
      try {
        assert.equal(await page.locator("[data-monthly-feedback-row]").count(), 0);
        const login = page.getByRole("link", { name: "登录审核账号", exact: true });
        const loginUrl = new URL(await login.getAttribute("href"), baseUrl);
        assert.equal(loginUrl.pathname, "/admin/login");
        assert.equal(loginUrl.searchParams.get("next"), "/admin/monthly-feedback-review");
        await login.click();
        await page.waitForURL((url) => url.pathname === "/admin/login");
        await page.locator("#admin-login-username").fill("monthly-reviewer-demo");
        await page.locator("#admin-login-password").fill("synthetic-only-password");
        await page.getByRole("button", { name: "登录", exact: true }).click();
        await page.waitForURL("**/admin/monthly-feedback-review");
        await page.locator("[data-monthly-feedback-state='READY']").waitFor();
        const panel = page.locator("[data-monthly-feedback-state]");
        assert.equal(await page.locator("[data-monthly-feedback-row]").count(), 2);
        assert.match(await panel.innerText(), /合成班级甲/u);
        assert.match(await panel.innerText(), /2026-10/u);
        assert.match(await panel.innerText(), /2026-09/u);
        assert.match(await panel.innerText(), /成长记录/u);
        assert.doesNotMatch(
          await page.locator("body").innerText(),
          /88888888|99999999|00000000-0000-4000|模拟教师|发布家长摘要/u,
        );
        assert.equal(await panel.getByRole("combobox").count(), 0);
        assert.equal(await panel.getByRole("button", { name: "检查来源变化" }).count(), 0);
        const desktopLayout = await page.evaluate(() => {
          const sidebar = document.querySelector(".admin-sidebar").getBoundingClientRect();
          const content = document.querySelector(".admin-main").getBoundingClientRect();
          return {
            sidebarLeft: sidebar.left,
            sidebarWidth: sidebar.width,
            contentLeft: content.left,
          };
        });
        assert.equal(desktopLayout.sidebarLeft, 0);
        assert.ok(desktopLayout.contentLeft >= desktopLayout.sidebarWidth);
        if (process.env.ADMIN_MONTHLY_FEEDBACK_EVIDENCE_DIR) {
          const evidenceDir = resolve(process.env.ADMIN_MONTHLY_FEEDBACK_EVIDENCE_DIR);
          await mkdir(evidenceDir, { recursive: true });
          await page.screenshot({ path: resolve(evidenceDir, "desktop.png"), fullPage: true });
        }

        const first = page.locator("[data-monthly-feedback-row]").nth(0);
        const second = page.locator("[data-monthly-feedback-row]").nth(1);
        const growthSource = first.getByRole("listitem").filter({ hasText: "已发布成长记录" });
        assert.match(await growthSource.innerText(), /1 条/u);
        await first.getByRole("button", { name: "确认总结", exact: true }).click();
        await first.and(page.locator("[data-monthly-feedback-status='CONFIRMED']")).waitFor();
        await first.getByRole("button", { name: "内部发布", exact: true }).click();
        await first.and(page.locator("[data-monthly-feedback-status='PUBLISHED']")).waitFor();
        assert.match(await first.innerText(), /内部/u);
        assert.equal(await first.getByRole("button").count(), 0);

        invalidateNextMonthlyFeedbackRead = true;
        await page.getByRole("button", { name: "刷新队列", exact: true }).click();
        await first.and(page.locator("[data-monthly-feedback-status='REVIEW_REQUIRED']")).waitFor();
        assert.match(await growthSource.innerText(), /2 条/u);
        assert.equal(await first.getByRole("button").count(), 0);

        await second.getByRole("button", { name: "退回修改", exact: true }).click();
        await second.and(page.locator("[data-monthly-feedback-status='RETURNED']")).waitFor();
        assert.equal(await second.getByRole("button").count(), 0);
        failNextMonthlyFeedbackRead = true;
        await page.getByRole("button", { name: "刷新队列", exact: true }).click();
        await page.locator("[data-monthly-feedback-state='ERROR']").waitFor();
        assert.equal(await page.locator("[data-monthly-feedback-row]").count(), 0);
        await page.getByRole("button", { name: "重新连接", exact: true }).click();
        await page.locator("[data-monthly-feedback-state='READY']").waitFor();
        assert.equal(await page.locator("[data-monthly-feedback-row]").count(), 2);
        assert.equal(expectedMonthlyFeedback503Responses, 1);

        // A separate staff session edited and resubmitted the returned report.
        monthlyFeedbackRows[1].status = "SUBMITTED";
        monthlyFeedbackRows[1].version = 4;
        monthlyFeedbackRows[1].actions = ["confirm", "return"];
        await page.getByRole("button", { name: "刷新队列", exact: true }).click();
        await second.and(page.locator("[data-monthly-feedback-status='SUBMITTED']")).waitFor();
        const requestsBeforeConflict = monthlyApiRequests.length;
        conflictNextMonthlyFeedbackWrite = true;
        await second.getByRole("button", { name: "确认总结", exact: true }).click();
        await page.locator("[data-monthly-feedback-state='READY']").waitFor();
        await second
          .and(page.locator("[data-monthly-feedback-status='REVIEW_REQUIRED']"))
          .waitFor();
        assert.match(await panel.innerText(), /本次操作未保存/u);
        assert.equal(await second.getByRole("button").count(), 0);
        const conflictRequests = monthlyApiRequests.slice(requestsBeforeConflict);
        assert.equal(conflictRequests.filter(({ method }) => method === "POST").length, 1);
        assert.ok(
          conflictRequests.some(
            ({ method, path }) => method === "GET" && path === "/api/admin/monthly-feedback",
          ),
          "A 409 must refresh the list without replaying the write.",
        );
        const writes = monthlyApiRequests.filter(
          ({ method, path }) =>
            method === "POST" && path.startsWith("/api/admin/monthly-feedback/"),
        );
        assert.deepEqual(
          writes.map(({ path, body }) => ({ path, body })),
          [
            {
              path: "/api/admin/monthly-feedback/88888888-8888-4888-8888-888888888881/review",
              body: { version: 1, action: "CONFIRM" },
            },
            {
              path: "/api/admin/monthly-feedback/88888888-8888-4888-8888-888888888881/publish",
              body: { version: 2 },
            },
            {
              path: "/api/admin/monthly-feedback/99999999-9999-4999-8999-999999999991/review",
              body: { version: 1, action: "RETURN" },
            },
            {
              path: "/api/admin/monthly-feedback/99999999-9999-4999-8999-999999999991/review",
              body: { version: 4, action: "CONFIRM" },
            },
          ],
        );
        assert.ok(writes.every(({ authenticated }) => authenticated));
        for (const path of ["/api/admin/me", "/api/admin/monthly-feedback"]) {
          const reads = monthlyApiRequests.filter((request) => request.path === path);
          assert.ok(reads.length > 0);
          assert.ok(reads.every(({ method, authenticated }) => method === "GET" && authenticated));
        }
        assert.equal(
          monthlyApiRequests.filter(({ path }) => path === "/api/admin/identity/login").length,
          1,
        );
        assert.deepEqual(monthlyLegacyRequests, []);
      } finally {
        monthlySignedIn = false;
        await page.unroute("**/api/admin/**", monthlyApiFixture);
        await page.context().clearCookies({ name: "student_care_admin_session" });
      }
    } else if (href === "/admin/binding-review") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      assert.equal(await page.locator(".binding-review-panel").count(), 1);
    } else if (href === "/admin/care-record-review") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      assert.equal(await page.locator(".care-record-review").count(), 1);
    } else if (href === "/admin/supply-request-review") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      assert.equal(await page.locator(".supply-review").count(), 1);
    } else if (href === "/admin/pickup-review") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      assert.equal(await page.locator(".pickup-review").count(), 1);
    } else if (href === "/admin/notice-review") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      assert.equal(await page.locator(".notice-review").count(), 1);
    } else if (href === "/admin/health-incident-review") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      assert.equal(await page.locator(".health-incident-review").count(), 1);
      await page.getByRole("link", { name: "前往账号登录" }).waitFor();
    } else if (href === "/admin/leave-review") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      assert.equal(await page.locator(".leave-review").count(), 1);
      await page.getByRole("link", { name: "前往账号登录" }).waitFor();
    } else if (href === "/admin/consent-review") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      const consentId = currentAdminFixture.consents[0].id, consentPurpose = currentAdminFixture.consents[0].purposeTitle;
      const consentArticle = () => page.locator("article").filter({ has: page.getByRole("heading", { level: 3, name: consentPurpose + " · " + (currentAdminFixture.consents[0].status === "ACTIVE" ? "已授权" : "已撤回"), exact: true }) });
      await consentArticle().waitFor(); assert.equal(await consentArticle().count(), 1);
      await page.getByRole("button", { name: "刷新记录", exact: true }).waitFor();
      const authorizationBeforeReview = structuredClone(currentAdminFixture.consents[0]);
      for (const [action, label] of [["REVIEWED", "记录已复核"], ["REQUIRED_HOLD", "记录保留复核"]]) {
        const article = consentArticle(), button = article.getByRole("button", { name: label, exact: true }), priorReviewVersion = currentAdminFixture.consents[0].reviewVersion;
        assert.equal(await button.isEnabled(), false);
        await article.getByLabel("我已人工核对用途与留存事项", { exact: true }).check();
        assert.equal(await button.isEnabled(), true);
        const responseWait = page.waitForResponse(response => response.url() === baseUrl + "/api/admin/governance/consents/" + consentId + "/review" && response.request().method() === "POST");
        await button.click(); const response = await responseWait; assert.equal(response.status(), 200);
        const saved = (await response.json()).data;
        assert.equal(saved.id, consentId); assert.equal(saved.version, authorizationBeforeReview.version);
        assert.equal(saved.reviewVersion, priorReviewVersion + 1); assert.equal(saved.dataChanged, false);
        assert.equal(saved.retentionStatus, action === "REVIEWED" ? "WITHIN_PERIOD" : "REQUIRED_HOLD");
        await consentArticle().getByText(saved.retentionOutcomeNotice, { exact: true }).waitFor();
        assert.equal(await consentArticle().getByLabel("我已人工核对用途与留存事项", { exact: true }).isChecked(), false);
      }
      const reviewedConsent = structuredClone(currentAdminFixture.consents[0]);
      for (const key of ["id", "bindingId", "version", "authorizedAt", "revokedAt", "status", "consentVersion", "policyVersion"])
        assert.equal(reviewedConsent[key], authorizationBeforeReview[key], "Retention review must not create or extend guardian authorization.");
      await page.getByRole("button", { name: "刷新记录", exact: true }).click();
      await consentArticle().getByText(reviewedConsent.retentionOutcomeNotice, { exact: true }).waitFor();
      assert.deepEqual(currentAdminFixture.consents[0], reviewedConsent);
      assert.equal((await page.locator("body").innerText()).includes(reviewedConsent.bindingId), false);
      assert.equal(currentAdminFixture.requests.filter(row => row.method === "POST" && row.path.startsWith("/api/admin/governance/consents/")).length, 2);
    } else if (href === "/admin/privacy-requests") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      await page.getByRole("button", { name: "刷新申请", exact: true }).waitFor();
      await page.locator("article[data-privacy-id='" + currentAdminFixture.privacyRequests[0].id + "']").waitFor();
      assert.equal(await page.locator("article[data-privacy-id]").count(), 1);
    } else if (href === "/admin/audit-logs") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      assert.equal(await page.locator(".audit-logs").count(), 1);
      await page.getByRole("heading", { name: "审计日志" }).waitFor();
      assert.equal(await page.locator(".audit-log-row").count(), 6);
    } else if (href === "/admin/public-teachers") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      await page.locator("[data-community-state=READY]").waitFor();
    } else if (href === "/admin/home-content") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      const activities = page.getByRole("region", { name: "校区活动", exact: true });
      const published = activities.getByRole("article").filter({ hasText: "科学小实验" });
      const draft = activities.getByRole("article").filter({ hasText: "阅读分享" });
      await published.getByText("已发布 · v2", { exact: true }).waitFor();
      await draft.getByText("草稿 · v1", { exact: true }).waitFor();
      assert.equal(await activities.locator("form").count(), 0, "活动展示不提供报名表单；外部请求另行验证。");
      await page.getByRole("heading", { name: "同芯学园动态 · 首页照片", exact: true }).waitFor();
      const originalGallery = page.locator('section[aria-labelledby="homepage-gallery-heading"]');
      await originalGallery.getByRole("textbox", { name: "第5张照片标题" }).waitFor();
      assert.equal(await originalGallery.getByRole("listitem").count(), 5);
      assert.equal(await page.locator(".home-content-panel").count(), 1);
    } else if (href === "/admin/meals") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      assert.equal(await page.locator("#meals-title").count(), 1);
      await page
        .getByText("请先使用机构邀请账号登录，再管理当前校区的餐食。", { exact: false })
        .waitFor();
      await page.locator('a[href="/admin/login?next=%2Fadmin%2Fmeals"]').waitFor();
      assert.equal(
        await page.getByRole("button", { name: "新建餐食", exact: true }).isDisabled(),
        true,
      );
      assert.equal(await page.getByRole("textbox", { name: "菜品" }).isDisabled(), true);
    } else if (href === "/admin/fees") {
      const panel = page.locator("[data-fees-state='READY']");
      await panel.waitFor();
      await panel.getByLabel("学生").selectOption(feeStudent.id);
      await panel.getByLabel("资料类型").selectOption("BILL");
      await panel.getByLabel("标题").fill("十月托管服务费");
      await panel.getByLabel("所属月份").fill("2026-10");
      await panel.getByLabel("金额（元）").fill("680");
      await panel.getByLabel("开始日期").fill("2026-10-01");
      await panel.getByLabel("结束日期").fill("2026-10-31");
      await panel.getByLabel("给家长看的说明").fill("仅供本机浏览器验证的合成账单。");
      await panel.getByRole("button", { name: "保存并供家长查看" }).click();
      await page.getByRole("heading", { name: "十月托管服务费" }).waitFor();
      assert.equal(feeRequests[0]?.body.amount_minor, 68000);
      assert.equal(Object.hasOwn(feeRequests[0]?.body ?? {}, "campus_id"), false);
      await page.locator("[data-fee-document]").getByRole("button", { name: "撤回" }).click();
      await panel.locator("[data-fee-document]").getByText("已撤回", { exact: false }).waitFor();
      assert.deepEqual(feeRequests[1]?.body, { expected_version: 1 });
    } else if (href === "/admin/student-transfers") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      const panel = page.locator('[data-student-transfers-state="READY"]');
      await panel.waitFor();
      await panel
        .getByRole("combobox", { name: "学生", exact: true })
        .selectOption(transferStudent.id);
      await panel.getByRole("combobox", { name: "目标班级", exact: true }).selectOption("合成乙班");
      await panel.getByRole("button", { name: "提交转班申请", exact: true }).click();
      await panel.getByText("转班申请已提交，次日起由另一位校区负责人复核，通过后生效。", { exact: true }).waitFor();
      assert.deepEqual(transferRequests[0], {
        student_id: transferStudent.id,
        destination_class_ref: "合成乙班",
      });
      assert.equal(await panel.getByRole("button", { name: "批准转班" }).count(), 0);
      transferReviewer = true;
      await panel.getByRole("button", { name: "刷新列表" }).click();
      const approveTransfer = panel.getByRole("button", { name: "批准转班", exact: true });
      await panel.getByRole("note").filter({ hasText: "转班最早可在申请次日批准" }).waitFor();
      assert.equal(await approveTransfer.isDisabled(), true);
      assert.equal(transferRequests.length, 1);
      transferNextDay = true;
      await panel.getByRole("button", { name: "刷新列表" }).click();
      await approveTransfer.click();
      await panel.getByText("审核已通过，学生已转入新班级。", { exact: true }).waitFor();
      assert.deepEqual(transferRequests[1], { decision: "APPROVE", expected_version: 1 });
      const history = panel.getByRole("region", { name: "转班历史" });
      await history.getByText("已批准", { exact: true }).waitFor();
      await history.locator("summary").click();
      assert.match(await history.innerText(), /批准并完成转班/u);
      assert.equal(await panel.getByRole("button", { name: "批准转班" }).count(), 0);
    } else if (href === "/admin/statistics") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      assert.equal(await page.locator(".statistics-panel").count(), 1);
    } else if (href === "/admin/learning-safety") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      const panel = page.locator("[data-learning-safety]");
      await page.locator('[data-learning-safety-state="READY"]').waitFor();
      assert.equal(await panel.locator("[data-learning-safety-metric]").count(), 20);
      assert.match(await panel.innerText(), /仅显示不含个人信息的汇总数字。/u);
      assert.match(await panel.innerText(), /明确记录的严重安全事件/u);
    } else if (href === "/admin/guides" || href === "/admin/resources") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      const files = page.locator("#campus-files");
      const name = href.endsWith("guides") ? "合成规范.txt" : "合成资源.txt";
      await files.getByText("当前校区暂无文件。", { exact: true }).waitFor();
      const fileInput = files.getByLabel("选择文件");
      await fileInput.setInputFiles({name, mimeType:"text/plain", buffer:Buffer.alloc(5 * 1024 * 1024 + 1, 65)});
      const pickedBytes = await fileInput.evaluate(input => input.files?.[0]?.size ?? 0);
      assert.equal(pickedBytes, 5 * 1024 * 1024 + 1, "The browser must have the full synthetic file.");
      await files.getByRole("button", { name: "上传文件", exact: true }).click();
      try {
        await files.getByText("文件已上传。", { exact: true }).waitFor({ timeout: 12000 });
      } catch (error) {
        t.diagnostic(JSON.stringify({ pickedBytes, files: fileCalls.slice(-20),
          status: await files.getByRole("status").allTextContents(), browserErrors: browserErrors.slice(-5) }));
        throw error;
      }
      const card = files.getByRole("article");
      const titleButton = card.getByRole("button", { name: new RegExp(name) });
      assert.equal(await titleButton.getAttribute("aria-expanded"), "true");
      await titleButton.click();
      await titleButton.click();
      assert.equal(await card.getByRole("link", { name: "下载文件" }).getAttribute("download"), name);
      assert.match(await card.locator("iframe").getAttribute("src"), /\/text$/u);
      await card.frameLocator("iframe").getByText("虚构校区规范中文预览").waitFor();
      assert.ok(Math.abs((await card.boundingBox()).width - (await files.getByRole("group", { name: "上传文件" }).boundingBox()).width) < 2);
      await card.getByRole("button", { name: "编辑文件" }).click();
      await card.getByLabel("文件名称").fill("合成文件已编辑");
      await card.getByRole("button", { name: "保存文件信息" }).click();
      await card.getByText("合成文件已编辑", { exact: true }).waitFor();
      await page.setViewportSize({ width: 390, height: 844 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      page.once("dialog", dialog => dialog.accept());
      await card.getByRole("button", { name: "删除文件" }).click();
      await files.getByText("当前校区暂无文件。", { exact: true }).waitFor();
      await page.setViewportSize({ width: 1365, height: 900 });
    } else if (href === "/admin/teacher-attendance") {
      await page.locator('[data-teacher-attendance-state="READY"]').waitFor();
      await page.getByRole("heading", { name: "模拟考勤校区今日考勤" }).waitFor();
      await page.getByRole("button", { name: "异常复核", exact: true }).click();
      await page.getByLabel("处理原因").fill("已核对模拟班表");
      await page.getByRole("button", { name: "通过申请", exact: true }).click();
      await page.getByText("所选月份和状态下没有申请。", { exact: true }).waitFor();
      await page.getByRole("button", { name: "校区月报", exact: true }).click();
      await page.getByLabel("统计校区").selectOption(teacherAttendanceSample.campus_id);
      await page
        .getByLabel("老师", { exact: true })
        .selectOption(teacherAttendanceSample.teacher_id);
      await page.getByRole("heading", { name: "模拟考勤老师月度统计" }).waitFor();
      const teacherRollup = page.getByLabel("所选老师月度统计");
      assert.equal(
        await teacherRollup
          .locator("div")
          .filter({ hasText: "人工补卡次数" })
          .locator("dd")
          .innerText(),
        "1",
      );
      await page.locator("details summary").filter({ hasText: "模拟考勤老师" }).click();
      await page.getByText("实打 08:27 · 人工补卡", { exact: true }).waitFor();
      await page.getByRole("button", { name: "考勤规则", exact: true }).click();
      await page.getByRole("button", { name: "在当前位置采点" }).waitFor();
      const scheduleLink = page.getByRole("link", { name: "老师排班", exact: true });
      assert.equal(await scheduleLink.getAttribute("href"), "/admin/teacher-attendance/schedule");
      const borderWidth = button => button.evaluate(node => getComputedStyle(node).borderTopWidth);
      assert.equal(await borderWidth(scheduleLink), await borderWidth(page.getByRole("button", { name: "考勤规则", exact: true })));
      assert.equal(await borderWidth(scheduleLink), "1px");
      assert.equal(await page.getByText("老师开始排班日期", { exact: true }).count(), 0);
      const effective = page.getByLabel("生效日期", { exact: true });
      const point = page.getByLabel("考勤点名称");
      const ruleSave = page.getByRole("button", { name: "保存规则" });
      assert.equal(await point.inputValue(), "模拟原校门");
      await effective.fill(attendanceMonth + "-15");
      assert.equal(await point.inputValue(), "模拟新校门");
      assert.equal(await page.getByLabel("上午上班应打时间").inputValue(), "09:00");
      await point.fill("模拟尚未保存的名称");
      await effective.fill(attendanceMonth + "-10");
      assert.equal(await ruleSave.isDisabled(), true);
      await page.getByRole("button", { name: "继续编辑原日期" }).click();
      assert.equal(await effective.inputValue(), attendanceMonth + "-15");
      assert.equal(await point.inputValue(), "模拟尚未保存的名称");
      await effective.fill(attendanceMonth + "-10");
      await page.getByRole("button", { name: "载入所选日期的规则" }).click();
      assert.equal(await point.inputValue(), "模拟原校门");
      await effective.fill(attendanceMonth + "-18");
      await point.fill("模拟新校门已调整");
      await effective.fill(attendanceMonth + "-19");
      assert.equal(await point.inputValue(), "模拟新校门已调整");
      await ruleSave.click();
      await page.getByText("校区考勤规则已保存。").waitFor();
      const savedRule = teacherAttendanceSample.savedRules[0];
      assert.equal(savedRule.effective_date, attendanceMonth + "-19");
      assert.equal(savedRule.point_name, "模拟新校门已调整");
      assert.equal(savedRule.latitude, 20);
      assert.equal(savedRule.slots[0].target, "09:00");
      const savedCard = page.locator('[data-attendance-rule-id="saved-rule"]');
      await savedCard.getByText("模拟新校门已调整", { exact: true }).waitFor();
      assert.equal(await savedCard.locator("details").getAttribute("open"), null);
      await savedCard.locator("summary").click();
      for (const label of ["编辑规则", "停用规则", "删除规则"])
        assert.equal(await savedCard.getByRole("button", { name: label }).isEnabled(), true);
      assert.match(await savedCard.innerText(), /上午上班.+09:00/su);
      const enabled = page.getByRole("checkbox", { name: "启用考勤", exact: true });
      await enabled.uncheck();
      await page.getByText(/校区考勤将从.+起停用/u).waitFor();
      await enabled.check();
      const exceptionMonth = page.getByLabel("日历例外月份");
      const initialMonth = await exceptionMonth.inputValue();
      const futureMonth = new Date(
        Date.UTC(Number(initialMonth.slice(0, 4)), Number(initialMonth.slice(5)), 1),
      )
        .toISOString()
        .slice(0, 7);
      await page.locator('input[name="date"]').fill(futureMonth + "-02");
      await page.getByLabel("调整原因").fill("模拟下月调休");
      await page.getByRole("button", { name: "保存日历例外" }).click();
      await page.getByText("全天免打 · 模拟下月调休").waitFor();
      assert.equal(await exceptionMonth.inputValue(), futureMonth);
      await exceptionMonth.fill(initialMonth);
      await page.getByRole("heading", { name: initialMonth + " 已登记的例外" }).waitFor();
      assert.equal(await page.getByText("全天免打 · 模拟下月调休").count(), 0);
      await exceptionMonth.fill(futureMonth);
      await page.getByText("全天免打 · 模拟下月调休").waitFor();
      await page.getByRole("heading", { name: "考勤日历例外", exact: true }).waitFor();
      await page.getByRole("link", { name: "老师排班", exact: true }).click();
      await page.waitForURL("**/admin/teacher-attendance/schedule");
      const calendar = page.getByRole("region", { name: "老师排班日历" });
      const futureDay = calendar.getByRole("checkbox", { name: attendanceMonth + "-20上班" });
      await futureDay.waitFor();
      const planned = await futureDay.isChecked();
      await futureDay.setChecked(!planned);
      page.once("dialog", dialog => dialog.accept());
      await calendar.getByRole("button", { name: /保存排班/u }).click();
      await calendar.getByText("老师排班已保存。", { exact: true }).waitFor();
      assert.equal(await futureDay.isChecked(), !planned);
      await page.setViewportSize({ width: 390, height: 844 });
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      );
      await page.setViewportSize({ width: 1365, height: 900 });
    } else if (href === "/admin/classes") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      await page.locator('[data-class-list-state="READY"]').waitFor();
      assert.equal(await page.locator("[data-class-ref]").count(), 0);
      await page.getByText("当前校区暂无班级，可先创建班级。", { exact: true }).waitFor();
      const create = page.getByRole("button", { name: "创建班级", exact: true });
      assert.ok((await create.boundingBox()).height >= 44);
      await create.click();
      await page.getByLabel("班级名称").fill("合成新班");
      await page.getByRole("button", { name: "确认创建" }).click();
      await page.getByText("班级已创建。", { exact: true }).waitFor();
      const roster = page.getByRole("link", { name: "查看名单" });
      const border = await roster.evaluate(node => getComputedStyle(node).borderTopStyle);
      assert.equal(border, "solid");
      page.once("dialog", dialog => dialog.accept());
      await page.getByRole("button", { name: "删除班级", exact: true }).click();
      await page.getByText("班级已归档。", { exact: true }).waitFor();
      assert.equal(await page.getByText("合成新班", { exact: true }).count(), 0);
    } else if (href === "/admin/account") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      assert.equal(await page.getByRole("heading", { name: "我的账号" }).count(), 1);
      assert.equal(await page.getByRole("link", { name: "前往登录" }).count(), 1);
      await page
        .getByRole("status")
        .filter({ hasText: "登录状态已失效，请重新登录。" })
        .waitFor();
      await page.waitForLoadState("networkidle");
      assert.equal(await page.locator(".admin-sidebar [aria-current=page]").getAttribute("href"), href);
    } else if (href === "/admin/model-providers") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      await page.getByRole("heading", { name: "模型供应商", exact: true }).waitFor();
      await page.getByRole("status").filter({ hasText: "当前账号没有管理模型供应商的权限。" }).waitFor();
      assert.equal(await page.locator("#model-provider").count(),0,"ordinary invited administrator must not receive provider configuration");
      const modelProvidersResponse = await restrictedModelProvidersResponse;
      assert.equal(modelProvidersResponse.status(), 403);
      assert.equal("data" in await modelProvidersResponse.json(), false, "forbidden provider response contains no configuration");
      modelProviderForbiddenReadConfirmed = true;
    } else if (href === "/admin/accounts") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      assert.equal(await page.getByRole("heading", { name: "账号管理", exact: true }).count(), 1);
      await page.getByRole("status").filter({ hasText: "登录状态已失效，请重新登录。" }).waitFor();
      await page.getByRole("link", { name: "前往登录", exact: true }).waitFor();
    } else if (href === "/admin/licensing") {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      await page.getByRole("heading", { name: "授权码管理", exact: true }).waitFor();
      await page.getByLabel("激活码 / 续期码").waitFor();
      assert.equal(await page.locator('#admin-group-accounts-security a[aria-current="page"]').getAttribute("href"), href);
    } else if (["/admin/campus-people","/admin/public-teachers","/admin/parent-reviews"].includes(href)) {
      assert.equal(await page.locator(".migration-notice").count(), 0);
      await page.locator(href === "/admin/campus-people" ? "[data-directory-state=READY]" : "[data-community-state=READY]").waitFor();
    } else {
      assert.equal(await page.locator(".migration-notice").count(), 1, href);
    }
  }

  await page.goto(`${baseUrl}/admin/activities`, { waitUntil: "networkidle" });
  await page.waitForURL("**/admin/home-content");
  const activitiesPanel = page.getByRole("region", { name: "校区活动", exact: true });
  await activitiesPanel.getByRole("heading", { name: "科学小实验", exact: true }).waitFor();
  assert.doesNotMatch(await activitiesPanel.innerText(), /仅展示固定合成活动/u);
  if (process.env.ADMIN_ACTIVITIES_EVIDENCE_DIR) {
    const evidenceDir = resolve(process.env.ADMIN_ACTIVITIES_EVIDENCE_DIR);
    await mkdir(evidenceDir, { recursive: true });
    await page.screenshot({
      path: resolve(evidenceDir, "desktop.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileToggle = page.locator(".nav-toggle");
    if ((await mobileToggle.getAttribute("aria-expanded")) === "true") {
      await mobileToggle.click();
    }
    await page.waitForFunction(
      () => getComputedStyle(document.querySelector(".admin-sidebar")).visibility === "hidden",
    );
    assert.equal(await mobileToggle.getAttribute("aria-expanded"), "false");
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      true,
      "Activity page must fit a 390px mobile viewport.",
    );
    await page.screenshot({
      path: resolve(evidenceDir, "mobile-390.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1365, height: 900 });
  }

  await page.goto(`${baseUrl}/admin/public-teachers`,{waitUntil:"networkidle"});
  const publicTeachersPanel=page.locator("[data-community-state=READY]");
  await publicTeachersPanel.waitFor();
  for(const [label,value] of [["姓名","虚构教师甲"],["学历","大学本科"],["职位","老师"],["专长","英语与数学"]])
    await publicTeachersPanel.getByLabel(label,{exact:true}).fill(value);
  await publicTeachersPanel.getByRole("button",{name:"保存资料",exact:true}).click();
  await page.getByRole("status").getByText("已保存。",{exact:true}).waitFor();
  const teacherCard = page.locator("[data-teacher-id]");
  await teacherCard.getByText("草稿", { exact: true }).waitFor();
  await teacherCard.getByRole("button", { name: "编辑资料", exact: true }).click();
  await publicTeachersPanel.getByLabel("公开状态", { exact: true }).selectOption("PUBLISHED");
  await publicTeachersPanel.getByRole("button", { name: "保存资料", exact: true }).click();
  await teacherCard.getByText("公开展示中", { exact: true }).waitFor();
  page.once("dialog", async (dialog) => {
    assert.match(dialog.message(), /确定删除「虚构教师甲」/u);
    await dialog.accept();
  });
  await teacherCard.getByRole("button", { name: "删除资料", exact: true }).click();
  await teacherCard.getByText("已归档", { exact: true }).waitFor();
  assert.equal(communityWrites.length, 3);
  assert.deepEqual(communityWrites.map((entry) => entry.version), [0, 1, 2]);
  assert.deepEqual(communityWrites.map((entry) => entry.status), ["DRAFT", "PUBLISHED", "ARCHIVED"]);
  await page.reload({ waitUntil: "networkidle" });
  await teacherCard.getByText("已归档", { exact: true }).waitFor();
  assert.equal(await teacherCard.getByRole("button", { name: "删除资料", exact: true }).count(), 0);
  assert.equal(communityFixture.teachers[0].version,3,"刷新必须回读当前草稿/发布状态，不能重置为假数据");
  if(process.env.ADMIN_PUBLIC_TEACHERS_EVIDENCE_DIR){
    const evidenceDir=resolve(process.env.ADMIN_PUBLIC_TEACHERS_EVIDENCE_DIR);await mkdir(evidenceDir,{recursive:true});
    await page.screenshot({path:resolve(evidenceDir,"desktop.png"),fullPage:true});
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
    await page.screenshot({path:resolve(evidenceDir,"mobile.png"),fullPage:true});
    await page.setViewportSize({width:1365,height:900});
  }

  const homeContentKey = "home-content-synthetic-east";
  const homeDraftPath = `/api/admin/institution/home/${homeContentKey}/draft`;
  const homeContentCalls = [];
  let persistedHomeContent = null;
  await page.route("**/api/admin/**", async (route) => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    if (url.pathname === "/api/admin/me" && method === "GET")
      return fulfillJson(route, {
        data: { actor_id: "00000000-0000-4000-8000-000000000041",
          display_name: "合成首页编辑员",
          memberships: [{ status: "ACTIVE", capabilities: ["content:write", "content:publish"] }],
        },
      });
    if (url.pathname !== homeDraftPath &&
      !url.pathname.startsWith(`/api/admin/institution/home/${homeContentKey}/`))
      return route.fallback();

    homeContentCalls.push({ method, path: url.pathname });
    if (url.pathname === homeDraftPath && method === "GET") {
      if (persistedHomeContent) return fulfillJson(route, { data: persistedHomeContent });
      expectedHomeDraftNotFoundResponses += 1;
      return fulfillJson(route, { error: { code: "NOT_FOUND_SCOPED" } }, 404);
    }
    if (url.pathname === homeDraftPath && (method === "POST" || method === "PUT")) {
      const body = route.request().postDataJSON();
      const expectedVersion = persistedHomeContent?.version ?? null;
      assert.equal(body.expected_version, expectedVersion);
      persistedHomeContent = {
        content_key: homeContentKey,
        title: body.payload.title,
        type: "HOME_BLOCK",
        status: "DRAFT",
        version: (expectedVersion ?? 0) + 1,
        visibility: "PUBLIC",
        body: body.payload.body,
        synthetic_data: true,
      };
      return fulfillJson(route, { data: persistedHomeContent }, method === "POST" ? 201 : 200);
    }
    if (method === "POST" && /\/(publish|unpublish)$/u.test(url.pathname)) {
      const body = route.request().postDataJSON();
      assert.ok(persistedHomeContent);
      assert.equal(body.expected_version, persistedHomeContent.version);
      persistedHomeContent = {
        ...persistedHomeContent,
        status: url.pathname.endsWith("/publish") ? "PUBLISHED" : "UNPUBLISHED",
        version: persistedHomeContent.version + 1,
      };
      return fulfillJson(route, { data: persistedHomeContent });
    }
    return fulfillJson(route, { error: { code: "NOT_FOUND" } }, 404);
  });

  const initialHomeDraftRead = page.waitForResponse(
    (response) =>
      response.url() === `${baseUrl}${homeDraftPath}` &&
      response.request().method() === "GET",
  );
  await page.goto(`${baseUrl}/admin/home-content`, {
    waitUntil: "networkidle",
  });
  assert.equal((await initialHomeDraftRead).status(), 404);
  const homeContentPanel = page.locator(".home-content-panel");
  await page.getByRole("heading", { name: "首页展示", exact: true }).waitFor();
  await page.getByText("其他首页内容与发布状态", { exact: true }).click();
  await homeContentPanel.getByText("未保存", { exact: true }).waitFor();
  assert.doesNotMatch(await homeContentPanel.innerText(), /仅使用合成示例资料/u);
  assert.match(await homeContentPanel.innerText(), /未保存/u);
  assert.equal(homeContentCalls.filter((call) => call.method !== "GET").length, 0);
  if (process.env.ADMIN_HOME_CONTENT_EVIDENCE_DIR) {
    const evidenceDir = resolve(process.env.ADMIN_HOME_CONTENT_EVIDENCE_DIR);
    await mkdir(evidenceDir, { recursive: true });
    await page.screenshot({
      path: resolve(evidenceDir, "desktop.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(
      () => getComputedStyle(document.querySelector(".admin-sidebar")).visibility === "hidden",
    );
    assert.equal(await page.locator(".nav-toggle").getAttribute("aria-expanded"), "false");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await page.screenshot({
      path: resolve(evidenceDir, "mobile.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1365, height: 900 });
  }
  await page.getByLabel("首页标题").fill("同芯学园校区服务介绍");
  await page.getByLabel("首页摘要").fill("欢迎查看本批合成校区服务内容。");
  await page.getByLabel("首页正文").fill("这是一条虚构的首页内容，保存后才会创建。");
  await homeContentPanel.getByRole("button", { name: "保存草稿" }).click();
  await homeContentPanel.getByRole("status").getByText("草稿已保存。内容尚未公开。", { exact: true }).waitFor();
  await homeContentPanel.getByText("v1", { exact: true }).waitFor();
  assert.deepEqual(
    homeContentCalls.filter(({ method }) => method !== "GET").map(({ method }) => method),
    ["POST"],
  );
  await homeContentPanel.getByRole("button", { name: "发布" }).click();
  await homeContentPanel.getByRole("status").getByText("首页内容已发布，可由访客查看。", { exact: true }).waitFor();
  await homeContentPanel.getByText("已发布", { exact: true }).waitFor();
  await homeContentPanel.getByText("v2", { exact: true }).waitFor();
  await page.reload({ waitUntil: "networkidle" });
  await page.getByText("其他首页内容与发布状态", { exact: true }).click();
  await page.getByLabel("首页标题").waitFor();
  assert.equal(await page.getByLabel("首页标题").inputValue(), "同芯学园校区服务介绍");
  await page.locator(".home-content-controls").getByText("已发布", { exact: true }).waitFor();
  await page.locator(".home-content-controls").getByText("v2", { exact: true }).waitFor();
  const reloadedHomeContentPanel = page.locator(".home-content-panel");
  await reloadedHomeContentPanel.getByRole("button", { name: "下架" }).click();
  await reloadedHomeContentPanel.getByRole("status").getByText("首页内容已下架，访客页不再展示。", { exact: true }).waitFor();
  await reloadedHomeContentPanel.locator(".home-content-controls").getByText("已下架", { exact: true }).waitFor();
  await reloadedHomeContentPanel.locator(".home-content-controls").getByText("v3", { exact: true }).waitFor();
  assert.doesNotMatch(await page.locator("body").innerText(), /home-content-synthetic-east/u);

  await page.goto(`${baseUrl}/admin/audit-logs`, { waitUntil: "networkidle" });
  const auditRows = page.locator(".audit-log-row");
  await auditRows.first().waitFor();
  assert.equal(await auditRows.count(), 6);
  const firstAuditRow = auditRows.first();
  assert.match(await firstAuditRow.innerText(), /发布内容/u);
  assert.match(await firstAuditRow.innerText(), /首页内容/u);
  assert.match(await firstAuditRow.innerText(), /已完成/u);
  assert.doesNotMatch(
    await page.locator("body").innerText(),
    /CONTENT_PUBLISHED|HOME_CONTENT|00000000-0000-4000-8000-000000000003|synthetic-home-announcement|correlation-synthetic-audit-001|trace-synthetic-audit-001|synthetic-reference/u,
  );
  assert.doesNotMatch(await page.locator("body").innerText(), /本机合成数据|合成资料/u);
  if (process.env.ADMIN_AUDIT_EVIDENCE_DIR) {
    const evidenceDir = resolve(process.env.ADMIN_AUDIT_EVIDENCE_DIR);
    await mkdir(evidenceDir, { recursive: true });
    await page.screenshot({
      path: resolve(evidenceDir, "desktop.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(
      () => getComputedStyle(document.querySelector(".admin-sidebar")).visibility === "hidden",
    );
    assert.equal(await page.locator(".nav-toggle").getAttribute("aria-expanded"), "false");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await page.screenshot({
      path: resolve(evidenceDir, "mobile.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1365, height: 900 });
  }
  if (nextMode !== "start") {
    await page.goto(baseUrl + "/admin/privacy-requests", { waitUntil: "networkidle" });
    const originalPrivacy = structuredClone(currentAdminFixture.privacyRequests[0]), privacyId = originalPrivacy.id;
    const privacyArticle = () => page.locator("article[data-privacy-id='" + privacyId + "']");
    await privacyArticle().waitFor(); assert.equal(await page.locator("article[data-privacy-id]").count(), 1);
    assert.equal(await privacyArticle().getByRole("button", { name: "受理申请", exact: true }).isEnabled(), false);
    await privacyArticle().getByLabel("我已核对本项申请", { exact: true }).check();
    let responseWait = page.waitForResponse(response => response.url() === baseUrl + "/api/admin/governance/privacy-requests/" + privacyId + "/review" && response.request().method() === "POST");
    await privacyArticle().getByRole("button", { name: "受理申请", exact: true }).click();
    let reviewResponse = await responseWait; assert.equal(reviewResponse.status(), 200);
    let reviewedPrivacy = (await reviewResponse.json()).data;
    assert.equal(reviewedPrivacy.status, "IN_REVIEW"); assert.equal(reviewedPrivacy.version, originalPrivacy.version + 1); assert.equal(reviewedPrivacy.dataChanged, false);
    await privacyArticle().getByLabel("给申请人的反馈", { exact: true }).waitFor();
    assert.equal(await privacyArticle().getByLabel("我已核对本项申请", { exact: true }).isChecked(), false);
    const privacyReply = "模拟反馈：已核对本项申请，未执行任何资料删除。";
    await privacyArticle().getByLabel("给申请人的反馈", { exact: true }).fill(privacyReply);
    assert.equal(await privacyArticle().getByRole("button", { name: "发送处理反馈", exact: true }).isEnabled(), false);
    await privacyArticle().getByLabel("我已核对本项申请", { exact: true }).check();
    responseWait = page.waitForResponse(response => response.url() === baseUrl + "/api/admin/governance/privacy-requests/" + privacyId + "/review" && response.request().method() === "POST");
    await privacyArticle().getByRole("button", { name: "发送处理反馈", exact: true }).click();
    reviewResponse = await responseWait; assert.equal(reviewResponse.status(), 200); reviewedPrivacy = (await reviewResponse.json()).data;
    assert.equal(reviewedPrivacy.status, "RESPONDED"); assert.equal(reviewedPrivacy.version, originalPrivacy.version + 2); assert.equal(reviewedPrivacy.response, privacyReply); assert.equal(reviewedPrivacy.dataChanged, false);
    await privacyArticle().getByText("机构反馈：" + privacyReply, { exact: true }).waitFor();
    assert.equal(await privacyArticle().getByRole("button", { name: "受理申请", exact: true }).count(), 0);
    assert.equal(await privacyArticle().getByRole("button", { name: "发送处理反馈", exact: true }).count(), 0);
    assert.equal(await privacyArticle().getByLabel("我已核对本项申请", { exact: true }).count(), 0);
    assert.equal((await privacyArticle().innerText()).includes(privacyId), true, "The current UI intentionally displays the public application number.");
    assert.equal((await page.locator("body").innerText()).includes(originalPrivacy.bindingId), false);
    assert.equal((await page.locator("body").innerHTML()).includes(originalPrivacy.bindingId), false);
    assert.equal(currentAdminFixture.privacyRequests[0].dataChanged, false);
    if (process.env.ADMIN_PRIVACY_EVIDENCE_DIR) {
      const evidenceDir = resolve(process.env.ADMIN_PRIVACY_EVIDENCE_DIR);
      await mkdir(evidenceDir, { recursive: true });
      await page.screenshot({
        path: resolve(evidenceDir, "desktop.png"),
        fullPage: true,
      });
      await page.setViewportSize({ width: 390, height: 844 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
      await page.screenshot({
        path: resolve(evidenceDir, "mobile.png"),
        fullPage: true,
      });
      await page.setViewportSize({ width: 1365, height: 900 });
    }
    const unchangedBusinessSnapshot = structuredClone({ staffCatalog: currentAdminFixture.staffCatalog, consents: currentAdminFixture.consents, privacyRequests: currentAdminFixture.privacyRequests });
    // These are UI mock response-scope boundaries, not proof of real backend campus authorization.
    for (const [scope, expectedStatus, statusText] of [["EMPTY_OTHER_CAMPUS", 200, "当前校区暂无申请。"], ["DENIED", 403, "当前账号无权审核此校区隐私申请。"]]) {
      currentAdminFixture.readScope = scope;
      if (scope === "DENIED") {
        assert.equal(privacyDeniedPhase, "INACTIVE");
        privacyDeniedPhase = "DENIED_REFRESH";
      }
      const scopeResponseWait = page.waitForResponse(response => response.url() === baseUrl + "/api/admin/governance/privacy-requests" && response.request().method() === "GET");
      await page.getByRole("button", { name: "刷新申请", exact: true }).click();
      const scopeResponse = await scopeResponseWait; assert.equal(scopeResponse.status(), expectedStatus);
      const scopeReply = await scopeResponse.json();
      if (expectedStatus === 200) assert.deepEqual(scopeReply.data, []);
      else assert.equal("data" in scopeReply, false);
      await page.getByRole("status").filter({ hasText: statusText }).waitFor();
      assert.equal(await page.locator("article[data-privacy-id]").count(), 0);
      assert.equal(await page.getByLabel("给申请人的反馈", { exact: true }).count(), 0);
      assert.deepEqual({ staffCatalog: currentAdminFixture.staffCatalog, consents: currentAdminFixture.consents, privacyRequests: currentAdminFixture.privacyRequests }, unchangedBusinessSnapshot);
      if (scope === "DENIED") {
        assert.equal(privacyDeniedResponses.length, 1);
        assert.equal(privacyDeniedResponses[0].request, scopeResponse.request());
        privacyDeniedUiVerified = true;
      }
    }
    privacyDeniedPhase = "COMPLETE";
    currentAdminFixture.readScope = "PRIMARY";
    await page.getByRole("button", { name: "刷新申请", exact: true }).click();
    await privacyArticle().getByText("机构反馈：" + privacyReply, { exact: true }).waitFor();
    assert.deepEqual({ staffCatalog: currentAdminFixture.staffCatalog, consents: currentAdminFixture.consents, privacyRequests: currentAdminFixture.privacyRequests }, unchangedBusinessSnapshot);
    assert.equal(currentAdminFixture.requests.some(row => row.method === "DELETE"), false);
    assert.equal(currentAdminFixture.requests.filter(row => row.method === "POST" && row.path.startsWith("/api/admin/governance/privacy-requests/")).length, 2);
  }

  let bindingIdentity = null;
  let parentQueueAttempts = 0;
  const bindingToken = "s".repeat(43);
  const bindingRows = [
    {
      id: "00000000-0000-4000-8000-000000000111",
      student_candidate_ref: "00000000-0000-4000-8000-000000000211",
      applicant_label: "模拟家长甲",
      student_label: "示例学生甲",
      relationship: "GUARDIAN",
      status: "PENDING",
      version: 1,
      submitted_at: "2026-10-18T08:00:00.000Z",
      reviewed_at: null,
    },
    {
      id: "00000000-0000-4000-8000-000000000112",
      student_candidate_ref: "00000000-0000-4000-8000-000000000212",
      applicant_label: "模拟家长乙",
      student_label: "示例学生乙",
      relationship: "GUARDIAN",
      status: "PENDING",
      version: 1,
      submitted_at: "2026-10-18T08:05:00.000Z",
      reviewed_at: null,
    },
  ];
  const bindingApiRequests = [];
  await page.route("**/api/admin/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace("/api/admin", "");
    if (
      url.origin !== baseUrl ||
      (!["/identity/login", "/identity/logout", "/me"].includes(path) &&
        !path.startsWith("/staff/guardian-binding/"))
    )
      return route.fallback();
    const method = request.method();
    bindingApiRequests.push({ method, path });
    if (path === "/identity/login" && method === "POST") {
      const credentials = JSON.parse(request.postData() ?? "{}");
      const accepted =
        (credentials.username === "reviewer-demo" || credentials.username === "parent-demo") &&
        credentials.password === "synthetic-only-password";
      if (!accepted)
        return route.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({ error: { code: "UNAUTHENTICATED", message: "登录失败。" } }),
        });
      bindingIdentity = credentials.username === "reviewer-demo" ? "reviewer" : "parent";
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: {
          "set-cookie":
            "student_care_admin_session=" +
            bindingToken +
            "; Path=/api/admin; HttpOnly; SameSite=Lax",
        },
        body: JSON.stringify({ data: { expires_at: "2099-01-01T00:00:00.000Z" } }),
      });
    }
    if (path === "/me" && method === "GET") {
      if (!bindingIdentity)
        return route.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({ error: { code: "UNAUTHENTICATED", message: "未登录。" } }),
        });
      const reviewer = bindingIdentity === "reviewer";
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: {
            actor_id: reviewer ? "00000000-0000-4000-8000-000000000104" : "00000000-0000-4000-8000-000000000105",
            display_name: reviewer ? "模拟审核员" : "模拟家长",
            memberships: [
              {
                tenant_id: "synthetic-tenant",
                campus_ids: ["synthetic-campus"],
                status: "ACTIVE",
                capabilities: reviewer
                  ? ["identity:read", "memberships:manage", "binding:review"]
                  : ["identity:read", "binding:apply"],
              },
            ],
          },
        }),
      });
    }
    if (path === "/staff/guardian-binding/applications" && method === "GET") {
      if (bindingIdentity !== "reviewer") {
        if (bindingIdentity === "parent") parentQueueAttempts += 1;
        return route.fulfill({
          status: 403,
          contentType: "application/json",
          body: JSON.stringify({ error: { code: "FORBIDDEN_SCOPE", message: "无审核权限。" } }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: bindingRows.filter((row) => row.status === "PENDING") }),
      });
    }
    const reviewMatch = path.match(
      /^\/staff\/guardian-binding\/applications\/([0-9a-f-]{36})\/review$/iu,
    );
    if (reviewMatch && method === "POST" && bindingIdentity === "reviewer") {
      const submitted = JSON.parse(request.postData() ?? "{}");
      const row = bindingRows.find((candidate) => candidate.id === reviewMatch[1]);
      if (
        !row ||
        row.status !== "PENDING" ||
        submitted.version !== row.version ||
        !["approve", "reject"].includes(submitted.action)
      )
        return route.fulfill({
          status: 409,
          contentType: "application/json",
          body: JSON.stringify({
            error: { code: "VERSION_MISMATCH", message: "申请状态已变化。" },
          }),
        });
      row.status = submitted.action === "approve" ? "APPROVED" : "REJECTED";
      row.version += 1;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: row }),
      });
    }
    if (path === "/identity/logout" && method === "POST") {
      bindingIdentity = null;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: {
          "set-cookie":
            "student_care_admin_session=; Path=/api/admin; HttpOnly; SameSite=Lax; Max-Age=0",
        },
        body: JSON.stringify({ data: { logged_out: true } }),
      });
    }
    return route.fulfill({
      status: 404,
      contentType: "application/json",
      body: JSON.stringify({ error: { code: "NOT_FOUND", message: "未找到。" } }),
    });
  });

  await page.goto(baseUrl + "/admin/binding-review", { waitUntil: "networkidle" });
  await page.locator("[data-binding-review-state='UNAUTHENTICATED']").waitFor();
  await page.getByRole("link", { name: "前往账号登录" }).click();
  await page.waitForURL((url) => url.pathname === "/admin/login");
  assert.equal(new URL(page.url()).searchParams.get("next"), "/admin/binding-review");
  await page.locator("#admin-login-username").fill("missing-demo");
  await page.locator("#admin-login-password").fill("synthetic-only-password");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await page.getByText("账号或密码不正确，请重试。", { exact: true }).waitFor();
  await page.locator("#admin-login-username").fill("reviewer-demo");
  await page.locator("#admin-login-password").fill("synthetic-only-password");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await page.waitForURL("**/admin/binding-review");
  await page.locator("[data-binding-review-state='READY']").waitFor();
  assert.equal(await page.locator(".binding-review-row").count(), 2);
  await page.getByText("模拟家长甲 · 家长关系申请", { exact: true }).waitFor();
  await page.getByText("学生：示例学生甲", { exact: true }).waitFor();
  assert.equal(await page.locator("#binding-review-profile").count(), 0);
  assert.equal(
    await page.locator("#admin-navigation a[aria-current='page']").getAttribute("href"),
    "/admin/binding-review",
  );
  assert.doesNotMatch(
    await page.locator("body").innerText(),
    /00000000-0000-4000|student_candidate_ref/u,
  );

  if (process.env.ADMIN_BINDING_EVIDENCE_DIR) {
    const evidenceDir = resolve(process.env.ADMIN_BINDING_EVIDENCE_DIR);
    await mkdir(evidenceDir, { recursive: true });
    await page.screenshot({ path: resolve(evidenceDir, "desktop.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(
      () => getComputedStyle(document.querySelector(".admin-sidebar")).visibility === "hidden",
    );
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await page.screenshot({ path: resolve(evidenceDir, "mobile.png"), fullPage: true });
    await page.setViewportSize({ width: 1365, height: 900 });
  }

  const firstApplication = page.locator(".binding-review-row").nth(0);
  await page.locator("[data-binding-review-confirm]").check();
  await firstApplication.getByRole("button", { name: "确认关系" }).click();
  await page.getByText("关系申请已确认。", { exact: true }).waitFor();
  assert.equal(await page.locator(".binding-review-row").count(), 1);
  await page.locator("[data-binding-review-confirm]").check();
  await page
    .locator(".binding-review-row")
    .first()
    .getByRole("button", { name: "拒绝申请" })
    .click();
  await page.getByText("关系申请已拒绝。", { exact: true }).waitFor();
  assert.equal(await page.locator(".binding-review-row").count(), 0);
  await page.getByRole("button", { name: "退出登录" }).click();
  await page.waitForURL((url) => url.pathname === "/admin/login");
  assert.equal(new URL(page.url()).searchParams.get("next"), "/admin/binding-review");

  // This legacy single-app fixture tests the destination only; real cross-app
  // parent rendering and API denial are covered by website-role-navigation.spec.
  await page.route(baseUrl + "/web/parent/home", (route) => route.fulfill({
    status: 200, contentType: "text/html",
    body: "<main data-parent-redirect-target>Parent redirect fixture</main>",
  }));
  await page.locator("#admin-login-username").fill("parent-demo");
  await page.locator("#admin-login-password").fill("synthetic-only-password");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await page.waitForURL("**/web/parent/home");
  await page.locator("[data-parent-redirect-target]").waitFor();
  assert.equal(await page.locator(".binding-review-row").count(), 0);
  assert.equal(parentQueueAttempts, 0);
  await page.goto(baseUrl + "/admin/login?next=" + encodeURIComponent("/admin/binding-review"));
  await page.locator("#admin-login-username").fill("reviewer-demo");
  await page.locator("#admin-login-password").fill("synthetic-only-password");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await page.waitForURL("**/admin/binding-review");
  await page.locator("[data-binding-review-state='READY']").waitFor();
  assert.ok(
    bindingApiRequests.some(({ method, path }) => method === "POST" && path === "/identity/login"),
  );
  assert.ok(localApiCalls.length > 0);
  assert.equal(
    localApiCalls.every(({ path }) => path.startsWith("/local/")),
    true,
  );
  assert.equal(
    localApiCalls.filter(
      ({ method, path }) =>
        !["GET", "POST"].includes(method) &&
        !(
          method === "PATCH" &&
          (/^\/local\/memberships\/[0-9a-f-]{36}$/iu.test(path) ||
            /^\/local\/staff-credentials\/[0-9a-f-]{36}$/iu.test(path))
        ),
    ).length,
    0,
  );
  assert.deepEqual(
    localApiCalls.filter(({ path }) => path.startsWith("/local/monthly-feedback")),
    [],
    "The invited monthly page must not call the old local monthly endpoints.",
  );
  const credentialCalls = localApiCalls.filter(({ path }) =>
    path.startsWith("/local/staff-credentials"),
  );
  assert.equal(
    credentialCalls.every(
      ({ method, path }) =>
        (method === "GET" && path === "/local/staff-credentials") ||
        (method === "POST" && path === "/local/staff-credentials") ||
        (method === "PATCH" && /^\/local\/staff-credentials\/[0-9a-f-]{36}$/iu.test(path)),
    ),
    true,
  );
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 1365);

  const desktop = await page.evaluate(() => {
    const sidebar = document.querySelector(".admin-sidebar").getBoundingClientRect();
    const content = document.querySelector("main").getBoundingClientRect();
    return {
      sidebarLeft: sidebar.left,
      sidebarWidth: sidebar.width,
      contentLeft: content.left,
      pageWidth: document.documentElement.scrollWidth,
    };
  });
  assert.equal(desktop.sidebarLeft, 0);
  assert.ok(desktop.contentLeft >= desktop.sidebarWidth, JSON.stringify(desktop));
  assert.equal(desktop.pageWidth, 1365, JSON.stringify(desktop));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${baseUrl}/admin/institution`, { waitUntil: "networkidle" });
  if (process.env.ADMIN_INSTITUTION_OVERVIEW_EVIDENCE_DIR) {
    const evidenceDir = resolve(process.env.ADMIN_INSTITUTION_OVERVIEW_EVIDENCE_DIR);
    await mkdir(evidenceDir, { recursive: true });
    await page.screenshot({
      path: resolve(evidenceDir, "mobile-390.png"),
      fullPage: true,
    });
  }
  const toggle = page.locator(".nav-toggle");
  assert.equal(await toggle.isVisible(), true);
  assert.equal(await page.locator("#admin-navigation").isVisible(), false);
  await toggle.focus();
  await page.keyboard.press("Enter");
  assert.equal(await toggle.getAttribute("aria-expanded"), "true");
  await page.waitForFunction(
    () => document.querySelector(".admin-sidebar").getBoundingClientRect().x === 0,
  );
  const drawer = await page.locator(".admin-sidebar").boundingBox();
  assert.equal(drawer?.x, 0);
  assert.ok((drawer?.width ?? 391) <= 300);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await page.keyboard.press("Escape");
  assert.equal(await toggle.getAttribute("aria-expanded"), "false");
  assert.equal(await toggle.evaluate((button) => document.activeElement === button), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);

  await page.setViewportSize({ width: 320, height: 568 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  await toggle.focus();
  await page.keyboard.press("Space");
  assert.equal(await toggle.getAttribute("aria-expanded"), "true");
  await page.waitForFunction(
    () => Math.abs(document.querySelector(".admin-sidebar").getBoundingClientRect().x) < 0.5,
  );
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  await page.keyboard.press("Escape");
  assert.equal(await toggle.getAttribute("aria-expanded"), "false");
  assert.equal(await toggle.evaluate((button) => document.activeElement === button), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  await page.waitForFunction(
    () => document.querySelector(".admin-sidebar").getBoundingClientRect().right <= 0,
  );
  if (process.env.ADMIN_INSTITUTION_OVERVIEW_EVIDENCE_DIR) {
    const evidenceDir = resolve(process.env.ADMIN_INSTITUTION_OVERVIEW_EVIDENCE_DIR);
    await page.screenshot({
      path: resolve(evidenceDir, "mobile-320.png"),
      fullPage: true,
    });
  }

  if (process.env.ADMIN_NEXT_EVIDENCE_DIR) {
    const evidenceDir = resolve(process.env.ADMIN_NEXT_EVIDENCE_DIR);
    await mkdir(evidenceDir, { recursive: true });
    // Capture both responsive layouts on the same document so viewport-triggered prefetches can finish.
    assert.equal(new URL(page.url()).pathname, "/admin/institution");
    await page.setViewportSize({ width: 1365, height: 900 });
    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      window.scrollTo(0, 0);
    });
    await page.waitForFunction(() => window.scrollY === 0);
    await page.screenshot({
      path: resolve(evidenceDir, "desktop.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      window.scrollTo(0, 0);
    });
    await page.waitForFunction(() => window.scrollY === 0);
    const mobileTopGeometry = await page.evaluate(() => {
      const menu = document.querySelector(".nav-toggle");
      const bar = document.querySelector(".mobile-navigation-bar");
      const heading = document.querySelector("#main-content h1");
      const skipLink = document.querySelector(".skip-link");
      if (!menu || !bar || !heading || !skipLink) throw new Error("移动端导航检查所需元素缺失。");
      const menuRect = menu.getBoundingClientRect();
      const barRect = bar.getBoundingClientRect();
      const headingRect = heading.getBoundingClientRect();
      const skipRect = skipLink.getBoundingClientRect();
      const barStyle = getComputedStyle(bar);
      return {
        viewportWidth: window.innerWidth,
        pageWidth: document.documentElement.scrollWidth,
        scrollY: window.scrollY,
        menu: { top: menuRect.top, bottom: menuRect.bottom, left: menuRect.left },
        bar: {
          top: barRect.top,
          bottom: barRect.bottom,
          left: barRect.left,
          right: barRect.right,
          backgroundColor: barStyle.backgroundColor,
          zIndex: barStyle.zIndex,
        },
        heading: { top: headingRect.top, bottom: headingRect.bottom },
        skipLink: { top: skipRect.top, bottom: skipRect.bottom },
      };
    });
    assert.equal(mobileTopGeometry.viewportWidth, 390, JSON.stringify(mobileTopGeometry));
    assert.equal(mobileTopGeometry.pageWidth, 390, JSON.stringify(mobileTopGeometry));
    assert.equal(mobileTopGeometry.scrollY, 0, JSON.stringify(mobileTopGeometry));
    const topMenuOffset = mobileTopGeometry.menu.top - mobileTopGeometry.bar.top;
    const bottomMenuOffset = mobileTopGeometry.bar.bottom - mobileTopGeometry.menu.bottom;
    assert.ok(Math.abs(topMenuOffset - bottomMenuOffset) < 0.5, JSON.stringify(mobileTopGeometry));
    assert.ok(mobileTopGeometry.menu.bottom - mobileTopGeometry.menu.top >= 44, JSON.stringify(mobileTopGeometry));
    assert.ok(
      mobileTopGeometry.menu.bottom < mobileTopGeometry.heading.top,
      JSON.stringify(mobileTopGeometry),
    );
    assert.equal(mobileTopGeometry.bar.top, 0, JSON.stringify(mobileTopGeometry));
    assert.equal(mobileTopGeometry.bar.bottom, 64, JSON.stringify(mobileTopGeometry));
    assert.equal(mobileTopGeometry.bar.left, 0, JSON.stringify(mobileTopGeometry));
    assert.equal(mobileTopGeometry.bar.right, 390, JSON.stringify(mobileTopGeometry));
    assert.equal(mobileTopGeometry.bar.backgroundColor, "rgb(250, 250, 243)");
    assert.equal(mobileTopGeometry.bar.zIndex, "40");
    assert.ok(mobileTopGeometry.skipLink.bottom <= 0, JSON.stringify(mobileTopGeometry));
    await page.screenshot({
      path: resolve(evidenceDir, "mobile.png"),
    });
    await page.evaluate(() => window.scrollTo(0, 64));
    await page.waitForFunction(() => window.scrollY >= 64);
    const mobileScrolledGeometry = await page.evaluate(() => {
      const menu = document.querySelector(".nav-toggle");
      const bar = document.querySelector(".mobile-navigation-bar");
      const heading = document.querySelector(
        "#main-content #campus-composition",
      );
      if (!menu || !bar || !heading) throw new Error("移动端菜单栏、按钮或校区人员卡片标题缺失。");
      const rect = menu.getBoundingClientRect();
      const barRect = bar.getBoundingClientRect();
      const headingRect = heading.getBoundingClientRect();
      return {
        viewportWidth: window.innerWidth,
        pageWidth: document.documentElement.scrollWidth,
        scrollY: window.scrollY,
        menuTop: rect.top,
        menuBottom: rect.bottom,
        contentHeadingTop: headingRect.top,
        barTop: barRect.top,
        barBottom: barRect.bottom,
        barLeft: barRect.left,
        barRight: barRect.right,
        barBackground: getComputedStyle(bar).backgroundColor,
      };
    });
    assert.equal(mobileScrolledGeometry.viewportWidth, 390, JSON.stringify(mobileScrolledGeometry));
    assert.equal(mobileScrolledGeometry.pageWidth, 390, JSON.stringify(mobileScrolledGeometry));
    assert.ok(mobileScrolledGeometry.scrollY >= 64, JSON.stringify(mobileScrolledGeometry));
    const scrolledTopMenuOffset = mobileScrolledGeometry.menuTop - mobileScrolledGeometry.barTop;
    const scrolledBottomMenuOffset = mobileScrolledGeometry.barBottom - mobileScrolledGeometry.menuBottom;
    assert.ok(Math.abs(scrolledTopMenuOffset - scrolledBottomMenuOffset) < 0.5, JSON.stringify(mobileScrolledGeometry));
    assert.equal(mobileScrolledGeometry.barTop, 0, JSON.stringify(mobileScrolledGeometry));
    assert.equal(mobileScrolledGeometry.barBottom, 64, JSON.stringify(mobileScrolledGeometry));
    assert.equal(mobileScrolledGeometry.barLeft, 0, JSON.stringify(mobileScrolledGeometry));
    assert.equal(mobileScrolledGeometry.barRight, 390, JSON.stringify(mobileScrolledGeometry));
    assert.equal(mobileScrolledGeometry.barBackground, "rgb(250, 250, 243)");
    assert.ok(
      mobileScrolledGeometry.barBottom < mobileScrolledGeometry.contentHeadingTop,
      JSON.stringify(mobileScrolledGeometry),
    );
    await page.screenshot({ path: resolve(evidenceDir, "mobile-scrolled.png") });
    await page.screenshot({
      path: resolve(evidenceDir, "mobile-full-page-diagnostic.png"),
      fullPage: true,
    });
    console.info(
      `[mobile-nav-viewport] top=${JSON.stringify(mobileTopGeometry)} scrolled=${JSON.stringify(mobileScrolledGeometry)}`,
    );
  }

  if (process.env.ADMIN_MONTHLY_FEEDBACK_EVIDENCE_DIR) {
    const evidenceDir = resolve(process.env.ADMIN_MONTHLY_FEEDBACK_EVIDENCE_DIR);
    await page.route("**/api/admin/**", monthlyApiFixture);
    await page.context().clearCookies({ name: "student_care_admin_session" });
    try {
      monthlyFeedbackRows.forEach((row) => {
        row.status = "SUBMITTED";
        row.version += 1;
        row.actions = ["confirm", "return"];
      });
      await page.goto(`${baseUrl}/admin/login?next=%2Fadmin%2Fmonthly-feedback-review`, {
        waitUntil: "networkidle",
      });
      await page.locator("#admin-login-username").fill("monthly-reviewer-demo");
      await page.locator("#admin-login-password").fill("synthetic-only-password");
      await page.getByRole("button", { name: "登录", exact: true }).click();
      await page.waitForURL("**/admin/monthly-feedback-review");
      for (const [width, height, filename] of [
        [390, 844, "mobile-390.png"],
        [320, 700, "mobile-320.png"],
      ]) {
        await page.setViewportSize({ width, height });
        await page.locator("[data-monthly-feedback-state='READY']").waitFor();
        assert.equal(await page.locator("[data-monthly-feedback-row]").count(), 2);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
        await page.screenshot({
          path: resolve(evidenceDir, filename),
          fullPage: true,
        });
      }
    } finally {
      monthlySignedIn = false;
      await page.unroute("**/api/admin/**", monthlyApiFixture);
      await page.context().clearCookies({ name: "student_care_admin_session" });
      await page.setViewportSize({ width: 1365, height: 900 });
    }
  }

  assert.deepEqual(monthlyLegacyRequests, []);
  await Promise.all(adminMeHeaderReads);
  const cancelledNavigationRequests = failedRequests.filter(({ url, error }) => {
    const requestUrl = new URL(url);
    return (
      error === "net::ERR_ABORTED" &&
      requestUrl.origin === baseUrl &&
      requestUrl.searchParams.has("_rsc")
    );
  });
  const expectedLocalConnectionCancellations = failedRequests.filter(({ url, error }) => {
    const requestUrl = new URL(url);
    return (
      error === "net::ERR_ABORTED" &&
      requestUrl.origin === localApiOrigin &&
      requestUrl.pathname === "/local/sessions"
    );
  });
  const expectedAdminMeNavigationCancellations = failedRequests.filter((request) => {
    const requestUrl = new URL(request.url);
    const failurePage = new URL(request.pageUrl);
    const requestStart = request.requestStart;
    if (
      request.error !== "net::ERR_ABORTED" ||
      request.isNavigationRequest ||
      request.resourceType !== "fetch" ||
      requestUrl.origin !== baseUrl ||
      requestUrl.pathname !== "/api/admin/me" ||
      !requestStart ||
      requestStart.method !== "GET" ||
      requestStart.hasSessionCookie !== false ||
      failurePage.origin !== baseUrl ||
      !expectedRoutes.some(([href]) => href === failurePage.pathname)
    )
      return false;

    const navigatedBeforeFailure = mainFrameNavigations.some((navigation) => {
      const destination = new URL(navigation.url);
      return (
        navigation.sequence > requestStart.sequence &&
        navigation.sequence < request.failureSequence &&
        destination.origin === failurePage.origin &&
        destination.pathname === failurePage.pathname
      );
    });
    if (!navigatedBeforeFailure) return false;

    const sourcePage = new URL(requestStart.pageUrl);
    if (
      sourcePage.origin !== baseUrl ||
      requestStart.frameUrl !== requestStart.pageUrl ||
      ![
        "/admin/leave-review",
        "/admin/health-incident-review",
        "/admin/staff-tasks",
        "/admin/staff-daily-review",
        "/admin/monthly-feedback-review",
      ].includes(sourcePage.pathname)
    )
      return false;

    const response = adminMeResponseEvents.find(
      (event) => event.requestStart?.sequence === requestStart.sequence,
    );
    const finished = adminMeFinishedEvents.some(
      (event) => event.requestStart?.sequence === requestStart.sequence,
    );
    return (
      response?.status === 401 &&
      response.sequence > requestStart.sequence &&
      response.sequence < request.failureSequence &&
      !finished
    );
  });
  // ProviderPanel aborts its in-flight read during React Strict Mode's development effect replay.
  // Accept at most one exact GET cancellation, and only after the same page confirmed its expected 403 for the authenticated, non-operator fixture.
  const expectedModelProviderStrictModeCancellations = failedRequests.filter((request) => {
    const requestUrl = new URL(request.url);
    const requestStart = request.requestStart;
    if (
      nextMode !== "dev" ||
      request.error !== "net::ERR_ABORTED" ||
      request.isNavigationRequest ||
      request.resourceType !== "fetch" ||
      requestUrl.origin !== baseUrl ||
      requestUrl.pathname !== "/api/admin/model-providers" ||
      requestStart?.method !== "GET" ||
      new URL(requestStart.pageUrl).origin !== baseUrl ||
      new URL(requestStart.pageUrl).pathname !== "/admin/model-providers" ||
      !modelProviderForbiddenReadConfirmed
    )
      return false;
    return true;
  });
  assert.ok(
    expectedModelProviderStrictModeCancellations.length <= 1,
    `模型供应商页 Strict Mode 取消次数超出预期：${JSON.stringify(expectedModelProviderStrictModeCancellations)}`,
  );
  // During development Strict Mode can cancel the mount GET and start it again.
  // Only the second GET of that same visit can witness the replacement.
  const expectedReadReplays = failedRequests.filter((request) => {
    const start = request.requestStart;
    return nextMode === "dev" && request.error === "net::ERR_ABORTED" && start?.attempt === 1 &&
      request.pageUrl === start.pageUrl && isReplayRead(start.pageUrl, request.url) &&
      completedSecondReadByVisit.get(start.key) > request.failureSequence;
  });
  const communityReplays = expectedReadReplays.filter(request => request.url === baseUrl + "/api/admin/community");
  const queueReplays = expectedReadReplays.filter(request => request.url === baseUrl + workbenchEndpoint && request.requestStart.pageUrl === baseUrl + "/admin/workbench");
  assert.equal(new Set(communityReplays.map(request => request.requestStart.navigationSequence)).size,
    communityReplays.length, "each visit can replay the community read only once");
  assert.ok(queueReplays.length <= 1, "only the initial workbench queue read may replay");
  assert.ok(communityReplays.length <= 4, "only one replay for each of the four community page visits");
  const unexpectedFailedRequests = failedRequests.filter(
    (request) =>
      !cancelledNavigationRequests.includes(request) &&
      !expectedLocalConnectionCancellations.includes(request) &&
      !expectedAdminMeNavigationCancellations.includes(request) &&
      !expectedModelProviderStrictModeCancellations.includes(request) &&
      !expectedReadReplays.includes(request),
  );

  const adminMeFailedRequests = failedRequests
    .filter(({ url }) => new URL(url).pathname === "/api/admin/me")
    .map(({ url, error, requestStart, failureSequence, failedAt, pageUrl }) => ({
      url: new URL(url).origin + new URL(url).pathname,
      error,
      requestStart,
      failureSequence,
      failedAt,
      pageUrl,
    }));
  if (process.env.ADMIN_ME_REQUEST_CONTEXT_FILE) {
    await writeFile(
      resolve(process.env.ADMIN_ME_REQUEST_CONTEXT_FILE),
      JSON.stringify(
        {
          requests: adminMeFailedRequests.map(({ requestStart, ...failure }) => ({
            ...failure,
            requestStart,
          })),
          responses: adminMeResponseEvents,
          finished: adminMeFinishedEvents,
        },
        null,
        2,
      ) + "\n",
      "utf8",
    );
  }

  const expectedAuthenticationErrors = browserErrors.filter((message) =>
    message.includes("401 (Unauthorized)"),
  );
  const expectedHomeDraftNotFoundConsoleErrors = browserErrors.filter((message) =>
    message.includes("404 (Not Found)"),
  );
  const homeDraftNotFoundPath = `/api/admin/institution/home/${homeContentKey}/draft`;
  const actualHomeDraftNotFoundResponses = notFoundResponses.filter(
    ({ method, path }) => method === "GET" && path === homeDraftNotFoundPath,
  );
  assert.equal(actualHomeDraftNotFoundResponses.length, expectedHomeDraftNotFoundResponses);
  assert.deepEqual(notFoundResponses, actualHomeDraftNotFoundResponses);
  assert.equal(
    expectedHomeDraftNotFoundConsoleErrors.length,
    expectedHomeDraftNotFoundResponses,
    "Only the explicitly missing synthetic home draft may produce a 404 console entry.",
  );
  const unexpectedBrowserErrors = browserErrors.filter(
    (message) =>
      !message.includes("401 (Unauthorized)") && !message.includes("404 (Not Found)"),
  );
  assert.deepEqual(unexpectedBrowserErrors, []);
  assert.ok(providerDeniedResponses.length >= 1 && providerDeniedResponses.length <= 2);
  assert.equal(providerDeniedConsoleErrors.length, providerDeniedResponses.length, "only the exact authenticated non-operator GET may log its expected 403");
  if (nextMode !== "start") {
    assert.equal(privacyDeniedPhase, "COMPLETE");
    assert.equal(privacyDeniedUiVerified, true);
    assert.equal(privacyDeniedResponses.length, 1);
    assert.equal(privacyDeniedConsoleErrors.length, privacyDeniedResponses.length, "Only the exact privacy DENIED refresh GET may log this expected 403.");
    assert.equal(privacyDeniedConsoleErrors[0].responseIndex, 0);
    assert.equal(privacyDeniedConsoleErrors[0].phase, privacyDeniedResponses[0].phase);
  } else {
    assert.deepEqual(privacyDeniedResponses, []);
    assert.deepEqual(privacyDeniedConsoleErrors, []);
  }
  assert.equal(expectedAuthenticationErrors.length, expectedAdminUnauthorizedResponses);
  if (unexpectedFailedRequests.length > 0) {
    console.error(
      `[failed-request-lifecycle] ${JSON.stringify({ unexpectedFailedRequests, mainFrameNavigations, adminMeResponseEvents, adminMeFinishedEvents, expectedAdminMeNavigationCancellations, expectedModelProviderStrictModeCancellations })}`,
    );
  }
  assert.deepEqual(unexpectedFailedRequests, []);
  assert.deepEqual(externalRequests, []);
  const cancelledAdminSources = expectedAdminMeNavigationCancellations.map(
    (request) => new URL(request.requestStart.pageUrl).pathname,
  );
  // App Router development Strict Mode can replay each effect once; keep a strict two-request cap per source.
  const cancellationsBySource = new Map();
  for (const source of cancelledAdminSources) {
    cancellationsBySource.set(source, (cancellationsBySource.get(source) ?? 0) + 1);
  }
  assert.equal(
    [...cancellationsBySource.values()].every((count) => count <= 2),
    true,
    `每个匿名页面最多允许两次开发模式重复请求取消：${JSON.stringify(expectedAdminMeNavigationCancellations)}`,
  );
  assert.ok(
    cancelledAdminSources.filter((path) =>
      ["/admin/leave-review", "/admin/health-incident-review"].includes(path),
    ).length <= 4,
    `管理端审核页切换取消次数超出已观察上限：${JSON.stringify(expectedAdminMeNavigationCancellations)}`,
  );
  assert.ok(
    cancelledAdminSources.filter((path) =>
      ["/admin/staff-tasks", "/admin/staff-daily-review"].includes(path),
    ).length <= 4,
    `老师页匿名响应取消次数超出已观察上限：${JSON.stringify(expectedAdminMeNavigationCancellations)}`,
  );
  assert.ok(
    cancelledAdminSources.filter((path) => path === "/admin/monthly-feedback-review").length <= 2,
    `月度页匿名响应取消次数超出上限：${JSON.stringify(expectedAdminMeNavigationCancellations)}`,
  );
  assert.ok(
    expectedLocalConnectionCancellations.length <= 2,
    `本机初始化会话取消次数超出新增平台页后的上限：${JSON.stringify(expectedLocalConnectionCancellations)}`,
  );
  console.info(
    `已逐项复核 ${browserRouteOrder.length} 个机构管理端导航目标与页面标题；平台专用入口另行验证机构角色403。Next 导航中止 ${cancelledNavigationRequests.length} 条，审核页当前用户请求中止 ${expectedAdminMeNavigationCancellations.length} 条，本机初始化会话取消 ${expectedLocalConnectionCancellations.length} 条（均已单独识别）。`,
  );
});

test("production admin retains old routes and shows content and files at their current destinations", async (t) => {
  const { browser, baseUrl } = await launchAdminBrowser(t, { legacy: false });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.route(/\/api\/admin\/content(?:\/|$)/u, (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/admin/content/gallery") return route.fulfill({ json: { data: null, allowLegacyPresets: false } });
    const data = pathname === "/api/admin/content" ? campusContentFixture
      : pathname === "/api/admin/content/introductions" ? { campusId: "00000000-0000-4000-8000-000000000065", campusName: "虚构校区", introduction: null }
      : { teachers: [], libraries: [] };
    return route.fulfill({ json: { data } });
  });
  await page.route("**/api/admin/library/items", (route) => route.fulfill({ json: { data: { items: [], classIds: [] } } }));
  for (const [previous, current, heading] of [
    ["/admin/activities", "/admin/home-content", "首页展示"],
    ["/admin/publishing", "/admin/home-content", "首页展示"],
    ["/admin/files", "/admin/files", "展示文件管理"],
    ["/admin/staff", "/admin/accounts", "账号管理"],
  ]) {
    await page.goto(baseUrl + previous, { waitUntil: "domcontentloaded" });
    await page.waitForURL(baseUrl + current);
    await page.getByRole("heading", { level: 1, name: heading, exact: true }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    if (previous === "/admin/files") {
      const fileList = page.getByRole("region", { name: "展示文件", exact: true });
      await fileList.getByRole("heading", { name: "教师介绍占位图", exact: true }).waitFor();
      assert.equal(await fileList.getByRole("article").count(), 2);
      assert.doesNotMatch(await fileList.innerText(), /00000000-0000-4000/u);
    } else if (current === "/admin/home-content") {
      await page.getByRole("region", { name: "校区活动", exact: true }).getByRole("heading", { name: "科学小实验" }).waitFor();
      const gallery = page.getByRole("region", { name: "校区动态 · 首页照片", exact: true });
      await gallery.getByRole("combobox", { name: "添加首页照片" }).waitFor();
      assert.equal(await gallery.getByRole("listitem").count(), 0);
      assert.equal(await gallery.locator('option[value^="preset:"]').count(), 0);
      assert.doesNotMatch(await gallery.innerText(), /同芯学园/u);
    }
  }
  await page.goto(baseUrl + "/admin/guides", { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { level: 1, name: "校区管理规范", exact: true }).waitFor();
  await page.getByRole("button", { name: "上传文件", exact: true }).waitFor();
  assert.equal(await page.getByRole("heading", { name: "校区管理规范附件", exact: true }).count(), 0);
  assert.deepEqual(pageErrors, []);
});

test("production admin can reorder and save the configured original campus photos", async (t) => {
  const { browser, baseUrl } = await launchAdminBrowser(t, { organization: originalOrganization });
  const page = await browser.newPage();
  let saved;
  await page.route(/\/api\/admin\/content(?:\/|$)/u, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/admin/content/gallery") {
      if (request.method() === "POST") {
        assert.equal(request.headers()["x-organization-selection"], originalOrganization.id);
        saved = request.postDataJSON();
      }
      const data = saved ? {
        id: "a11ce000-abcd-4000-8000-000000000090", version: 1, status: "DRAFT",
        draft: { version: 1, photos: saved.photos }, published: null, publishedVersion: 0, updatedAt: activityStamp,
      } : null;
      return route.fulfill({ json: { data, allowLegacyPresets: true } });
    }
    const data = path === "/api/admin/content" ? campusContentFixture
      : path === "/api/admin/content/introductions" ? { campusId: fixtureCampusId, campusName: originalOrganization.name, introduction: null }
      : { teachers: [], libraries: [] };
    return route.fulfill({ json: { data } });
  });
  await page.goto(baseUrl + "/admin/home-content");
  const gallery = page.getByRole("region", { name: "同芯学园动态 · 首页照片", exact: true });
  await gallery.getByRole("textbox", { name: "第5张照片标题" }).waitFor();
  assert.equal(await gallery.getByRole("listitem").count(), 5);
  const first = await gallery.getByRole("textbox", { name: "第1张照片标题" }).inputValue();
  await gallery.getByRole("button", { name: "下移第1张" }).click();
  assert.equal(await gallery.getByRole("textbox", { name: "第2张照片标题" }).inputValue(), first);
  await gallery.getByRole("button", { name: "保存首页动态草稿" }).click();
  await gallery.getByRole("status").filter({ hasText: "草稿已保存" }).waitFor();
  assert.equal(saved.version, 0);
  assert.equal(saved.photos.length, 5);
  assert.ok(saved.photos.every((photo) => photo.source === "preset"));
  assert.equal(saved.photos[1].alt, first);
});
