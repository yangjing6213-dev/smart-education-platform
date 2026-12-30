import * as beijingTime from "../src/beijing-time.ts";
import * as staffMenu from "../src/components/staff-menu.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { URL } from "node:url";
import { setImmediate } from "node:timers/promises";
import vm from "node:vm";

const require = createRequire(new URL("../package.json", import.meta.url));
const ts = require("typescript");

function mountHome(route, introError = "", props = {}) {
  const routes = [], sessionCalls = [], lifecycle = {};
  const taro = Object.fromEntries(["navigateTo", "redirectTo", "reLaunch"].map(method => [
    method, ({ url }) => { routes.push({ method, url }); return Promise.resolve(); },
  ]));
  taro.getStorageSync = key => props.storage?.get(key);
  taro.setStorageSync = (key, value) => props.storage?.set(key, Array.from(value));
  taro.getCurrentInstance = () => ({ router: { params: props.query ?? {} } });
  taro.getCurrentPages = () => props.stack ?? [];
  taro.setNavigationBarTitle = async ({ title }) => { props.titles?.push(title); };
  taro.navigateBack = () => { routes.push({ method: "navigateBack" }); };
  const states = new Map();
  let cursor = 0;
  const hooks = {
    useState(initial) {
      const index = cursor++;
      if (!states.has(index)) states.set(index, typeof initial === "function" ? initial() : initial);
      return [states.get(index), value => states.set(index, typeof value === "function" ? value(states.get(index)) : value)];
    },
    useMemo: fn => fn(),
    useRef(initial) {
      const i = cursor++;
      if (!states.has(i)) states.set(i, { current: initial });
      return states.get(i);
    },
    useEffect(fn, deps) {
      if (!props.runEffects) return;
      const i = cursor++, previous = states.get(i);
      if (previous && deps && deps.every((v,k) => Object.is(previous.deps[k], v))) return;
      previous?.cleanup?.();
      states.set(i, { deps, cleanup: fn() });
    },
  };
  const jsx = (type, props, key) => ({ type, props, key });
  const unused = () => { throw Error("Navigation rendering must not run a business request"); };
  const module = { exports: {} };
  const widget = { "campus-scenes": "CampusScenes", "teacher-leaves": "TeacherLeaves", "trail-inbox": "TrailInboxCard" }[route];
  const entry = widget ? `../src/components/${route}.tsx` : `../src/pages/${route}/index.tsx`;
  const source = readFileSync(new URL(entry, import.meta.url), "utf8");
  const compiled = ts.transpileModule(props.control ? source + "\nexport {ContactTeacher};" : source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
    target: ts.ScriptTarget.ES2022, esModuleInterop: true,
  } }).outputText;
  vm.runInNewContext(compiled, {
    module, exports: module.exports, setInterval: props.interval ?? globalThis.setInterval, clearInterval: props.cancel ?? globalThis.clearInterval, __TARO_PUBLIC_ASSET_ORIGIN__: "https://media.example.test/",
    require(name) {
      if (name === "../../../beijing-time") return beijingTime;
      if (name.endsWith("brand-assets/school-day")) return require("../../packages/brand-assets/school-day.ts");
      if (name === "react") return hooks;
      if (name === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: "Fragment" };
      if (name === "@tarojs/components") return Object.fromEntries(
        ["Button", "Form", "Image", "Input", "Picker", "Switch", "Text", "Textarea", "View", "Swiper", "SwiperItem", "Video"].map(type => [type, type]),
      );
      if (name === "@tarojs/taro") return { __esModule: true, default: taro,
        useRouter: () => ({params:props.query ?? {}}), useDidShow: fn => { lifecycle.show = fn; }, useDidHide: fn => { lifecycle.hide = fn; }, useUnload: () => {} };
      if (name.endsWith("/navigation")) return { navigateBackOrRedirect: unused };
      if (name.endsWith("public-boundary")) return { withPublicOrganization: Page => Page };
      if (name.endsWith("runtime-session")) { const brand={name:"同芯学园",logo:"brand-logo.png"}; const fixture={ brand, publicHome:"/pages/visitor/home/index",
        snapshot: props.session?.snapshot ?? { status: "SIGNED_OUT", displayName: "", roles: [], message: "" }, logout: async () => { sessionCalls.push("logout"); },
        organizations: { state: { selected: { id: "mock" } } },
        login: async (...args) => {
          sessionCalls.push(args);
          return { status: "READY", roles: ["PARENT"] };
        },
      }; return { rememberedInviteUsername: () => "old-account", saveRememberedInviteUsername: () => {},
        publicEntry: { state: {} }, inviteSession: fixture, useOrganizationPageSession: () => props.session ?? fixture, currentBrand: () => brand, loginPublicHome:()=>"/pages/visitor/home/index" }; }
      if (name.endsWith("contracts/src/workbench-draft")) return require("../../packages/contracts/src/workbench-draft.ts");
      if (name.endsWith("staff-daily/staff-daily")) return require("./src/staff-daily/staff-daily.ts");
      if (name.endsWith("components/staff-jobs")) return { StaffJobs: "StaffJobs" };
      if (name.endsWith("components/report-choices")) return { useReportChoices: () => () => null };
      if (name.endsWith("components/discard-draft-button")) return { DiscardDraftButton: "DiscardDraftButton" };
      if (name.endsWith("role-gate")) return { hasRoleAccess: props.hasRoleAccess ?? ((s,r) => s?.status === "READY" && s.roles.includes(r)) };
      if (name.endsWith("auth/invite-session") || name.endsWith("components/campus-selector")) return {};
      if (name.endsWith("campus/current-campus")) return { selectedCampus: () => props.campus };
      if (name.endsWith("attendance/teacher-leaves")) return { fetchLeaves: props.fetchLeaves };
      if (name.endsWith("website-role")) return { resolveWebsiteIdentity: unused };
      if (name.endsWith("directory/arrivals")) return { attendanceClock:()=>({day:"2026-12-13"}) };
      if (name.endsWith("contracts/src/attendance")) return {};
      if (name.endsWith("campus-directory")) return { directoryObject: unused };
      if (name.endsWith("teacher-attendance-calendar")) return { staffAttendanceSummary: unused };
      if (name.endsWith("attendance/staff-attendance")) return { readAttendance: unused };
      if (name.endsWith("components/teacher-leaves")) return { TeacherLeaves: "TeacherLeaves" };
      if (name.endsWith("components/operation-inbox")) return { OperationInbox:"OperationInbox" };
      if (name.endsWith("components/trail-inbox")) return { TrailInboxCard: "TrailInboxCard" };
      if (name.endsWith("contracts/src/growth-trail-inbox")) return {
        isTrailInbox: value => Array.isArray(value?.notifications),
        trailNotificationLabel: (item, role) => role + " · " + item.kind,
      };
      if (name.endsWith("components/staff-menu")) return staffMenu;
      if (name.endsWith("components/staff-progress")) return { loadStaffProgress: unused };
      if (name.endsWith("staff-binding-review")) return { loadStaffBindingQueue: unused, reviewStaffBinding: unused };
      if (name.endsWith("directory/people-search")) return { MiniPeopleSearch: "MiniPeopleSearch" };
      if (name.endsWith("directory/panel")) return { DirectoryPanel: "DirectoryPanel" };
      if (name.endsWith("notices/parent-notices")) return { loadParentNotices: props.loadNotices ?? (async () => []) };
      if (name.endsWith("components/family-today") || name.endsWith("leave/leave-requests")) return {};
      if (name.endsWith("care-record/care-record")) return { loadParentCareRecords: unused };
      if (name.endsWith("parent-learning-summary")) return {
        selectParentLearningStudent: () => undefined,
        loadParentLearningSummary: unused, requestParentLearningContact: unused, saveParentContactTeacher: unused,
      };
      if (name.endsWith("use-campus-activities")) return {
        usePublicCampusIntroductions: () => ({ campusNames: ["虚构东校区"], introductions: [{ id: "synthetic-east", name: "虚构东校区", description: "虚构校区简介。", hasPhoto: true }], error: introError }),
        usePublicCampusActivities: () => ({ activities: props.activities ?? [], error: props.activityError ?? "", loading: !!props.waiting, reload: props.reloadActivity ?? unused }),
        usePublicCampusGallery: () => ({ gallery: "gallery" in props ? props.gallery : {
          configured: true, status: "PUBLISHED", version: 2,
          photos: [{ source: "media", id: "00000000-0000-4000-8000-000000000031", alt: "合成照片一" }, { source: "media", id: "00000000-0000-4000-8000-000000000032", alt: "合成照片二" }],
        }, error: props.galleryError ?? "", loading: false, reload: props.reloadGallery ?? unused }),
      };
      if (name.endsWith("campus-content-client")) return { getPublishedCampusActivity: (rows,id) => rows.find(row => row.id === id), campusServiceText: campus => campus ? "模拟校区服务与费用" : "", publicCampusContentUrl: path => "/public/content/" + path };
      if (name.endsWith("/components/campus-scenes")) return { CampusScenes: "CampusScenes" };
      if (name.endsWith("institution-profile")) return { INSTITUTION_INTRODUCTION: "模拟机构介绍" };
      if (name.endsWith("community/client")) return { loadPublicCommunity: props.loadReviews ?? unused };
      if (name.endsWith(".css")) return {};
      if (/\.(?:png|jpg)$/u.test(name)) return { __esModule: true, default: name.split("/").at(-1) };
      throw Error("Unexpected page dependency: " + name);
    },
  }, { filename: route + ".js" });
  const component = widget ? module.exports[widget] : props.control ? module.exports.ContactTeacher : module.exports.default;
  let tree = component(props);
  function renderAgain() {
    cursor = 0;
    tree = component(props);
  }
  const nodes = node => Array.isArray(node) ? node.flatMap(nodes)
    : node && typeof node === "object" ? [node, ...nodes(node.props?.children)] : [];
  const text = node => Array.isArray(node) ? node.map(text).join("")
    : node && typeof node === "object" ? text(node.props?.children)
      : typeof node === "string" || typeof node === "number" ? String(node) : "";
  const within = (node, type) => nodes(node).filter(item => item.type === type);
  const findClass = name => nodes(tree).find(node => node.props?.className?.split(" ").includes(name));
  const button = (label, root = tree) => within(root, "Button").find(node => text(node) === label);
  function pathTo(target, node = tree) {
    if (node === target) return [node];
    for (const child of Array.isArray(node) ? node : [node?.props?.children]) {
      if (!child || typeof child !== "object") continue;
      const found = pathTo(target, child);
      if (found) return Array.isArray(node) ? found : [node, ...found];
    }
    return null;
  }
  async function click(node) {
    assert(node, "The requested visible control must exist");
    let stopped = false;
    for (const ancestor of pathTo(node).reverse()) {
      if (stopped) break;
      await ancestor.props?.onClick?.({ stopPropagation: () => { stopped = true; } });
    }
    await setImmediate();
  }
  return { renderAgain, unmount: () => { for (const item of states.values()) item?.cleanup?.(); }, lifecycle, get tree() { return tree; }, routes, sessionCalls, nodes, text, within, findClass, button, click };
}

test("家长联系回执默认仅展示最近一次，北京时间跨日准确，仍有待联系时不开重复入口", async () => {
  const control = { studentLabel:"模拟学生", enabled:true, maxDurationMinutes:15, maxHintLevel:3,
    contactStatus:"NOT_REQUESTED", contactReceipts:[
      { requestedAt:"2026-12-13T15:00:00.000Z", resolvedAt:"2026-12-13T16:05:00.000Z" },
      { requestedAt:"2026-12-11T04:33:00.000Z", resolvedAt:"2026-12-11T08:00:00.000Z" },
    ] };
  const page = mountHome("parent/learning-summary","",{ control, disabled:false });
  assert.match(page.text(page.tree), /申请于 2026-12-13 23:00.*已办结 2026-12-14 00:05/);
  assert.doesNotMatch(page.text(page.tree), /2026-12-11/);
  assert.equal(page.button("再次联系老师").props.disabled,false);
  await page.click(page.button("查看最近 2 条回执"));
  page.renderAgain();
  assert.match(page.text(page.tree), /2026-12-11/);
  control.contactStatus = "RECORDED_LOCAL";
  page.renderAgain();
  assert.equal(page.button("意向已记录").props.disabled, true);
});

test("登录页的家长入口显示陪伴园区，其他角色保留工作台并进入各自首页", async () => {
  for (const [role, label, url] of [
    ["PARENT", "进入同芯智慧陪伴园区", "/pages/parent/home/index"],
    ["STAFF", "进入工作台", "/pages/staff/workbench/index"],
    ["ADMIN", "进入工作台", "/pages/admin/community/index"],
  ]) {
    const page = mountHome("auth/login", "", {
      session: { snapshot: { status: "READY", displayName: "模拟账号", roles: [role], message: "" } },
      hasRoleAccess: (session, requested) => session.roles.includes(requested),
    });
    assert.ok(page.button(label), role);
    await page.click(page.button(label));
    assert.deepEqual(page.routes, [{ method: "redirectTo", url }]);
  }
});

test("WeChat submit reads both current native fields even before a React rerender", async () => {
  const page = mountHome("auth/login");
  const form = page.within(page.tree, "Form")[0];
  assert.ok(form);
  const inputs = page.within(form, "Input");
  assert.deepEqual(inputs.map(node => node.props.name), ["username", "password"]);
  assert.ok(inputs[1].props.password);
  assert.equal(page.button("登录", form).props.formType, "submit");
  const value = { username: "Parent-Demo2", password: " A+b%#示例9 " };
  await Promise.all([form.props.onSubmit({ detail: { value } }), form.props.onSubmit({ detail: { value } })]);
  await setImmediate();
  assert.deepEqual(page.sessionCalls, [[value.username, value.password, true]]);
  assert.deepEqual(page.routes, [{ method: "reLaunch", url: "/pages/parent/home/index" }]);
});

test("经确认的同芯老师和家长首页设置专属标题，不影响其他机构或未登录页", async () => {
  for (const [route, role, title] of [
    ["staff/workbench", "STAFF", "同芯教师助手"],
    ["parent/home", "PARENT", "同芯智慧学园"],
  ]) {
    for (const [original, loggedIn] of [[true, true], [false, true], [true, false]]) {
      const titles = [];
      const snapshot = {status:loggedIn ? "READY" : "SIGNED_OUT", roles:loggedIn ? [role] : []};
      const session = {
        snapshot, brand: { original, name:"模拟机构", logo:"" },
        restore: async () => snapshot,
        getAuthenticated: async () => { throw Error("模拟离线"); },
      };
      const page = mountHome(route, "", {
        session, titles, runEffects:true, stack:[{route:"pages/" + route + "/index"}],
        hasRoleAccess:(current, required) => current.status === "READY" && current.roles.includes(required),
      });
      page.lifecycle.show();
      await setImmediate();
      assert.deepEqual(titles, original && loggedIn ? [title] : []);
      page.unmount();
    }
  }
});

test("老师和家长账号没有切换机构按钮，机构管理员仍可切换", async () => {
  for (const role of ["STAFF", "PARENT", "ADMIN"]) {
    const session = {
      snapshot: {status:"READY", roles:[role]},
      brand: {name:"模拟机构", logo:""},
      organization: {selected:{name:"模拟机构"}},
    };
    const page = mountHome("account", "", {session});
    const change = page.button("模拟机构 · 切换机构");
    if (role === "STAFF") {
      assert.equal(change, undefined);
      await page.click(page.button("返回工作台"));
      assert.deepEqual(page.routes, [{method:"redirectTo", url:"/pages/staff/workbench/index"}]);
    } else if (role === "PARENT") {
      assert.equal(change, undefined);
      assert.doesNotMatch(page.text(page.tree), /版权归 OPPO/u);
    } else {
      assert.ok(change);
      await page.click(change);
      assert.deepEqual(page.routes, [{method:"reLaunch", url:"/pages/organization/index"}]);
    }
  }
});

function trailInbox(role) {
  const requests = [];
  const session = {
    snapshot: { status:"READY", roles:[role.toUpperCase()] },
    postAuthenticated(path, body) {
      return new Promise(resolve => requests.push({path, body:{...body}, resolve}));
    },
  };
  const options = {
    role, session, runEffects:true, campus:"模拟甲校区",
    hasRoleAccess: (s, r) => s.status === "READY" && s.roles.includes(r),
    interval(fn) { options.poll = fn; return 1; },
    cancel() { options.poll = undefined; },
  };
  const page = mountHome("trail-inbox", "", options);
  page.lifecycle.show();
  const scope = "a".repeat(32);
  const item = { id:"00000000-0000-4000-8000-000000000339", className:"模拟班", day:"2026-12-10",
    kind:"publish", count:1, at:"2026-12-10T16:35:00.000Z", mine:false };
  async function respond(index, overrides = {}) {
    requests[index].resolve({ role, scope, classes:[], records:[], notifications:[item], more:false, ...overrides });
    await setImmediate();
    page.renderAgain();
  }
  return { page, options, requests, respond, item, scope };
}

test("成长轨迹站内消息显示班级、笔记日期、北京时间，翻页沿用范围，点击直达笔记", async () => {
  const {page,requests,respond,item,scope} = trailInbox("parent");
  assert.equal(requests.length, 1);
  assert.equal(requests[0].path, "/growth-trail/feed");
  assert.deepEqual(requests[0].body, { inbox:true });
  await respond(0, {more:true, notifications:Array.from({length:10}, (_,i) => ({...item,id:item.id.slice(0,-1)+i}))});
  const text = page.text(page.tree);
  assert.match(text, /模拟班/);
  assert.match(text, /2026-12-10/);
  assert.match(text, /12-11 00:35/);
  assert.match(text, /parent · publish/);
  await page.click(page.button("下一页"));
  assert.deepEqual(requests[1].body, {inbox:true,offset:10,scope});
  await respond(1);
  assert.match(page.text(page.tree), /parent · publish/);
  assert.ok(page.button("上一页"));
  await page.click(page.button("查看笔记"));
  assert.deepEqual(page.routes, [{method:"navigateTo", url:"/trail/index?id="+item.id}]);
  page.unmount();
});

test("老师收到的发布通知可打开，过滤网页互动后按原始页长翻页", async () => {
  const {page,requests,respond,item,scope} = trailInbox("staff");
  const other = Array.from({length:10}, (_, i) => ({
    ...item, id:item.id.slice(0,-1)+i, className:"互动模拟班", mine:true,
    kind:["like","comment","reply","comment-like"][i % 4],
  }));
  await respond(0, {notifications:other, more:true});
  assert.doesNotMatch(page.text(page.tree), /互动模拟班|查看笔记|staff ·/);
  await page.click(page.button("下一页"));
  assert.deepEqual(requests[1].body, {inbox:true,offset:10,scope});
  await respond(1, {notifications:[...other.slice(0,9), {...item,mine:true}], more:true});
  assert.doesNotMatch(page.text(page.tree), /互动模拟班/);
  assert.match(page.text(page.tree), /staff · publish/);
  await page.click(page.button("下一页"));
  assert.deepEqual(requests[2].body, {inbox:true,offset:20,scope});
  page.unmount();
});

test("老师消息前台更新，隐藏或切换校区、身份后不回填旧笔记，异角色响应拒绝展示", async () => {
  const {page,options,requests,respond} = trailInbox("staff");
  await respond(0);
  assert.match(page.text(page.tree), /staff · publish/);
  options.poll();
  page.lifecycle.hide();
  assert.equal(options.poll, undefined);
  await respond(1);
  assert.doesNotMatch(page.text(page.tree), /模拟班/);
  page.lifecycle.show();
  assert.equal(requests.length, 3);
  await respond(2, {role:"parent"});
  assert.doesNotMatch(page.text(page.tree), /模拟班/);
  page.lifecycle.hide();
  page.lifecycle.show();
  options.campus = "模拟乙校区";
  await respond(3);
  assert.doesNotMatch(page.text(page.tree), /模拟班/);
  page.lifecycle.hide();
  page.lifecycle.show();
  options.session.snapshot = {status:"SIGNED_OUT",roles:[]};
  await respond(4);
  assert.doesNotMatch(page.text(page.tree), /模拟班/);
  page.unmount();
});

test("从其他老师页面返回后重新读取请假消息，拒绝过期回执和跨校区显示", async () => {
  const ready = () => ({status:"READY", roles:["STAFF"]});
  const session = { snapshot:ready() };
  const pending = [];
  const options = { session, mode:"messages", runEffects:true, campus:"模拟东校区",
    fetchLeaves: () => new Promise(resolve => pending.push(resolve)) };
  const page = mountHome("teacher-leaves", "", options);
  assert.equal(pending.length, 1);
  page.lifecycle.hide();
  session.snapshot = ready();
  page.lifecycle.show();
  await setImmediate();
  assert.equal(pending.length, 2);
  pending[1]([]);
  pending[0]([{id:"old", status:"APPROVED"}]);
  await setImmediate();
  page.renderAgain();
  assert.equal(page.tree, null);
  page.lifecycle.hide();
  options.campus = "模拟其他校区";
  page.lifecycle.show();
  await setImmediate();
  page.renderAgain();
  assert.equal(pending.length, 2);
  assert.match(page.text(page.tree), /校区或账号已变化/u);
  page.unmount();
});

test("老师工作台把日期放到品牌右边，保留访客首页导航，移除底部重复操作", async () => {
  const p = mountHome("staff/workbench"), header = p.findClass("staff-brand");
  assert.equal(p.within(header, "Image")[0]?.props.src, "brand-logo.png");
  assert.match(p.text(header), /2026-12-13 · 星期日/);
  assert.equal(p.findClass("staff-utility-actions"), undefined);
  assert.equal(p.findClass("staff-intro"), undefined);
  assert.equal(p.findClass("mini-dock"), undefined);
  assert.equal(p.findClass("mini-dock-space"), undefined);
  assert.equal(p.button("退出登录"), undefined);
  await p.click(p.button("返回首页", header));
  assert.deepEqual(p.routes, [{ method: "redirectTo", url: "/pages/visitor/home/index" }]);
  assert.deepEqual(p.sessionCalls, []);
});

test("parent home has no redundant return button and opens the correct pages from the top menu", async () => {
  const snapshot = { status: "READY", roles: ["PARENT"] };
  const session = {
    snapshot,
    brand: { name: "同芯学园", logo: "brand-logo.png", original: true },
    publicHome: "/pages/visitor/home/index",
    restore: async () => snapshot,
    getAuthenticated: async () => { throw new Error("attendance service offline"); },
  };
  const titles = [];
  const p = mountHome("parent/home", "", {
    session, titles, hasRoleAccess: (current, role) => current.roles.includes(role),
  });
  const header = p.findClass("parent-brand");
  assert.equal(p.within(header, "Image")[0]?.props.src, "brand-logo.png");
  assert.equal(p.button("返回首页"), undefined);
  assert.equal(p.within(header, "Button").length, 0);
  p.lifecycle.show();
  await setImmediate();
  p.renderAgain();
  assert.deepEqual(titles, ["同芯智慧学园"]);
  assert.match(p.text(p.findClass("parent-brand")), /2026-12-13 · 星期日/u);
  assert.equal(p.findClass("parent-scene"), undefined);
  assert.equal(p.within(p.tree, "Image").length, 1);
  assert.doesNotMatch(p.text(p.tree), /全家今日|到校记录暂不可用|今日动态|申请记录|健康消息|切换账号|固定题目练习|学习辅助设置|孩子学习摘要/u);
  assert.equal(p.findClass("mini-dock"), undefined);
  assert.equal(p.findClass("mini-dock-space"), undefined);
  const menu = p.findClass("parent-task-actions");
  assert.deepEqual(p.within(menu, "Button").map(p.text), [
    "学园消息0 条待确认", "课后作业", "接送授权", "请假申请", "今日成长轨迹", "查看成长记录",
    "孩子月报", "孩子资料", "申请关联学生", "费用信息", "使用指导", "账号设置",
  ]);
  assert.equal(p.button("返回首页"), undefined);
  assert.equal(p.findClass("parent-return"), undefined);
  assert.deepEqual(p.routes, []);
  for (const label of ["课后作业", "孩子资料", "账号设置"]) {
    await p.click(p.button(label, menu));
  }
  assert.deepEqual(p.routes, [
    { method: "navigateTo", url: "/trail/homework" },
    { method: "navigateTo", url: "/pages/parent/children/index" },
    { method: "navigateTo", url: "/pages/account/index" },
  ]);
});

test("家长首页长按只调整个人入口，换账号或机构后不沿用，通知失败可重试且不显示为零", async () => {
  const storage = new Map(), org = { id: "模拟校区甲" };
  let actor = "模拟家长甲", requests = 0;
  const session = {
    snapshot: { status: "READY", roles: ["PARENT"] },
    brand: { name: "示例学园", original: false },
    restore: async () => session.snapshot,
    organization: { selected: org },
    preferenceActor: () => actor,
    getAuthenticated: async () => [],
  };
  const p = mountHome("parent/home", "", { session, storage,
    loadNotices: async () => {
      if (!requests++) throw new Error("offline");
      return [{ receiptStatus: "ACKNOWLEDGED" }, { receiptStatus: "PENDING" }];
    },
  });
  const show = async () => {
    p.lifecycle.hide();
    p.lifecycle.show();
    await setImmediate();
    p.renderAgain();
  };
  const labels = () => p.within(p.findClass("parent-task-actions"), "Button").map(p.text);
  await show();
  assert.match(labels()[0], /待确认数读取失败/u);
  assert.doesNotMatch(labels()[0], /0 条待确认/u);
  await p.click(p.button("重试读取待确认数"));
  p.renderAgain();
  assert.equal(labels()[0], "学园消息1 条待确认");
  const account = p.button("账号设置");
  account.props.onLongPress();
  await p.click(account);
  p.renderAgain();
  assert.equal(p.routes.length, 0);
  assert.equal(labels()[0], "★ 账号设置");
  assert.deepEqual([...storage.values()], [["/pages/account/index"]]);
  actor = "模拟家长乙";
  await show();
  assert.equal(labels()[0], "学园消息1 条待确认");
  actor = "模拟家长甲";
  org.id = "模拟校区乙";
  await show();
  assert.equal(labels()[0], "学园消息1 条待确认");
  org.id = "模拟校区甲";
  await show();
  assert.equal(labels()[0], "★ 账号设置");
  await p.click(p.button("恢复默认"));
  await show();
  assert.deepEqual(labels().slice(0, 4), ["学园消息1 条待确认", "课后作业", "接送授权", "请假申请"]);
});

test("visitor login is last in the four full-width actions after all home content", async () => {
  const p = mountHome("visitor/home"), header = p.findClass("brand");
  assert.equal(p.within(header, "Image")[0]?.props.src, "brand-logo.png");
  assert.equal(p.within(header, "Button").length, 0);
  assert.equal(p.button("学园介绍"), undefined);
  const footer = p.findClass("mini-home-footer");
  assert(footer);
  assert.equal(p.tree.props.children.at(-1), footer);
  const login = p.button("登录", footer);
  assert(login);
  assert.deepEqual(p.within(footer, "Button").filter(b => b.props.className?.split(" ").includes("mini-home-login")), [login]);
  assert.equal(p.button("预约咨询", footer), undefined);
  const labels = ["了解同芯学园", "专业陪护", "联系我们"];
  const title = p.findClass("day-motto");
  assert.equal(title.props.src, "tongxin-motto.png");
  assert.equal(title.props.ariaLabel, "做有温度的教育，温暖孩子成长路");
  assert.equal(title.props.mode, "widthFix");
  assert.equal(p.findClass("day-welcome").props.src, "tongxin-welcome.png");
  assert.match(p.text(p.findClass("day-flow")), /放学接送课堂辅导营养用餐护送上学/);
  assert.deepEqual(p.within(footer, "Button").map(p.text), [...labels, "登录"]);
  assert.deepEqual(Array.from(footer.props.children, item => item.type), Array(4).fill("Button"));
  for (const label of [...labels, "登录"]) {
    assert.equal(p.within(p.tree, "Button").filter(b => p.text(b) === label).length, 1);
  }
  assert.equal(p.within(p.findClass("mini-home-hero"), "Button").length, 0);
  assert.equal(p.button("了解教师团队"), undefined);
  const intros = p.findClass("mini-campus-introduction-list");
  assert.match(p.text(intros), /虚构东校区虚构校区简介。/u);
  assert.equal(p.within(intros, "Image").length, 1);
  assert.equal(p.within(intros, "Image")[0].props.src, "/public/content/introductions/synthetic-east/photo");
  assert.equal(p.within(intros, "Image")[0].props.ariaLabel, "虚构东校区照片");
  await p.click(login);
  assert.deepEqual(p.routes, [{ method: "navigateTo", url: "/pages/auth/login/index" }], "Login must not also trigger the logo home action");
  for (const label of labels) await p.click(p.button(label, footer));
  assert.deepEqual(p.routes.slice(1), [
    { method: "navigateTo", url: "/pages/visitor/institution/index" },
    { method: "navigateTo", url: "/pages/visitor/day-flow/index" },
    { method: "navigateTo", url: "/pages/visitor/contact/index" },
  ]);
});

test("the school sign sits inside the welcome scene and taps only relaunch home", async () => {
  const p = mountHome("visitor/home");
  const scene = p.findClass("welcome-scene");
  assert(scene);
  assert.deepEqual(p.within(scene, "Image"), [p.findClass("day-welcome"), p.findClass("brand-logo")]);
  const logos = p.within(p.tree, "Image").filter(i => i.props.src === "brand-logo.png");
  const mark = [p.findClass("day-album-logo"), p.findClass("day-album-accent")];
  assert.deepEqual(p.within(p.findClass("day-album-mark"), "Image"), mark);
  assert.deepEqual(logos, [p.findClass("brand-logo"), ...mark]);
  assert.ok(p.findClass("day-album-header").props["aria-hidden"]);
  assert.ok(p.findClass("day-album-footer").props["aria-hidden"]);
  for (const layer of mark) await p.click(layer);
  assert.deepEqual(p.routes, []);
  await p.click(p.findClass("brand-logo"));
  assert.deepEqual(p.routes, [{ method: "reLaunch", url: "/pages/visitor/home/index" }]);
});

test("专业陪护保留校区和三个时段，作息页不再加载视频", async () => {
  const home = mountHome("visitor/home", "", { homeCampus: "虚构东校区" });
  await home.click(home.button("专业陪护"));
  assert.equal(decodeURIComponent(home.routes[0].url), "/pages/visitor/day-flow/index?campus=虚构东校区");
  const page = mountHome("visitor/day-flow");
  const video = () => page.within(page.tree, "Video")[0];
  assert.equal(video(), undefined);
  const journal = () => page.text(page.findClass("day-journal"));
  assert.match(journal(), /16:44–16:50餐前准备/);
  for (const [name, photo, times] of [
    ["午间托管", "noon", ["10:30","11:10–11:30","11:50–12:00","12:00–12:20","12:20–12:25","12:25–13:30","13:30–13:45"]],
    ["高年级晚托", "sunset", ["16:30–17:30","17:45–17:55","17:55–18:15","18:15–20:00"]],
    ["低年级晚托", "supper", ["16:30","16:44–16:50","16:50–17:15","17:15–19:30","19:30 后"]],
  ]) {
    await page.click(page.nodes(page.tree).find(n => n.props.onClick && page.text(n) === name));
    page.renderAgain();
    const image = page.findClass("day-photo");
    assert.equal(image.props.src, "/assets/school-day/" + photo + ".jpg");
    const file = readFileSync(new URL("../src" + image.props.src, import.meta.url));
    assert.equal(file.subarray(0, 3).toString("hex"), "ffd8ff");
    assert.equal(file.subarray(-2).toString("hex"), "ffd9");
    assert.equal(page.findClass("day-tape"), undefined);
    image.props.onLoad();
    page.renderAgain();
    assert.ok(page.findClass("day-tape"));
    assert.deepEqual(page.within(page.tree,"Text").filter(n => n.props.className === "day-time").map(page.text), times);
    assert.equal(journal().includes("19:10 后不定期开设"), photo !== "noon");
    if (photo === "noon") assert.match(journal(), /听写.*基础巩固.*数学练习/);
  }
  assert.equal(page.button("观看动画"), undefined);
  assert.equal(video(), undefined);
  assert.match(journal(), /19:30 后家长接学/);
  page.findClass("day-photo").props.onError();
  page.renderAgain();
  assert.equal(page.findClass("day-tape"), undefined);
  assert.match(journal(), /同芯小伙伴一起用餐/);
  assert.match(journal(), /16:50–17:15晚餐/);
});

test("首页相框随照片等比适配，默认三组照片轮播，四个主题各循环十张，重复点击从头看", async () => {
  const home = mountHome("visitor/home");
  const album = () => home.findClass("day-album");
  const items = () => home.within(album(), "SwiperItem");
  const steps = () => home.within(home.findClass("day-steps"), "Button");
  const frame = home.findClass("day-album-frame");
  const screen = home.findClass("day-screen");
  assert.ok(home.within(home.findClass("day-album-footer"),"Image").includes(frame));
  assert.equal(home.findClass("day-album-shade"),undefined);
  assert.ok(screen && home.within(screen,"Image").includes(frame));
  assert.equal(home.findClass("day-album-logo").props.src, "brand-logo.png");
  assert.match(home.text(screen), /让我们的孩子.*HAPPY GO ON.*享受好的环境优质的教育/);
  assert.doesNotMatch(home.text(screen), /同芯聚爱|伴你同行/);
  assert.equal(home.within(home.findClass("day-screen"),"Button").length,0);
  assert.equal(home.within(home.tree, "Video").length, 0);
  assert.equal(home.button("查看作息与动画"), undefined);
  assert.equal(frame.props.src, "/assets/school-day/album-frame.jpg");
  assert.equal(readFileSync(new URL("../src" + frame.props.src, import.meta.url)).subarray(0,3).toString("hex"), "ffd8ff");
  assert.deepEqual(steps().map(home.text), ["放学接送","课堂辅导","营养用餐","护送上学"]);
  assert.ok(steps().every(b => !b.props.ariaSelected));
  function checkLoop(groups) {
    assert.equal(items().length, groups.length * 10);
    assert.ok(album().props.circular && album().props.autoplay);
    assert.ok(album().props.interval >= 3000);
    assert.equal(album().props.current, 0);
    const seen = new Set();
    for (let i = 0; i <= groups.length * 10; i++) {
      const pos = i % (groups.length * 10);
      album().props.onChange({detail:{current:pos}});
      home.renderAgain();
      assert.equal(album().props.current, pos);
      const pic = home.within(items()[pos], "Image")[0];
      assert.equal(pic.props.mode,"aspectFit");
      const sizes = { enrich:[912,456], fun:[1216,608], writing:[896,448], escort:[960,448], class:[960,424], meal:[1008,432] };
      const [width, height] = sizes[groups[pos % groups.length]];
      assert.equal(home.findClass("day-window").props.style.paddingBottom, height / width * 100 + "%");
      pic.props.onLoad({detail:{width,height}});
      home.renderAgain();
      assert.equal(home.within(items()[pos], "Image")[0].props.className, "day-album-photo is-loaded");
      assert.equal(pic.props.src, "https://media.example.test/assets/day-photos-v2/" +
        groups[pos % groups.length] + "-" + String(1 + Math.floor(pos / groups.length)).padStart(2,"0") + ".jpg");
      assert.ok(home.within(album(), "Image").length <= 3);
      seen.add(pic.props.src);
    }
    assert.equal(seen.size, groups.length * 10);
  }
  checkLoop(["enrich","fun","writing"]);
  for (const i of [0,1,2,3,0,0]) {
    const previous = album(), late = home.within(previous,"Image")[0];
    await home.click(steps()[i]);
    home.renderAgain();
    previous.props.onChange({detail:{current:5}});
    late.props.onError();
    home.renderAgain();
    assert.notEqual(album().key, previous.key);
    assert.equal(home.findClass("day-album-frame").props.src, frame.props.src);
    assert.ok(steps()[i].props.ariaSelected && steps()[i].props.className.includes("is-checked"));
    checkLoop([["escort","class","meal","escort"][i]]);
  }
  home.lifecycle.hide();
  home.renderAgain();
  assert.equal(album(), undefined);
  home.lifecycle.show();
  home.renderAgain();
  checkLoop(["enrich","fun","writing"]);
  assert.deepEqual(home.routes, []);
});

test("评价失败后重新进入首页，首次慢读取未结束时不再发第二次请求", async t => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let calls = 0, finish;
  const props = { runEffects: true, loadReviews: async () => {
    if (++calls === 1) throw Error("模拟断网");
    return new Promise(resolve => { finish = resolve; });
  } };
  const p = mountHome("visitor/home", "", props);
  await setImmediate();
  p.renderAgain();
  p.lifecycle.hide();
  p.renderAgain();
  p.lifecycle.show();
  p.renderAgain();
  t.mock.timers.tick(20000);
  assert.equal(calls, 2);
  finish({reviews:[{id:"r",alias:"模拟家长",body:"模拟评价",rating:5}]});
  await setImmediate();
  p.renderAgain();
  assert.match(p.text(p.tree),/模拟评价/);
  p.unmount();
});

test("相册收到原图加载回调后才标记成功，尺寸不符和旧主题回调都不会冒充当前照片", async () => {
  const p = mountHome("visitor/home");
  const first = () => p.findClass("day-album-photo");
  const original = first();
  const valid = {detail:{width:912,height:456}};
  assert.equal(p.findClass("is-loaded"),undefined);
  original.props.onLoad(valid);
  p.renderAgain();
  assert.equal(first().props.className,"day-album-photo is-loaded");
  await p.click(p.button("营养用餐"));
  p.renderAgain();
  original.props.onLoad(valid);
  p.renderAgain();
  assert.equal(first().props.className,"day-album-photo");
  first().props.onLoad({detail:{width:1,height:1}});
  p.renderAgain();
  assert.match(first().props.src,/meal-02.jpg$/);
  assert.equal(first().props.className,"day-album-photo");
  first().props.onLoad({detail:{width:800,height:450}});
  p.renderAgain();
  assert.match(first().props.src,/meal-03.jpg$/);
  first().props.onLoad({detail:{width:1008,height:432}});
  p.renderAgain();
  assert.equal(first().props.className,"day-album-photo is-loaded");
});

test("首页读取失败后按项自动重试，慢请求不重叠，成功、隐藏和卸载后停止", async t => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const calls = [0,0,0];
  let finishGallery;
  const props = {
    runEffects: true, galleryError: "照片失败", activityError: "活动失败",
    reloadGallery: () => { calls[0]++; return new Promise(resolve => { finishGallery = resolve; }); },
    reloadActivity: async () => { calls[1]++; props.activityError = ""; },
    loadReviews: async () => { if (++calls[2] === 1) throw Error("模拟断网"); return {reviews:[]}; },
  };
  const p = mountHome("visitor/home","",props);
  async function tick(ms) { t.mock.timers.tick(ms); await setImmediate(); p.renderAgain(); }
  await tick(0);
  for (const name of ["重新读取照片","重新读取活动","重新读取评价"]) assert.equal(p.button(name),undefined);
  await tick(9999);
  assert.deepEqual(calls,[0,0,1]);
  await tick(1);
  assert.deepEqual(calls,[1,1,2]);
  await tick(10000);
  assert.deepEqual(calls,[1,1,2]);
  finishGallery();
  await tick(0);
  await tick(10000);
  assert.deepEqual(calls,[2,1,2]);
  props.galleryError = "";
  finishGallery();
  await tick(0);
  await tick(10000);
  assert.deepEqual(calls,[2,1,2]);
  p.findClass("mini-campus-slide").props.onError();
  p.renderAgain();
  const count = () => p.within(p.findClass("mini-campus-swiper"), "Image").length;
  assert.equal(count(),1);
  await tick(10000);
  assert.equal(count(),2);
  props.activityError = "模拟断网";
  p.renderAgain();
  p.lifecycle.hide();
  p.renderAgain();
  await tick(20000);
  assert.deepEqual(calls,[2,1,2]);
  p.lifecycle.show();
  p.renderAgain();
  p.unmount();
  await tick(20000);
  assert.deepEqual(calls,[2,1,3]);
});

test("个别照片失败十秒后重新加入原位置，当前照片不变，旧回调不再生效", async t => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const p = mountHome("visitor/home","",{runEffects:true,loadReviews:async()=>({reviews:[]})});
  const album = () => p.findClass("day-album");
  const items = () => p.within(album(), "SwiperItem");
  const at = i => p.within(items()[i], "Image")[0];
  await p.click(p.button("营养用餐"));
  p.renderAgain();
  album().props.onChange({detail:{ current: 3 }});
  p.renderAgain();
  const failed = at(2), current = at(3).props.src;
  failed.props.onError();
  p.renderAgain();
  t.mock.timers.tick(9999);
  p.renderAgain();
  assert.equal(items().length,9);
  assert.equal(at(album().props.current).props.src,current);
  t.mock.timers.tick(1);
  await setImmediate();
  p.renderAgain();
  assert.equal(items().length,10);
  assert.equal(at(album().props.current).props.src,current);
  assert.equal(at(2).props.src,failed.props.src);
  failed.props.onError();
  p.renderAgain();
  assert.equal(items().length,10);
  const key=album().key;
  t.mock.timers.tick(15000);
  p.renderAgain();
  assert.equal(album().key,key);
  p.unmount();
});

test("单张失败不留空白，整组失败自动恢复原主题，切换主题后忽略原组回调", async t => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const p = mountHome("visitor/home","",{runEffects:true,loadReviews:async()=>({reviews:[]})});
  const album = () => p.findClass("day-album");
  const images = () => p.within(album(), "Image");
  await p.click(p.button("课堂辅导"));
  p.renderAgain();
  const original = images()[0];
  for (let remaining = 9; remaining >= 0; remaining--) {
    images()[0].props.onError();
    p.renderAgain();
    assert.equal(p.within(album(), "SwiperItem").length, remaining);
    if (remaining) {
      assert.notEqual(images()[0].props.src, original.props.src);
      assert.equal(album().props.autoplay,remaining > 1);
    }
  }
  assert.equal(album(), undefined);
  assert.equal(p.button("重新加载照片"),undefined);
  t.mock.timers.tick(9999);
  p.renderAgain();
  assert.equal(album(),undefined);
  t.mock.timers.tick(1);
  await setImmediate();
  p.renderAgain();
  original.props.onError();
  p.renderAgain();
  assert.equal(images()[0].props.src, original.props.src);
  assert.equal(p.within(album(), "SwiperItem").length, 10);
  assert.equal(p.within(p.findClass("mini-campus-swiper"),"Image").length, 2);
});

test("末张显示时前图加载失败保持末张，末张失败回到首张，旧回调不能改动位置", async () => {
  const p = mountHome("visitor/home");
  await p.click(p.button("营养用餐"));
  p.renderAgain();
  const album = () => p.findClass("day-album");
  const images = () => p.within(album(), "Image");
  const stale = album();
  stale.props.onChange({ detail: { current: 9 } });
  p.renderAgain();
  const [first, before, last] = images();
  assert.match(before.props.src, /meal-09\.jpg$/);
  assert.match(last.props.src, /meal-10\.jpg$/);
  before.props.onError();
  stale.props.onChange({ detail: { current: 3 } });
  p.renderAgain();
  assert.equal(album().props.current, 8);
  assert.equal(images().at(-1).props.src, last.props.src);
  last.props.onError();
  p.renderAgain();
  assert.equal(album().props.current, 0);
  assert.equal(images()[0].props.src, first.props.src);
});

test("活动详情对混合媒体只显示照片，视频独有的活动仍保留正文", () => {
  const movie = { id:"legacy-film", mime:"video/mp4", alt:"模拟短片" };
  const picture = { id:"class-art", mime:"image/jpeg", alt:"模拟活动配图" };
  for (const images of [[movie], [movie, picture]]) {
    const page = mountHome("visitor/activity-detail", "", {
      query: { id:"fixture" }, activities: [{id:"fixture", title:"绘画课", body:"模拟活动正文", images}],
    });
    assert.equal(page.within(page.tree, "Video").length, 0);
    assert.match(page.text(page.tree), /绘画课.*模拟活动正文/);
    assert.deepEqual(page.within(page.tree, "Image").map(i => i.props.src),
      images.length === 1 ? [] : ["/public/content/media/class-art"]);
  }
});

test("旧服务链接仍定位到原内容，保留点心食谱和返回", async () => {
  for (const [key, title] of [["school","放学接送"],["food","课后点心"],["book","学习陪伴"],["sun","安心离园"]]) {
    const page = mountHome("visitor/day-flow", "", { query: { step: key }, stack: [{ route: "pages/visitor/home/index" }, {}] });
    assert.equal(page.text(page.findClass("flow-step-title")), title);
    assert.ok(page.text(page.findClass("flow-step-description")));
    assert.equal(!!page.button("查看食谱"), key === "food");
    await page.click(page.button("返回首页"));
    assert.deepEqual(page.routes, [{ method: "navigateBack" }]);
  }
});

test("首页不再展示校区选择和预约按钮，保留校区介绍和联系入口", async () => {
  const home = mountHome("visitor/home");
  assert.equal(home.within(home.tree, "Picker").length, 0);
  assert.equal(home.button("预约咨询"), undefined);
  assert.doesNotMatch(home.text(home.tree), /选校区|选意向校区/);
  assert.ok(home.text(home.tree).indexOf("同芯学园动态") < home.text(home.tree).indexOf("同芯校区介绍"));
  await home.click(home.button("联系我们"));
  assert.equal(home.routes[0].url, "/pages/visitor/contact/index");
});

test("活动延迟 8 秒仍可切换相册并进入专业陪护，失效校区不透传", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const props = { waiting:true };
  const home = mountHome("visitor/home", "", props);
  globalThis.setTimeout(() => { props.waiting = false; home.renderAgain(); }, 8000);
  t.mock.timers.tick(7999);
  assert.match(home.text(home.tree), /正在读取最新活动/);
  await home.click(home.button("营养用餐"));
  home.renderAgain();
  assert.match(home.within(home.findClass("day-album"), "Image")[0].props.src, /meal-01\.jpg$/);
  assert.equal(home.routes.length, 0);
  t.mock.timers.tick(1);
  assert.doesNotMatch(home.text(home.tree), /正在读取最新活动/);
  await home.click(home.button("专业陪护"));
  assert.equal(home.routes[0].url, "/pages/visitor/day-flow/index");
  for (const campus of [encodeURIComponent("虚构东校区"), "已撤下校区", "%ZZ"]) {
    const page = mountHome("visitor/day-flow", "", { query: { campus } });
    await page.click(page.button("预约咨询"));
    assert.equal(decodeURIComponent(page.routes[0].url), "/pages/visitor/contact/index" + (campus.startsWith("%E") ? "?campus=虚构东校区" : ""));
  }
});

test("实景照片按任意顺序到达，先显示已加载的一张，两张就绪后才能轮播", () => {
  for (const first of [0, 1]) {
    const scene = mountHome("campus-scenes");
    const images = () => scene.within(scene.tree, "Image");
    const carousel = () => scene.findClass("mini-campus-window").props;
    const load = i => {
      images()[i].props.onLoad({ detail: { width: 1920, height: 1080 } });
      scene.renderAgain();
    };
    assert.equal(carousel().autoplay, false);
    load(first);
    assert.equal(carousel().current, first);
    assert.equal(scene.findClass("is-current"), images()[first]);
    assert.equal(scene.findClass("is-loaded"), images()[first]);
    assert.equal(carousel().autoplay, false);
    assert.equal(carousel().indicatorDots, false);
    load(1 - first);
    assert.ok(carousel().autoplay && carousel().circular && carousel().indicatorDots);
  }
});

test("学园实景只用一个窗口，隐藏暂停，单张失败时回到可用照片", () => {
  const home = mountHome("visitor/home");
  assert.equal(home.within(home.tree, "CampusScenes").length, 1);
  const scene = mountHome("campus-scenes");
  const images = () => scene.within(scene.tree, "Image");
  const carousel = () => scene.findClass("mini-campus-window").props;
  assert.equal(scene.within(scene.tree, "Swiper").length, 1);
  assert.deepEqual(images().map(img => img.props.src), ["hall", "reception"].map(name =>
    "https://media.example.test/assets/tongxin/campus-" + name + ".jpg?v=37c"));
  assert.ok(images().every(img => img.props.mode === "aspectFit" && img.props.ariaLabel));
  for (const image of images()) image.props.onLoad({ detail: { width: 1920, height: 1080 } });
  scene.renderAgain();
  assert.ok(carousel().circular && carousel().autoplay && carousel().indicatorDots);
  carousel().onChange({ detail: { current: 1 } });
  scene.renderAgain();
  assert.equal(scene.findClass("is-current"), images()[1]);
  assert.equal(scene.findClass("is-loaded"), images()[0]);
  scene.lifecycle.hide();
  scene.renderAgain();
  assert.equal(carousel().autoplay, false);
  scene.lifecycle.show();
  scene.renderAgain();
  assert.equal(carousel().autoplay, true);
  images()[1].props.onError();
  scene.renderAgain();
  assert.equal(images().length, 1);
  assert.equal(scene.findClass("is-current"), images()[0]);
  assert.equal(carousel().autoplay, false);
  assert.equal(carousel().circular, false);
  assert.equal(carousel().indicatorDots, false);
  images()[0].props.onLoad({ detail: { width: 0, height: 0 } });
  scene.renderAgain();
  assert.equal(scene.tree, null);
});

test("图片加载失败时只保留可展示的图片，咨询入口和登录照常可用", async () => {
  const page = mountHome("visitor/home");
  page.findClass("mini-campus-slide").props.onError();
  page.renderAgain();
  assert.equal(page.text(page.findClass("mini-activity-caption")), "合成照片二");
  page.findClass("mini-campus-slide").props.onError();
  page.findClass("mini-campus-introduction-photo").props.onError();
  page.renderAgain();
  assert.equal(page.findClass("mini-campus-swiper"), undefined);
  assert.equal(page.findClass("mini-campus-introduction-photo"), undefined);
  assert.match(page.text(page.tree), /虚构校区简介/);
  await page.click(page.button("联系我们"));
  await page.click(page.button("登录"));
  assert.deepEqual(page.routes.map(r => r.url), ["/pages/visitor/contact/index", "/pages/auth/login/index"]);
});

test("original school tries the configured logo, then the bundled logo once before collapsing", () => {
  const logo = "https://static.example.org/assets/organization-logo/mock/mark.png";
  const page = mountHome("visitor/home", "", { organization: { name: "模拟学园", brand: { logo } } });
  assert.equal(page.findClass("brand-logo").props.src, logo);
  page.findClass("brand-logo").props.onError();
  page.renderAgain();
  assert.equal(page.findClass("brand-logo").props.src, "brand-logo.png");
  assert.equal(page.findClass("brand-logo").props.ariaLabel, "模拟学园首页");
  page.findClass("brand-logo").props.onError();
  page.renderAgain();
  assert.equal(page.findClass("brand"), undefined);
  assert(page.findClass("day-motto"));
});

test("missing home brand does not reserve an empty row above the title", () => {
  const p = mountHome("visitor/home");
  p.findClass("brand-logo").props.onError();
  p.renderAgain();
  assert.equal(p.findClass("brand"), undefined);
  assert(p.findClass("day-motto"));
});

test("A lettering falls back to both lines of readable copy if its local image fails", () => {
  const p = mountHome("visitor/home");
  p.findClass("day-motto").props.onError();
  p.renderAgain();
  assert.equal(p.findClass("day-motto"), undefined);
  assert.equal(p.text(p.findClass("day-heading")).trim(), "做有温度的教育 温暖孩子成长路");
  assert.equal(p.findClass("day-welcome").props.src, "tongxin-welcome.png");
});

test("campus introduction failures show a status without a manual retry action", () => {
  const p = mountHome("visitor/home", "校区介绍暂时无法读取，正在自动重试。");
  assert.match(p.text(p.tree), /正在自动重试/);
  assert.equal(p.button("重新读取校区介绍"), undefined);
});

test("访客首页只展示管理员已发布的上传图片，未配置、旧预置图、撤下或读取失败时均不补图", () => {
  const props = { gallery: {
    configured: true, version: 1, status: "PUBLISHED", photos: [
      { source: "preset", id: "reading-trip", alt: "模拟已发布素材" },
      { source: "media", id: "00000000-0000-4000-8000-000000000034", alt: "模拟已上传素材" },
    ],
  } };
  const page = mountHome("visitor/home", "", props);
  const slides = () => page.within(page.findClass("mini-campus-swiper"), "Image").map(item => item.props.src);
  assert.deepEqual(slides(), [
    "/public/content/media/00000000-0000-4000-8000-000000000034",
  ]);
  assert.doesNotMatch(page.text(page.tree), /模拟已发布素材/);
  for (const state of [
    {configured:true, version:1, status:"PUBLISHED", photos:[{source:"preset", id:"reading-trip", alt:"模拟旧预置图"}]},
    {configured:true, version:2, status:"UNPUBLISHED", photos:[]},
    {configured:false, version:0, status:null, photos:[]},
    null,
  ]) {
    props.gallery = state;
    page.renderAgain();
    assert.deepEqual(slides(), []);
    assert.equal(page.findClass("mini-campus-swiper"), undefined);
    assert.doesNotMatch(page.text(page.tree), /模拟旧预置图|模拟已发布素材|模拟已上传素材/);
  }
});

test("visitor home photos rotate and stay swipeable without visible navigation controls", async () => {
  const p = mountHome("visitor/home");
  const swiper = p.findClass("mini-campus-swiper");
  assert.equal(p.findClass("day-album").props.current, 0);
  assert.equal(swiper.props.autoplay, true);
  assert.notEqual(swiper.props.indicatorDots, true);
  assert.equal(p.findClass("mini-gallery-controls"), undefined);
  assert.equal(p.button("暂停轮播"), undefined);
  assert.equal(p.button("继续轮播"), undefined);
  assert.equal(p.findClass("mini-play-toggle"), undefined);
  swiper.props.onChange({ detail: { current: 1, source: "touch" } });
  p.renderAgain();
  assert.equal(p.findClass("mini-campus-swiper").props.current, 1);
  assert.equal(p.findClass("day-album").props.current, 0);
  assert.equal(p.text(p.findClass("mini-activity-caption")), "合成照片二");
  assert.equal(p.findClass("mini-campus-swiper").props.autoplay, true);
  p.lifecycle.hide();
  p.renderAgain();
  assert.equal(p.findClass("mini-campus-swiper").props.autoplay, false);
  p.lifecycle.show();
  p.renderAgain();
  assert.equal(p.findClass("mini-campus-swiper").props.autoplay, true);
  assert.equal(p.within(swiper, "Image").length, 2);
  await p.click(p.within(p.findClass("mini-campus-swiper"), "SwiperItem")[0]);
  assert.deepEqual(p.routes, [{ method: "navigateTo", url: "/pages/visitor/activities/index" }]);
});

test("login-page workbench entry shares the full-width logout button dimensions", () => {
  const css = readFileSync(new URL("../src/pages/auth/login/index.css", import.meta.url), "utf8");
  for (const property of [/\bheight:\s*88rpx/u, /\bwidth:\s*100%/u]) {
    assert(css.split("}").some(rule => {
      const [selectors, declarations] = rule.split("{");
      return selectors.includes(".auth-submit") && selectors.includes(".auth-role-button") && property.test(declarations ?? "");
    }), "Workbench and logout must use the same " + property.source);
  }
});

test("login return stays with its logo and preserves reLaunch without signing out", async () => {
  const p = mountHome("auth/login"), header = p.findClass("auth-brand");
  assert.equal(p.within(header, "Image")[0]?.props.src, "brand-logo.png");
  const home = p.button("返回首页", header);
  assert(home);
  assert.equal(p.within(p.tree, "Button").filter(b => p.text(b) === "返回首页").length, 1);
  await p.click(home);
  assert.deepEqual(p.routes, [{ method: "reLaunch", url: "/pages/visitor/home/index" }]);
  assert.deepEqual(p.sessionCalls, []);
});

test("a page without a logo starts with its home action and preserves redirectTo", async () => {
  const p = mountHome("visitor/day-flow"), header = p.findClass("mini-home-header");
  assert(header);
  assert.equal(p.tree.props.children[0], header);
  assert.deepEqual(p.within(header, "Button").map(p.text), ["返回首页"]);
  await p.click(p.button("返回首页", header));
  assert.deepEqual(p.routes, [{ method: "redirectTo", url: "/pages/visitor/home/index" }]);
  assert.deepEqual(p.sessionCalls, []);
});

test("首页不展示旧选项，且不会把已撤下的校区带入联系页", async () => {
  const home = mountHome("visitor/home", "", { homeCampus: "虚构东校区" });
  assert.doesNotMatch(home.text(home.tree), /模拟校区服务与费用/);
  await home.click(home.button("联系我们"));
  assert.equal(decodeURIComponent(home.routes[0].url), "/pages/visitor/contact/index?campus=虚构东校区");
  const stale = mountHome("visitor/home", "", { homeCampus: "已撤下校区" });
  assert.doesNotMatch(stale.text(stale.tree), /已撤下校区|模拟校区服务与费用/);
  await stale.click(stale.button("联系我们"));
  assert.equal(stale.routes[0].url, "/pages/visitor/contact/index");
});

test("家长首页读取待确认数时登录失效，清空账号数据并仅返回一次登录页", async () => {
  const session={snapshot:{status:"READY",roles:["PARENT"]},brand:{name:"模拟机构"},
    restore:async()=>session.snapshot,getAuthenticated:async()=>[]};
  const page=mountHome("parent/home","",{session,loadNotices:async()=>{
    session.snapshot={status:"SIGNED_OUT",roles:[]};
    throw Object.assign(Error("mock"),{statusCode:401});
  }});
  page.lifecycle.show();
  await setImmediate();
  page.renderAgain();
  assert.deepEqual(page.routes,[{method:"redirectTo",url:"/pages/auth/login/index"}]);
  assert.doesNotMatch(page.text(page.tree),/待确认|孩子资料|常用入口/u);
});

test("Transferred staff never see a denied daily draft, even when returning during a write", async () => {
  const ref = { id: "3b55a14f-6a85-46fb-859a-2679eb5d0bc4", date: "2026-12-13", version: 1 };
  const values = { arrival: "ARRIVED_AS_PLANNED", homework: "COMPLETED", activity: "PARTICIPATED",
    classroom: "ROUTINE", followUp: "NONE", reportNote: "模拟原班草稿" };
  const record = { ...ref, status: "DRAFT", values, actions: ["edit", "submit"], learningSummary: null,
    sourceCounts: { TASK: 0, ATTENDANCE: 0, CARE_RECORD: 0, PICKUP: 0, PICKUP_EXCEPTION: 0 } };
  for (const edit of [true, false]) {
    let calls = 0, transferred = false, rejectWrite;
    const snapshot = { status: "READY", roles: ["STAFF"] };
    const pending = () => new Promise((_resolve, reject) => { rejectWrite = reject; });
    const session = { snapshot, restore: async () => snapshot, patchAuthenticated: pending, postAuthenticated: pending,
      getAuthenticated: async () => {
        calls++;
        return { records: edit && !transferred ? [record] : [], canCreate: true,
          ...(transferred ? { unavailable: [ref] } : {}) };
      } };
    const page = mountHome("staff/daily-report", "", { session, runEffects: true });
    const paint = async () => { await setImmediate(); page.renderAgain(); };
    await paint();
    if (edit) {
      assert.ok(page.button("修改内容"), page.text(page.tree) + " " + calls);
      await page.click(page.button("修改内容"));
    } else {
      page.findClass("mini-report-note").props.onInput({ detail: { value: values.reportNote } });
    }
    await paint();
    assert.equal(page.findClass("mini-report-note").props.value, values.reportNote);
    await page.click(page.button(edit ? "保存修改" : "保存草稿"));
    assert.equal(typeof rejectWrite, "function");
    transferred = true;
    if (!edit) { page.lifecycle.hide?.(); page.lifecycle.show(); }
    rejectWrite({ statusCode: edit ? 404 : 503 });
    await paint();
    assert.equal(calls, 2);
    assert.equal(page.findClass("mini-report-note"), undefined);
    assert.ok(!page.text(page.tree).includes(values.reportNote));
    const action = page.within(page.tree, "DiscardDraftButton")[0];
    assert.equal(action.props.unavailableDate, ref.date);
    transferred = false;
    session.getAuthenticated = async () => ({ records: [], canCreate: true });
    action.props.onDiscarded();
    await paint();
    assert.equal(page.findClass("mini-report-note").props.value, "");
    page.unmount();
  }
});
