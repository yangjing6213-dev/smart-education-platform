/* global Buffer, fetch */
import { URL } from "node:url";
const { structuredClone } = globalThis;
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir } from "node:fs/promises";
import { parseCampusGalleryRow, parsePublicCampusGallery } from "../../packages/contracts/src/campus-gallery.ts";
import { parsePublicCampusActivities } from "../../packages/contracts/src/campus-content.ts";
import { syntheticGalleryMedia, syntheticPng } from "./helpers/synthetic-gallery.mjs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";
import test from "node:test";
import { browserApiModuleUrl } from "./helpers/release-browser-paths.mjs";
import {
  capture,
  createLocalProfile,
  evaluate,
  localApiRequest,
  navigate,
  startNextBrowser,
  waitForExpression,
} from "./helpers/user-web-next-browser.mjs";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const { createApiApp } = await import(browserApiModuleUrl(repositoryRoot, "nest/api-app.js"));
const { publicCampusReference } = await import(
  browserApiModuleUrl(repositoryRoot, "nest/public-campus-scope.js")
);
const { InMemoryContentRepository } = await import(
  browserApiModuleUrl(repositoryRoot, "modules/content/content.repository.js")
);
const { InstitutionService } = await import(
  browserApiModuleUrl(repositoryRoot, "modules/institution/institution.service.js")
);
const evidenceRoot = resolve(
  repositoryRoot,
  process.env.USER_WEB_E2E_ARTIFACT_ROOT ??
    "artifacts/task20-a1-299-web-canonical-visitor-binding-e2e-20261024",
);
const evidenceRelative = relative(resolve(repositoryRoot, "artifacts"), evidenceRoot);
assert.ok(evidenceRelative && !evidenceRelative.startsWith(".."));
const tenantId = "00000000-0000-4000-8000-000000000001";
const campusId = "00000000-0000-4000-8000-000000000002";
const publicRef = "synthetic-visitor-campus-a1300";

async function createRoleApi(t) {
  const server = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : undefined;
    const token = request.headers.authorization?.replace(/^Bearer /u, "");
    const reply = (status, value) => {
      response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
      response.end(JSON.stringify(value));
    };
    if (request.url === "/identity/login" && request.method === "POST") {
      const role =
        body?.username === "parent-a1582" && body.password === "synthetic-password"
          ? "parent"
          : body?.username === "staff-a1582" && body.password === "synthetic-password"
            ? "staff"
            : undefined;
      if (!role) return reply(401, { error: { code: "INVALID_CREDENTIALS" } });
      return reply(200, {
        data: {
          token_type: "Bearer",
          access_token: `${role}-a1582-access-token-0000000000000000000000000000000000`,
          expires_at: "2099-01-01T00:00:00.000Z",
        },
      });
    }
    if (request.url === "/identity/logout" && request.method === "POST")
      return reply(200, { data: { logged_out: true } });
    const role = token?.startsWith("parent-a1582-")
      ? "parent"
      : token?.startsWith("staff-a1582-")
        ? "staff"
        : undefined;
    if (request.url === "/me" && request.method === "GET" && role) {
      return reply(200, {
        data: {
          actor_id:
            role === "parent"
              ? "00000000-0000-4000-8000-000000000201"
              : "00000000-0000-4000-8000-000000000202",
          display_name: role === "parent" ? "合成家长" : "合成老师",
          memberships: [
            {
              status: "ACTIVE",
              capabilities:
                role === "parent"
                  ? ["care:read", "binding:read", "binding:apply"]
                  : ["task:read", "binding:review", "care:write", "care:review", "daily:read"],
            },
          ],
        },
      });
    }
    return reply(401, { error: { code: "UNAUTHENTICATED" } });
  });
  await new Promise((resolvePromise, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolvePromise);
  });
  t.after(
    async () =>
      new Promise((resolvePromise, reject) => {
        server.close((error) => (error ? reject(error) : resolvePromise()));
      }),
  );
  return `http://127.0.0.1:${server.address().port}`;
}

async function seedTodayDraft(apiBaseUrl, date) {
  const owner = await createLocalProfile(apiBaseUrl, "owner-east");
  const meal = await localApiRequest(apiBaseUrl, "/local/meals", owner, "POST", {
    meal_date: date,
    meal_type: "LUNCH",
    items: ["模拟今日米饭", "模拟今日青菜"],
    notes: "模拟数据：今日公开食谱。",
  });
  const draft = await localApiRequest(apiBaseUrl, `/local/meals/${meal.id}/draft`, owner, "PUT", {
    payload: {
      meal_date: date,
      meal_type: "LUNCH",
      items: ["模拟今日米饭", "模拟今日青菜"],
      notes: "模拟数据：今日公开食谱。",
      private_notes: "模拟食谱内部备注不可公开",
    },
    expected_version: meal.version,
  });
  return { owner, meal: draft };
}

async function assertCompactHomepage(page) {
  assert.equal(await evaluate(page, "document.querySelectorAll('.banner-home .hero-actions, .banner-home a, .banner-home button').length"), 0);
  assert.equal(await evaluate(page, "getComputedStyle(document.querySelector('#site-navigation a[href=\"/web/login\"]')).borderRadius"), "8px");
  assert.equal(await evaluate(page, "[...document.querySelectorAll('#site-navigation a')].every(a => getComputedStyle(a).fontWeight === '400')"), true);
  assert.equal(await evaluate(page, "[...document.querySelectorAll('.banner-home, .public-vertical-section, .site-footer-inner')].every(e => getComputedStyle(e).borderBottomWidth === '0px' && getComputedStyle(e).borderTopWidth === '0px')"), true);
  assert.deepEqual(
    await evaluate(page, "Array.from(document.querySelectorAll('#site-navigation a'), a => a.textContent.trim())"),
    ["首页", "学园介绍", "专业服务", "联系我们", "账号登录"],
  );
  const footer = await evaluate(page, `(() => {
    const node = document.querySelector('#site-footer');
    return {
      height: node.getBoundingClientRect().height,
      links: Array.from(node.querySelectorAll('.website-footer-links a'), a => a.textContent),
    };
  })()`);
  assert.deepEqual(footer.links, ["常见问题与联系", "账号登录", "隐私与个人信息保护", "字体与版权"]);
  assert.ok(footer.height <= 72, "首页页尾高度 " + footer.height + "px 超过 72px");
  const unobstructed = await evaluate(page, `(() => {
    const trigger = document.querySelector('.website-inbox-trigger');
    const start = scrollY;
    const footer = document.querySelector('#site-footer');
    const initialBottom = footer.getBoundingClientRect().bottom + start;
    const clear = [start, initialBottom - innerHeight, document.documentElement.scrollHeight].every(top => {
      scrollTo({ top, behavior: 'instant' });
      const box = trigger.getBoundingClientRect();
      return [...footer.querySelectorAll('a')].every(a => {
        const r = a.getBoundingClientRect();
        return r.right <= box.left || r.bottom <= box.top || r.top >= box.bottom || r.left >= box.right;
      });
    });
    scrollTo({ top: start, behavior: 'instant' });
    return clear && getComputedStyle(trigger).position === 'fixed';
  })()`);
  assert.ok(unobstructed, "站内消息固定在右下角，页脚进入视口和滚到底时均应能完整访问链接。");
}

async function assertHomepagePhotoLayout(page, previous) {
  const layout = await evaluate(page, `(() => {
    const geometry = (image) => {
      const { x, right, width, height } = image.getBoundingClientRect();
      return { x, right, width, height };
    };
    const team = [...document.querySelectorAll('.campus-introduction-photo')].map(geometry);
    const photo = document.querySelector('.campus-carousel-slide[data-active=true] img');
    return { team, campusGrid: geometry(document.querySelector('.campus-introduction-grid')), wide: geometry(photo), slides: [...document.querySelectorAll('.campus-carousel-slide img')].map(geometry), viewportWidth: innerWidth, loaded: photo.complete && photo.naturalWidth > 0 };
  })()`);
  const [firstCampus, secondCampus] = layout.team;
  const near = (left, right) => Math.abs(left - right) <= 1;
  assert.ok(near(firstCampus.width, secondCampus.width) && near(firstCampus.height, secondCampus.height), '校区介绍照片应相同尺寸。');
  assert.ok(near(firstCampus.height, (firstCampus.width * 9) / 16), '校区照片应使用统一比例。');
  assert.ok(near(layout.wide.x, layout.campusGrid.x) && near(layout.wide.right, layout.campusGrid.right), '活动照片应与校区介绍网格对齐。');
  assert.ok(layout.loaded && layout.wide.width > 0 && layout.wide.height > 0, '当前轮播照片必须已加载并实际可见。');
  const expectedRatio = layout.viewportWidth <= 600 ? 3/4 : 980/1605;
  assert.ok(near(layout.wide.height, layout.wide.width * expectedRatio), '轮播照片应保持统一响应式比例并占满宽度，换照片时不能跳动。');
  assert.ok(layout.slides.length > 0 && layout.slides.every(slide => slide.width > 0 && slide.height > 0 && near(slide.width, layout.wide.width) && near(slide.height, layout.wide.height)), '同一视口内所有轮播照片应共享尺寸。');
  if (previous) {
    assert.equal(layout.viewportWidth, previous.viewportWidth, '比较逐图切换尺寸时必须保持同一视口。');
    assert.ok(near(layout.wide.width, previous.width) && near(layout.wide.height, previous.height), '正常逐图切换后轮播尺寸不得跳动。');
  }
  return { viewportWidth: layout.viewportWidth, width: layout.wide.width, height: layout.wide.height };
}

test("visitor home layout, contact intent, and public meals API", async (t) => {
  const institutionService = new InstitutionService(new InMemoryContentRepository());
  const owner = {
    trusted: true,
    actorId: "synthetic-visitor-owner",
    activeMembership: true,
    scope: { tenantId, campusId },
    capabilities: ["content:write", "content:publish"],
  };
  const homeDraft = institutionService.createHomeDraft(owner, "visitor-home", {
    title: "合成访客动态",
    type: "HOME_BLOCK",
    visibility: "PUBLIC",
    body: {
      summary: "仅供本机浏览器验证的公开内容。",
      blocks: [{ kind: "TEXT", text: "这是虚构的校区公开介绍。" }],
    },
    editor_note: "A1.300 synthetic public page fixture",
  });
  assert.equal(homeDraft.ok, true);
  assert.equal(institutionService.publishHome(owner, "visitor-home", 1).ok, true);
  const institutionDraft = institutionService.createInstitutionDraft(
    { ...owner, scope: { tenantId } },
    "visitor-institution",
    {
      title: "合成机构介绍",
      type: "INSTITUTION",
      visibility: "PUBLIC",
      body: {
        summary: "虚构机构的公开简介。",
        blocks: [{ kind: "TEXT", text: "不对应真实机构或儿童。" }],
      },
      editor_note: "A1.300 private institution note",
    },
  );
  assert.equal(institutionDraft.ok, true);
  assert.equal(
    institutionService.publishInstitution(
      { ...owner, scope: { tenantId } },
      "visitor-institution",
      1,
    ).ok,
    true,
  );
  const contacts = [];
  const assets = syntheticGalleryMedia();
  const galleryPhotos = assets.map(({ photo }) => photo);
  assert.equal(galleryPhotos.length, 5);
  const galleryRow = parseCampusGalleryRow({
    id: "00000000-0000-4000-8000-000000001300", version: 2, status: "PUBLISHED",
    draft: { version: 2, photos: galleryPhotos }, published: galleryPhotos, publishedVersion: 2, updatedAt: "2026-12-01T00:00:00.000Z",
  });
  assert.ok(galleryRow, "相册夹具必须是当前契约认可的已发布版本。");
  const publishedGallery = parsePublicCampusGallery({ configured: true, version: galleryRow.publishedVersion, status: galleryRow.status, photos: galleryRow.published });
  assert.ok(publishedGallery);
  const expectedGalleryImages = publishedGallery.photos.map(photo => ({ src: "/api-local/public/content/media/" + photo.id, alt: photo.alt }));
  const expectedGalleryBytes = new Map(assets.map(({ photo, bytes }) => [photo.id, bytes]));
  assert.equal(expectedGalleryBytes.size, 5);
  for (const bytes of expectedGalleryBytes.values()) {
    assert.equal(bytes.subarray(0, 4).toString("ascii"), "RIFF");
    assert.equal(bytes.subarray(8, 12).toString("ascii"), "WEBP");
    assert.ok(bytes.length > 32);
  }
  const campusIntroductions = [{"id":"00000000-0000-4000-8000-000000000031","name":"虚构东校区","description":"虚构东校区的公开介绍。","hasPhoto":true},{"id":"00000000-0000-4000-8000-000000000032","name":"虚构西校区","description":"虚构西校区的公开介绍。","hasPhoto":true}];
  const expectedIntroductionImages = campusIntroductions.map(campus => ({ src: "/api-local/public/content/introductions/" + campus.id + "/photo", alt: campus.name + "照片" }));
  const introductionPhoto = syntheticPng();
  const publicContentReads = [];
  const unexpectedContentOperations = [];
  const unexpectedContentOperation = async () => { unexpectedContentOperations.push("UNEXPECTED_CONTENT_OPERATION"); assert.fail("访客相册夹具不得调用管理写入或私有媒体接口。"); };
  const campusContentOperations = {
    media: {
      list: unexpectedContentOperation, upload: unexpectedContentOperation, metadata: unexpectedContentOperation,
      command: unexpectedContentOperation, read: unexpectedContentOperation,
      async publicImage(scope, id) {
        assert.deepEqual(scope, { tenantId, campusId });
        const bytes = expectedGalleryBytes.get(id);
        if (!bytes) return unexpectedContentOperation();
        publicContentReads.push(id);
        return { mime: "image/webp", bytes };
      },
    },
    activities: { list: unexpectedContentOperation, save: unexpectedContentOperation, command: unexpectedContentOperation, async publicList(scope) { assert.deepEqual(scope, { tenantId, campusId }); publicContentReads.push("activities"); return []; } },
    gallery: { list: unexpectedContentOperation, save: unexpectedContentOperation, command: unexpectedContentOperation, async publicList(scope) { assert.deepEqual(scope, { tenantId, campusId }); publicContentReads.push("gallery"); return structuredClone(publishedGallery); } },
    introductions: { async contactNames(scope) { assert.deepEqual(scope, { tenantId, campusId }); return ["四小校区"]; }, get: unexpectedContentOperation, write: unexpectedContentOperation, async publicList(scope) { assert.deepEqual(scope, { tenantId, campusId }); publicContentReads.push("introductions"); return structuredClone(campusIntroductions); } },
    async introductionPhoto(scope, id) { assert.deepEqual(scope, { tenantId, campusId }); assert(campusIntroductions.some(campus => campus.id === id)); return { mime: "image/png", bytes: introductionPhoto }; },
  };
  assert.deepEqual(parsePublicCampusActivities({ activities: [] }), []);
  const publicApi = await createApiApp({
    campusContentOperations,
    institutionService,
    getPublicMealScope: (request) => publicCampusReference(request) === publicRef ? { tenantId, campusId } : undefined,
    webContactOperations: {
      submit: async (scope, input) => {
        assert.deepEqual(scope, { tenantId, campusId });
        contacts.push(input);
        return "ACCEPTED";
      },
      list: async () => [],
    },
    getPublicInstitutionScope: (request, kind) =>
      publicCampusReference(request) === publicRef
        ? kind === "INSTITUTION"
          ? { tenantId }
          : { tenantId, campusId }
        : undefined,
  });
  await publicApi.listen(0, "127.0.0.1");
  let publicApiClosed = false;
  t.after(async () => {
    if (!publicApiClosed) await publicApi.close();
  });
  const publicApiUrl = "http://127.0.0.1:" + publicApi.getHttpServer().address().port;
  const galleryReadback = await fetch(`${publicApiUrl}/public/content/gallery?public_ref=${publicRef}`);
  assert.equal(galleryReadback.status, 200);
  assert.deepEqual(parsePublicCampusGallery((await galleryReadback.json()).data), publishedGallery);
  const publicReadsBeforeForeignScope = publicContentReads.length;
  const foreignGallery = await fetch(`${publicApiUrl}/public/content/gallery?public_ref=synthetic-unconfigured-campus`);
  assert.equal(foreignGallery.status, 403);
  await foreignGallery.body?.cancel();
  assert.equal(publicContentReads.length, publicReadsBeforeForeignScope, "无效公开校区引用不能读取合成相册。");
  const foreignAsset = await fetch(publicApiUrl + "/public/content/media/" + galleryPhotos[0].id + "?public_ref=synthetic-unconfigured-campus");
  assert.equal(foreignAsset.status, 403);
  await foreignAsset.body?.cancel();
  assert.equal(publicContentReads.length, publicReadsBeforeForeignScope, "无效校区不能读取合成媒体。");
  const oldApi = process.env.PUBLIC_API_BASE_URL;
  const oldRef = process.env.PUBLIC_CAMPUS_REF;
  process.env.PUBLIC_API_BASE_URL = publicApiUrl;
  process.env.PUBLIC_CAMPUS_REF = publicRef;
  let runtime;
  const roleApiUrl = await createRoleApi(t);
  try {
    runtime = await startNextBrowser(t, {
      repositoryRoot,
      startInviteApi: async () => roleApiUrl,
      licensedPublicRef: publicRef,
    });
  } finally {
    if (oldApi === undefined) delete process.env.PUBLIC_API_BASE_URL;
    else process.env.PUBLIC_API_BASE_URL = oldApi;
    if (oldRef === undefined) delete process.env.PUBLIC_CAMPUS_REF;
    else process.env.PUBLIC_CAMPUS_REF = oldRef;
  }
  const { baseUrl, apiBaseUrl } = runtime;
  const requests = [];
  const pageErrors = [];
  let adminSession = false;
  let page;
  page = await runtime.connectPage((method, params) => {
    if (method === "Network.requestWillBeSent" && /^https?:/u.test(params.request.url)) {
      requests.push({ url: params.request.url, headers: params.request.headers ?? {} });
    }
    if (
      method === "Fetch.requestPaused" &&
      new URL(params.request.url).pathname === "/api/admin/me"
    ) {
      const status = adminSession ? 200 : 401;
      const payload = adminSession
        ? {
            data: {
              actor_id: "00000000-0000-4000-8000-000000000203",
              display_name: "合成机构管理员",
              memberships: [{ status: "ACTIVE", capabilities: ["institution:read"] }],
            },
          }
        : { error: { code: "UNAUTHENTICATED" } };
      void page.send("Fetch.fulfillRequest", {
        requestId: params.requestId,
        responseCode: status,
        responseHeaders: [{ name: "content-type", value: "application/json; charset=utf-8" }],
        body: Buffer.from(JSON.stringify(payload)).toString("base64"),
      });
    }
    if (method === "Runtime.exceptionThrown")
      pageErrors.push(params.exceptionDetails?.text ?? "visitor page exception");
  });
  await page.send("Fetch.enable", {
    patterns: [{ urlPattern: baseUrl + "/api/admin/me", requestStage: "Request" }],
  });
  const anonymousRoot = await fetch(baseUrl + "/", { redirect: "manual" });
  assert.equal(anonymousRoot.status, 200, "根路由应直接展示学园短片。");
  const opening = await anonymousRoot.text();
  assert.match(opening, /id="welcome-title"/u);
  assert.equal(opening.match(/class="website-inbox-trigger"/gu)?.length, 1, "短片页应只有一个站内消息入口。");
  assert.match(opening, /<video\b[^>]*poster="\/assets\/field-poster\.jpg"/u);
  assert.match(opening, /data-welcome-entry="" href="\/home">进入学园<\/a>/u);
  assert.doesNotMatch(opening, /id="school-day"/u);
  const film = await (await fetch(baseUrl + "/?film=1")).text();
  assert.match(film, /id="welcome-title"/u);
  assert.match(film, /<video\b/u);
  assert.doesNotMatch(opening, /id="visitor-home-heading"/u);
  // Give only the first clip a slow connection. An autoplay attribute alone
  // can leave a muted video paused until the entire file is buffered.
  await page.send("Network.emulateNetworkConditionsByRule", {
    offline: false,
    matchedNetworkConditions: [{
      urlPattern: baseUrl + "/assets/campus-enrich.mp4",
      latency: 30, downloadThroughput: 96 * 1024, uploadThroughput: -1,
    }],
  });
  try {
    await navigate(page, baseUrl + "/home", "location.pathname === '/home' && document.querySelector('#visitor-home-heading')");
    await waitForExpression(page, "document.querySelector('.school-day video')", "首页的一日流程视频应就绪");
    await evaluate(page, "document.querySelector('.school-day video').scrollIntoView({ block: 'center' })");
    await waitForExpression(page,
      "(() => { const v = document.querySelector('.school-day video'); return v.readyState >= 3 && v.muted; })()",
      "限速短片需要先缓冲到可播放");
    await waitForExpression(page,
      "(() => { const v = document.querySelector('.school-day video'); return !v.paused && v.currentTime > 0.1; })()",
      "静音短片可播放后应自动起播，无需等到全部载入");
    assert.equal(await evaluate(page, `(async () => {
      const v = document.querySelector('.school-day video');
      v.pause();
      v.dispatchEvent(new Event('canplay'));
      await new Promise(resolve => setTimeout(resolve, 200));
      return v.paused;
    })()`), true, "重新缓冲不能撤销手动暂停");
  } finally {
    await page.send("Network.emulateNetworkConditionsByRule", { offline: false, matchedNetworkConditions: [] });
  }
  for (const [username, root] of [
    ["parent-a1582", "/web/parent/home"],
    ["staff-a1582", "/web/staff/workbench"],
  ]) {
    if (username === "staff-a1582")
      await evaluate(
        page,
        "fetch('/api-local/identity/logout',{method:'POST',credentials:'same-origin'})",
      );
    const loginStatus = await evaluate(
      page,
      `fetch('/api-local/identity/login',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({username:${JSON.stringify(username)},password:'synthetic-password'})}).then(response=>response.status)`,
    );
    assert.equal(
      loginStatus,
      200,
      `合成${username.startsWith("parent") ? "家长" : "老师"}会话应能登录。`,
    );
    await navigate(page, baseUrl + "/web/workspace", `location.pathname === '${root}'`);
    assert.notEqual(await evaluate(page, "location.pathname"), "/visitor");
  }
  await evaluate(
    page,
    "fetch('/api-local/identity/logout',{method:'POST',credentials:'same-origin'})",
  );
  const loginHtml = await (await fetch(baseUrl + "/web/login")).text();
  // Server-rendered next/link and native anchors serialize attributes in different orders.
  const homeBrand = /<a\b(?=[^>]* class="brand")(?=[^>]* href="\/home")(?=[^>]* aria-label="同芯学园首页")[^>]*>/u;
  const loginNavigation = loginHtml.match(/<nav id="site-navigation"[\s\S]*?<\/nav>/u)?.[0] ?? "";
  const loginMenu = loginHtml.match(/<button[^>]+class="menu-toggle"[\s\S]+?<\/button>/u)?.[0] ?? "";
  assert.match(loginMenu, /lucide-menu/u, "手机导航使用有明确菜单含义的图标。");
  assert.ok(
    homeBrand.test(loginHtml),
    "登录页的品牌入口应返回访客首页。",
  );
  assert.doesNotMatch(loginHtml, /class="header-action"|返回访客首页|当前仅使用本机合成资料体验/u);
  assert.doesNotMatch(loginNavigation, /学园动态|#visitor-campus-activity/u);
  assert.match(loginNavigation, /学园介绍/u);
  assert.match(loginNavigation, /专业服务/u);
  assert.match(loginNavigation, /联系我们/u);
  assert.ok(
    /<a\b(?=[^>]* class="brand brand-footer")(?=[^>]* href="\/home")[^>]*>/u.test(loginHtml),
    "登录页页脚的品牌入口应返回访客首页。",
  );
  assert.match(loginNavigation, /href="\/home"/u, "登录页导航应提供访客首页。");
  assert.match(loginNavigation, /<a\b(?=[^>]* href="\/web\/login")(?=[^>]* aria-current="page")[^>]*>/u, "导航应标注当前登录页。");
  const roleRoutes = [
    ...["home", "learning", "binding", "fees", "monthly", "pickup", "leave"].map((page) => ({
      path: `/web/parent/${page}`,
      root: "/web/parent/home",
      role: "家长",
    })),
    ...[
      "workbench",
      "binding",
      "daily",
      "care",
      "care-review",
      "monthly",
      "child-monthly",
      "leave",
    ].map((page) => ({
      path: `/web/staff/${page}`,
      root: "/web/staff/workbench",
      role: "老师",
    })),
  ];
  for (const route of roleRoutes) {
    const response = await fetch(baseUrl + route.path, { redirect: "manual" });
    assert.equal(response.status, 307, route.path + ": 未登录时必须先登录。");
    assert.equal(new URL(response.headers.get("location"), baseUrl).pathname, "/web/login");
    assert.doesNotMatch(await response.text(), /data-(?:staff|parent)-.*state=/u, "拒绝时不输出业务页面。");
  }
  const guestHome = await (await fetch(baseUrl + "/home")).text();
  assert.doesNotMatch(guestHome, /id="welcome-title"|\/assets\/field\.mp4/u);
  const homePlayers = guestHome.match(/<video\b[^>]*>/gu) ?? [];
  assert.equal(homePlayers.length, 1);
  assert.ok(homePlayers[0].includes('src="/assets/campus-enrich.mp4"'));
  assert.match(homePlayers[0], /\bmuted\b/iu);
  assert.match(homePlayers[0], /\bautoplay\b/iu);
  assert.match(guestHome, /href="\/icon.png"/u);
  assert.match(guestHome, homeBrand);
  for (const alias of ["/visitor", "/web/visitor/home"]) {
    const response = await fetch(baseUrl + alias, { redirect: "manual" });
    assert.equal(response.status, 308, alias);
    assert.equal(new URL(response.headers.get("location"), baseUrl).pathname, "/home");
  }
  for (const path of [
    "/home",
    "/visitor",
    "/web/visitor/home",
    "/web/visitor/institution",
    "/web/visitor/day-flow",
    "/visitor/content/visitor-home",
  ]) {
    const response = await fetch(baseUrl + path);
    const body = await response.text();
    assert.equal(response.status, 200, path + "\n" + runtime.nextOutput);
    assert.match(body, /同芯学园/u, path);
    assert.equal(body.match(/class="website-inbox-trigger"/gu)?.length, 1, path);
    assert.doesNotMatch(body, /A1\.300 private institution note|模拟草稿预览/u, path);
    if (["/home", "/visitor", "/web/visitor/home"].includes(path)) {
      assert.match(body, /合成访客动态/u, path);
      assert.doesNotMatch(body, /家长评价整理中/u, path);
      assert.match(body, /id="school-day"/u, path);
      assert.match(body, /同芯校区介绍/u, path);
      assert.doesNotMatch(body, /选校区|预约咨询|走进同芯|向老师咨询校区|意向校区|还不确定|可向老师确认服务时段、接送范围和费用/u, path);
      assert.doesNotMatch(body, /了解教师团队/u, path);
      assert.match(body, /<h2 id="visitor-home-activity-heading">同芯学园动态<\/h2>/u, path);
      assert.doesNotMatch(body, /data-public-meals-state|class="visitor-home-jump"|同芯学园 · (?:校园动态|教师团队)/u, path);
      assert.doesNotMatch(body, /<figcaption>(?:同芯学园校园活动现场|教师团队户外合影|教师团队校区合影)<\/figcaption>/u, path);
      const galleryImages = [...body.matchAll(/class="visitor-home-activity-photo" src="([^"]+)" alt="([^"]+)"/gu)].map(([, src, alt]) => ({ src, alt }));
      assert.deepEqual(galleryImages, expectedGalleryImages, path + "：SSR必须按已发布相册顺序呈现全部五图，不能回退到默认次序。");
      assert.doesNotMatch(body, /src="\/assets\/teacher-team-(?:outdoor|campus)\.jpg"/u, path);
      assert.ok(!body.includes("/assets/campus-dynamics/"), "获准的媒体不能回退到旧静态地址。");
      for (const campus of campusIntroductions) assert.ok(body.includes(campus.description), path);
      assert.ok(body.includes(`alt="${expectedGalleryImages[0].alt}"`), path);
      assert.doesNotMatch(body, /动态照片暂时无法读取|最新活动暂时无法读取|动态照片暂未发布/u, path);
      for (const image of expectedIntroductionImages) assert.ok(body.includes(`src="${image.src}" alt="${image.alt}"`), path);
      assert.doesNotMatch(body, /暂无可展示的活动照片|教师团队照片暂不可用/u, path);
      assert.doesNotMatch(body, /林老师|周老师|许老师/u, path);
      assert.doesNotMatch(body, /本页机构介绍为网站固定文案，目前不由管理后台编辑/u, path);
      assert.doesNotMatch(body, /公开资料使用说明|public-content-notice|查看反馈入口/u, path);
      assert.doesNotMatch(body, /机构介绍与企业文化采用机构提供的正式资料；业务演示数据按页面说明展示/u, path);
      assert.match(body, /字体与版权/u, path);
    } else {
      assert.doesNotMatch(body, /机构介绍与企业文化采用机构提供的正式资料/u, path);
    }
  }
  const missing = await fetch(baseUrl + "/visitor/content/not-published");
  assert.equal(missing.status, 404, "当前配置的公开接口应隐藏未发布内容。");
  assert.doesNotMatch(await missing.text(), /合成访客动态|A1\.300 private institution note/u);

  await navigate(
    page,
    baseUrl + "/web/parent/learning",
    "document.querySelector('.site-header .brand')",
  );
  await evaluate(page, "document.querySelector('.site-header .brand').click()");
  await waitForExpression(
    page,
    "location.pathname === '/home'",
    "家长页头品牌点击后没有返回家长首页。",
  );
  await navigate(page, baseUrl + "/web/visitor/institution", "document.querySelector('.website-breadcrumb')");
  await evaluate(page, "document.querySelector('.website-breadcrumb a').click()");
  await waitForExpression(page, "location.pathname === '/home'", "内容区面包屑返回首页。");
  await navigate(page, baseUrl + "/web/parent/leave", "document.querySelector('.brand-footer')");
  await evaluate(page, "document.querySelector('.brand-footer').click()");
  await waitForExpression(
    page,
    "location.pathname === '/home'",
    "家长页脚品牌点击后没有返回家长首页。",
  );
  await navigate(
    page,
    baseUrl + "/web/visitor/home",
    "document.querySelector('#visitor-home-heading')",
  );
  assert.match(await evaluate(page, "document.body.innerText"), /合成访客动态/u);
  assert.deepEqual(await evaluate(page, "Array.from(document.querySelectorAll('.school-day .day-clip'), b => b.textContent.trim())"),
    ["放学接送", "课堂辅导", "营养用餐", "护送上学"]);
  for (const [step, file] of ["enrich", "fun", "writing", "enrich"].entries()) {
    await waitForExpression(page,
      "(() => {const v=document.querySelector('.school-day video'); return v?.getAttribute('src') === '/assets/campus-" + file + ".mp4' && getComputedStyle(v).objectFit === 'cover' && v.muted && v.autoplay && v.readyState >= 1 && !document.querySelector('.day-clip[aria-pressed=true]')})()",
      "首页静音轮播与点播入口互斥");
    if (step < 3) {
      await evaluate(page, "document.querySelector('.school-day video').dispatchEvent(new Event('ended'))");
    }
  }
  const screenSize = "Array.from(document.querySelectorAll('.day-screen'), e => [e.offsetWidth, e.offsetHeight])";
  const before = await evaluate(page, screenSize);
  assert.ok(before.length === 1 && before[0][1] > 0);
  for (const [index, file, width, seconds] of [[0, "escort", 960, 19.4], [1, "class", 1280, 17.9], [2, "meal", 1280, 26.9], [3, "escort", 960, 19.4], [0, "escort", 960, 19.4]]) {
    await evaluate(page, "document.querySelectorAll('.day-clip')[" + index + "].click()");
    await waitForExpression(page,
      "(() => {const v=document.querySelector('.day-screen video'); return v?.getAttribute('src') === '/assets/campus-" + file + ".mp4' && v.readyState >= 1 && getComputedStyle(v).objectFit === 'cover' && v.videoWidth === " + width + " && v.videoHeight === 720 && Math.abs(v.duration - " + seconds + ") < 0.5 && document.querySelectorAll('.day-clip')[" + index + "].getAttribute('aria-pressed') === 'true'})()",
      "视频来源、原始比例、时长和选中入口一致");
    assert.deepEqual(await evaluate(page, screenSize), before);
  }
  await evaluate(page, "document.querySelector('.day-screen video').dispatchEvent(new Event('error'))");
  await waitForExpression(page, "document.querySelector('.day-screen [role=alert] button')", "播放错误可重试");
  await evaluate(page, "document.querySelector('.day-screen [role=alert] button').click()");
  await waitForExpression(page, "document.querySelector('.day-screen video')?.readyState >= 1", "重试恢复播放器");
  assert.deepEqual(
    await evaluate(page, "['visitor-campus-activity','visitor-teacher-team'].map((id) => document.getElementById(id)?.tabIndex)"),
    [-1, -1],
    "访客首页分区的直达链接仍应有效。",
  );
  assert.equal(
    await evaluate(page, `[...document.querySelectorAll('.visitor-home-intro a')].filter(link => ['校园活动','教师团队','联系意向'].includes(link.textContent.trim())).length`),
    0,
    "首页首屏应移除三个区内快捷入口。",
  );
  assert.equal(
    await evaluate(
      page,
      "document.querySelectorAll('.site-header a[href=\"/web/visitor/day-flow\"]').length",
    ),
    1,
    "页眉应只提供一个通往一日流程说明的入口。",
  );
  assert.equal(
    await evaluate(
      page,
      "document.querySelector('.site-header a[href=\"/web/visitor/day-flow\"]')?.textContent.trim()",
    ),
    "专业服务",
    "专业服务入口应指向真实的一日流程说明页。",
  );
  await evaluate(
    page,
    "document.querySelector('.site-header a[href=\"/web/visitor/day-flow\"]')?.click()",
  );
  await waitForExpression(
    page,
    "location.pathname === '/web/visitor/day-flow' && document.querySelector('#day-flow-heading')",
    "专业服务链接没有打开有效服务说明页。",
  );
  assert.equal(
    await evaluate(page, "document.querySelector('.website-breadcrumb a')?.getAttribute('href')"),
    "/home",
    "一日流程返回应指向可访问的访客首页。",
  );
  assert.equal(await evaluate(page, "document.querySelector('#day button[aria-pressed=true]')?.textContent"), "低年级晚托");
  assert.equal(await evaluate(page, "document.querySelector('#day video')"), null);
  for (const [index, count, time] of [[0,7,"11:50–12:00"], [2,4,"18:15–20:00"], [1,5,"16:44–16:50"]]) {
    await evaluate(page, "document.querySelectorAll('#day button[aria-pressed]')[" + index + "].click()");
    await waitForExpression(page, "document.querySelectorAll('#day li').length === " + count +
      " && document.querySelector('#day').textContent.includes('" + time + "')", "时段应显示核准的作息");
    assert.equal(await evaluate(page, "document.querySelector('#day').textContent.includes('19:10 后不定期开设')"), index !== 0);
  }
  assert.equal(await evaluate(page, "document.querySelector('#day video, #day .day-watch, #day dialog')"), null);
  await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await navigate(
    page,
    baseUrl + "/web/visitor/home",
    "document.querySelector('#visitor-home-heading')",
  );
  await evaluate(
    page,
    "document.querySelector('.campus-carousel-slide[data-active=true] img')?.scrollIntoView({ block: 'center' })",
  );
  await waitForExpression(
    page,
    "document.querySelector('.campus-carousel-slide[data-active=true] img')?.complete && document.querySelector('.campus-carousel-slide[data-active=true] img')?.naturalWidth > 0",
    "校园活动照片没有成功加载。",
  );
  assert.deepEqual(await evaluate(page, "Array.from(document.querySelectorAll('.campus-carousel-slide img')).map(image => ({src:image.getAttribute('src'),alt:image.getAttribute('alt')}))"), expectedGalleryImages);
  assert.equal(await evaluate(page, "document.querySelectorAll('.campus-carousel button.gallery-motion').length"), await evaluate(page, "matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1"));
  await evaluate(page, "document.querySelector('.campus-carousel-viewport').focus()");
  assert.equal(await evaluate(page, "document.activeElement?.classList.contains('campus-carousel-viewport')"), true);
  const pressNextPhoto = async () => {
    await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 });
    await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 });
  };
  let galleryGeometry;
  for (const [index, image] of expectedGalleryImages.entries()) {
    if (index > 0) await pressNextPhoto();
    await waitForExpression(page, `document.querySelector('.campus-carousel-slide[data-active=true] img')?.getAttribute('src') === ${JSON.stringify(image.src)} && document.querySelector('.campus-carousel-slide[data-active=true] img')?.complete && document.querySelector('.campus-carousel-slide[data-active=true] img')?.naturalWidth > 0`, "已发布相册中的每张照片都必须通过键盘切换加载。");
    assert.equal(await evaluate(page, "document.querySelector('[data-carousel-caption]')?.textContent"), image.alt);
    galleryGeometry = await assertHomepagePhotoLayout(page, galleryGeometry);
    const asset = await fetch(baseUrl + image.src);
    assert.equal(asset.status, 200);
    assert.match(asset.headers.get("content-type") ?? "", /^image\/webp(?:;|$)/u);
    assert.deepEqual(Buffer.from(await asset.arrayBuffer()), expectedGalleryBytes.get(galleryPhotos[index].id), "公开素材响应必须与本次合成资产字节一致。");
    assert.ok(publicContentReads.includes(galleryPhotos[index].id));
  }
  await pressNextPhoto();
  await waitForExpression(page, `document.querySelector('.campus-carousel-slide[data-active=true] img')?.getAttribute('src') === ${JSON.stringify(expectedGalleryImages[0].src)}`, "轮播应能正常回到已发布相册首图。");
  assert.ok(publicContentReads.includes("gallery") && publicContentReads.includes("activities") && publicContentReads.includes("introductions"));
  assert.deepEqual(unexpectedContentOperations, []);
  assert.doesNotMatch(
    await evaluate(page, "document.querySelector('.visitor-home-activity-section')?.innerText ?? ''"),
    /暂无可展示的活动照片/u,
  );
  await evaluate(
    page,
    "document.querySelector('.campus-introduction-section')?.scrollIntoView({ block: 'center' })",
  );
  await waitForExpression(
    page,
    "Array.from(document.querySelectorAll('.campus-introduction-photo')).length === 2 && Array.from(document.querySelectorAll('.campus-introduction-photo')).every((image) => image.complete && image.naturalWidth > 0)",
    "已发布的校区照片没有全部成功加载。",
  );
  await waitForExpression(
    page,
    "document.querySelectorAll('.campus-introduction-section .campus-scene-pair img').length === 2 && [...document.querySelectorAll('.campus-scene-pair img')].every(image => image.complete && image.naturalWidth >= 1200 && image.alt && image.getBoundingClientRect().width > 0 && image.getBoundingClientRect().right <= innerWidth + 1)",
    "校区介绍的两张实景照应在访客首页清晰可见。",
  );
  assert.deepEqual(await evaluate(page, "[...document.querySelectorAll('.campus-scene-pair img')].map(image=>image.getAttribute('src'))"),
    ["/assets/tongxin/campus-hall.jpg?v=37b", "/assets/tongxin/campus-reception.jpg?v=37b"]);
  const checkScenes = async () => {
    const window = await evaluate(page, `(() => {
      const frames = document.querySelectorAll('.campus-scene-pair');
      const el = frames[0], box = el.getBoundingClientRect(), style = getComputedStyle(el);
      const photos = [...el.querySelectorAll('img')];
      return { count: frames.length, active: el.querySelectorAll('[data-active=true]').length,
        fit: box.left >= -1 && box.right <= innerWidth + 1 && photos.every(photo => {
          const rect = photo.getBoundingClientRect();
          return photo.naturalWidth === 1920 && photo.naturalHeight === 1080 &&
            Math.abs(rect.width / rect.height - 16 / 9) < 0.015 &&
            Math.abs(rect.left - box.left - el.clientLeft) < 1 && Math.abs(rect.top - box.top - el.clientTop) < 1;
        }),
        border: ['Top','Right','Bottom','Left'].every(edge =>
          parseFloat(style['border'+edge+'Width']) >= 2 && style['border'+edge+'Color'] === 'rgb(112, 173, 57)') };
    })()`);
    assert.deepEqual(window, { count: 1, active: 1, fit: true, border: true });
    assert.equal(await evaluate(page, "getComputedStyle(document.querySelector('.campus-scene-pair')).touchAction"),
      "pan-y pinch-zoom", "横滑切换照片，保留页面上下滚动和双指缩放");
    assert.equal(await evaluate(page,
      "[...document.querySelectorAll('.campus-scene-controls button')].every(button => getComputedStyle(button).backgroundColor === 'rgba(0, 0, 0, 0)')"),
      true, "轮播按钮应透出深色背景，让白色指示点清晰可见");
  };
  await checkScenes();
  await evaluate(page, "document.querySelector('.campus-scene-pair').focus()");
  const firstScene = await evaluate(page, "document.querySelector('.campus-scene-pair [data-active=true] img').alt");
  await pressNextPhoto();
  await waitForExpression(page, `document.querySelector('.campus-scene-pair [data-active=true] img').alt !== ${JSON.stringify(firstScene)}`, "按方向键应切换实景照");
  await checkScenes();
  await evaluate(page, "document.querySelector('.campus-scene-controls button[aria-pressed=false]').click()");
  await waitForExpression(page, `document.querySelector('.campus-scene-pair [data-active=true] img').alt === ${JSON.stringify(firstScene)}`, "点击照片指示器应切回");
  assert.deepEqual(
    await evaluate(
      page,
      "Array.from(document.querySelectorAll('.campus-introduction-photo')).map((image) => ({ src: image.getAttribute('src'), alt: image.getAttribute('alt') }))",
    ),
    expectedIntroductionImages,
  );
  assert.doesNotMatch(
    await evaluate(page, "document.querySelector('.campus-introduction-section')?.innerText ?? ''"),
    /校区介绍暂时无法读取/u,
  );

  assert.equal(await evaluate(page, "document.querySelectorAll('.campus-introduction-section :is(select, a, button):not(.campus-scene-controls button)').length"), 0);
  assert.deepEqual(await evaluate(page, "Array.from(document.querySelectorAll('.campus-introduction-card h3'), h=>h.textContent)"),
    campusIntroductions.map(campus=>campus.name));
  const homeOrigin = await evaluate(page, "performance.timeOrigin");
  await evaluate(page, "document.querySelector('#site-navigation a[href=\"/web/visitor/day-flow\"]').click()");
  await waitForExpression(page, "document.querySelector('.campus-choice select')", "专业服务须显示意向校区。");
  assert.equal(await evaluate(page, "performance.timeOrigin"), homeOrigin, "主导航切页不应重载整个文档。");
  const expectedNames = ["还不确定", "四小校区", ...campusIntroductions.map(item => item.name)];
  assert.deepEqual(await evaluate(page, "Array.from(document.querySelectorAll('.campus-choice option'), o => o.textContent)"), expectedNames);
  await waitForExpression(page, "document.querySelector('#day .day-tabs button[aria-pressed=true]')", "服务页应保留可切换的日程和校区。");
  assert.equal(await evaluate(page, "getComputedStyle(document.querySelector('.website-breadcrumb [aria-current]')).fontWeight"), "400");
  const requestedCampus = campusIntroductions[0].name;
  const selectedCampusUrl = baseUrl + "/web/visitor/contact?campus=" + encodeURIComponent(requestedCampus) + "#contact-intent";
  const campusMatches = `document.querySelector('.campus-choice select')?.value === ${JSON.stringify(requestedCampus)} &&
    document.querySelector('.campus-choice a')?.href === ${JSON.stringify(selectedCampusUrl)} &&
    document.querySelectorAll('.campus-introduction-card').length === 1 &&
    document.querySelector('.campus-introduction-card h3')?.textContent === ${JSON.stringify(requestedCampus)}`;
  await evaluate(page, `(() => {
    const picker = document.querySelector('.campus-choice select');
    picker.value = ${JSON.stringify(requestedCampus)};
    picker.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await waitForExpression(page, campusMatches, "校区筛选、卡片和预约链接必须一致。");
  await navigate(page, selectedCampusUrl, "document.querySelector('#contact-page-heading')");
  await waitForExpression(page, "document.querySelector('#contact-intent-campus')?.value === " + JSON.stringify(requestedCampus),
    "预约表单应带入首次选择的校区。");
  await evaluate(page, "history.back()");
  await waitForExpression(page, campusMatches, "返回后应恢复原校区、卡片和再次预约的链接。");
  const servicesOrigin = await evaluate(page, "performance.timeOrigin");
  await evaluate(page, "document.querySelector('.campus-choice a').click()");
  await waitForExpression(page, "location.pathname === '/web/visitor/contact' && document.querySelector('#contact-page-heading')",
    "返回后再次点击，应进入该校区的预约页。");
  await page.send("Page.bringToFront");
  await waitForExpression(
    page,
    "document.querySelector('#contact-intent-campus')?.value === " + JSON.stringify(requestedCampus),
    "咨询表单应完成初始化并带入已发布校区。",
  );
  await waitForExpression(
    page,
    "document.querySelector('[data-contact-intent-form] #contact-intent-phone')",
    "联系表单未显示手机号码字段。",
  );
  assert.equal(await evaluate(page, "performance.timeOrigin"), servicesOrigin, "带入校区时应保留当前文档。");
  assert.deepEqual(await evaluate(page, "Array.from(document.querySelectorAll('#contact-intent-campus option'), o => o.textContent)"), expectedNames);
  assert.equal(await evaluate(page, "[...document.querySelectorAll('.contact-faq-item')].every(e=>getComputedStyle(e).borderBottomWidth==='0px')"),true);
  const formText = await evaluate(page, "document.querySelector('main')?.innerText ?? ''");
  assert.match(await evaluate(page, "document.querySelector('.banner-contact')?.textContent ?? ''"), /想进一步了解同芯？留下联系方式，请老师回电。来访时间由校区另行确认。/u);
  assert.equal(await evaluate(page, "document.querySelector('.banner-contact img')?.getAttribute('src')"), "/assets/tongxin/bye.webp");
  assert.match(formText, /授权管理员，用于本次咨询联系/u);
  assert.doesNotMatch(formText, /模拟|只展示本地确认流程|仅用于当前浏览器演示/u);
  assert.equal(await evaluate(page, "document.querySelector('#contact-intent-submit').textContent.trim()"), "请老师回电");
  const requestsBeforeSubmit = requests.length;
  await evaluate(page, "document.querySelector('#contact-intent-submit').click()");
  await waitForExpression(
    page,
    "document.querySelector('#contact-intent [aria-invalid=true]') && document.querySelector('#contact-intent-name:focus') && document.querySelector('#contact-intent-phone-error')?.textContent.includes('手机号')",
    "空表单未显示校验提示。",
  );
  await waitForExpression(
    page,
    "document.activeElement === document.querySelector('#contact-intent-name') && document.activeElement.getBoundingClientRect().top >= 0 && document.querySelector('#contact-intent-name-error').getBoundingClientRect().bottom <= innerHeight",
    "联系人输入框和首条错误提示必须同时完整可见。",
  );
  assert.equal(requests.length, requestsBeforeSubmit);
  await evaluate(
    page,
    `(() => {
      const form = document.querySelector('[data-contact-intent-form]');
      form.elements.contactName.value = '合成联系人';
      form.elements.contactPhone.value = '19900000000';
      form.elements.contactTopic.value = 'care';
      form.elements.contactConsent.checked = true;
      form.requestSubmit();
      return true;
    })()`,
  );
  await waitForExpression(
    page,
    "document.querySelector('#contact-intent [role=status]')?.textContent.startsWith('已提交')",
    "联系表单在服务端成功写入后应确认提交。",
  );
  assert.equal(contacts.length, 1);
  assert.equal(contacts[0].contact_name, "合成联系人");
  assert.equal(contacts[0].campus_preference, requestedCampus);
  assert.equal(contacts[0].phone, "19900000000");
  assert.deepEqual(
    JSON.parse(await evaluate(page, "JSON.stringify({local:localStorage.length,session:sessionStorage.length})")),
    { local: 0, session: 0 },
    "访客联系表单不能把联系方式保存到浏览器存储。",
  );

  await navigate(page, baseUrl + "/home", "document.querySelector('#parent-reviews-heading')");
  assert.equal(await evaluate(page, "document.querySelector('[data-contact-intent-form]') === null"), true);
  assert.equal(await evaluate(page, "document.querySelector('.site-header a[href=\"/web/visitor/contact\"]')?.textContent.trim()"), "联系我们");

  await page.send("Emulation.setDeviceMetricsOverride", {
    width: 1365,
    height: 950,
    deviceScaleFactor: 1,
    mobile: false,
  });
  assert.equal(await evaluate(page, "document.documentElement.scrollWidth <= innerWidth"), true);
  await assertCompactHomepage(page);
  await assertHomepagePhotoLayout(page);
  await mkdir(resolve(evidenceRoot, "screenshots"), { recursive: true });
  await evaluate(
    page,
    "document.querySelector('.campus-carousel-slide[data-active=true] img')?.scrollIntoView({ block: 'center' })",
  );
  await capture(page, resolve(evidenceRoot, "screenshots/visitor-activity-desktop.png"));
  await evaluate(
    page,
    "document.querySelector('.campus-introduction-section')?.scrollIntoView({ block: 'start' })",
  );
  await checkScenes();
  await capture(page, resolve(evidenceRoot, "screenshots/visitor-desktop.png"));
  await page.send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 900,
    deviceScaleFactor: 1,
    mobile: true,
  });
  assert.equal(await evaluate(page, "document.documentElement.scrollWidth <= innerWidth"), true);
  await evaluate(
    page,
    "document.querySelector('.campus-introduction-section')?.scrollIntoView({ block: 'start' })",
  );
  await assertCompactHomepage(page);
  await checkScenes();
  await assertHomepagePhotoLayout(page);
  assert.equal(await evaluate(page, "Boolean(document.querySelector('.menu-toggle'))"), true);
  await evaluate(page, "document.querySelector('.menu-toggle').click()");
  await waitForExpression(
    page,
    "document.querySelector('.menu-toggle')?.getAttribute('aria-expanded') === 'true'",
    "手机导航未展开。",
  );
  await capture(page, resolve(evidenceRoot, "screenshots/visitor-mobile.png"));

  const mealDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const fixtures = await seedTodayDraft(apiBaseUrl, mealDate);
  const mealUrl = baseUrl + "/local/public-meals?date=" + mealDate;
  assert.deepEqual(await (await fetch(mealUrl)).json(), [], "草稿不得出现在公开食谱中。");
  const meal = await localApiRequest(
    apiBaseUrl,
    `/local/meals/${fixtures.meal.id}/publish`,
    fixtures.owner,
    "POST",
    {
      expected_version: fixtures.meal.version,
    },
  );
  const published = await (await fetch(mealUrl)).json();
  assert.equal(published.length, 1);
  assert.deepEqual(published[0].items, ["模拟今日米饭", "模拟今日青菜"]);
  assert.deepEqual(Object.keys(published[0]).sort(), [
    "id",
    "items",
    "meal_date",
    "meal_type",
    "notes",
    "published_at",
  ]);
  assert.doesNotMatch(
    JSON.stringify(published),
    /private_notes|tenant_id|campus_id|模拟食谱内部备注不可公开/u,
  );
  await localApiRequest(
    apiBaseUrl,
    `/local/meals/${meal.id}/unpublish`,
    fixtures.owner,
    "POST",
    {
      expected_version: meal.version,
    },
  );
  assert.deepEqual(await (await fetch(mealUrl)).json(), [], "下架食谱不应通过接口显示旧内容。");
  assert.equal(
    requests.some(({ url }) => new URL(url).pathname === "/local/public-meals"),
    false,
    "首页不应再请求食谱接口。",
  );
  assert.ok(
    requests.every(({ url }) => new URL(url).origin === baseUrl),
    "访客页面只能访问本机地址。",
  );
  assert.ok(requests.every(({ url }) => !new URL(url).pathname.startsWith("/assets/campus-dynamics/")));
  assert.deepEqual(pageErrors, []);
  await publicApi.close();
  publicApiClosed = true;

  adminSession = true;
  await navigate(page, baseUrl + "/web/workspace", "location.pathname === '/web/login' && document.querySelector('input[name=username]')");
  assert.notEqual(await evaluate(page, "document.querySelector('[data-invite-state]')?.dataset.inviteState"), "READY");
  assert.equal(await evaluate(page, "document.querySelectorAll('a[data-enter-workspace]').length"), 0);
  assert.equal(await evaluate(page, "(() => {const style=getComputedStyle(document.querySelector('[aria-labelledby=invite-login-title]'));return style.borderTop===style.borderBottom;})()"), true);
  assert.equal(
    await evaluate(page, "location.pathname"),
    "/web/login",
    "没有有效会话 Cookie 时，客户端伪造的管理员响应不能进入受保护工作区。",
  );
});
