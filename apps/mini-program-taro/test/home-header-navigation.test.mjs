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
  taro.getCurrentInstance = () => ({ router: { params: props.query ?? {} } });
  taro.getCurrentPages = () => props.stack ?? [];
  taro.navigateBack = () => { routes.push({ method: "navigateBack" }); };
  const playerCalls = [];
  taro.createVideoContext = id => ({ seek: t => playerCalls.push([id,"seek",t]), play: () => playerCalls.push([id,"play"]) });
  const states = new Map();
  let cursor = 0;
  const hooks = {
    useState(initial) {
      const index = cursor++;
      if (!states.has(index)) states.set(index, typeof initial === "function" ? initial() : initial);
      return [states.get(index), value => states.set(index, typeof value === "function" ? value(states.get(index)) : value)];
    },
    useRef: initial => ({ current: initial }),
    useEffect: () => {},
  };
  const jsx = (type, props, key) => ({ type, props, key });
  const unused = () => { throw Error("Navigation rendering must not run a business request"); };
  const module = { exports: {} };
  const source = readFileSync(new URL(`../src/pages/${route}/index.tsx`, import.meta.url), "utf8");
  const compiled = ts.transpileModule(props.control ? source + "\nexport {LearningControls};" : source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
    target: ts.ScriptTarget.ES2022, esModuleInterop: true,
  } }).outputText;
  vm.runInNewContext(compiled, {
    module, exports: module.exports, __TARO_PUBLIC_ASSET_ORIGIN__: "https://media.example.test/",
    require(name) {
      if (name.endsWith("brand-assets/school-day")) return require("../../packages/brand-assets/school-day.ts");
      if (name === "react") return hooks;
      if (name === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: "Fragment" };
      if (name === "@tarojs/components") return Object.fromEntries(
        ["Button", "Form", "Image", "Input", "Picker", "Switch", "Text", "View", "Swiper", "SwiperItem", "Video"].map(type => [type, type]),
      );
      if (name === "@tarojs/taro") return { __esModule: true, default: taro,
        useDidShow: fn => { lifecycle.show = fn; }, useDidHide: fn => { lifecycle.hide = fn; }, useUnload: () => {} };
      if (name.endsWith("public-boundary")) return { withPublicOrganization: Page => Page };
      if (name.endsWith("runtime-session")) { const brand={name:"同芯学园",logo:"brand-logo.png"}; const fixture={ brand, publicHome:"/pages/visitor/home/index",
        snapshot: { status: "SIGNED_OUT", displayName: "", roles: [], message: "" }, logout: async () => { sessionCalls.push("logout"); },
        organizations: { state: { selected: { id: "mock" } } },
        login: async (...args) => {
          sessionCalls.push(args);
          return { status: "READY", roles: ["PARENT"] };
        },
      }; return { rememberedInviteUsername: () => "old-account", saveRememberedInviteUsername: () => {},
        publicEntry: { state: {} }, inviteSession: fixture, useOrganizationPageSession: () => fixture, currentBrand: () => brand, loginPublicHome:()=>"/pages/visitor/home/index" }; }
      if (name.endsWith("role-gate")) return { hasRoleAccess: unused };
      if (name.endsWith("website-role")) return { resolveWebsiteIdentity: unused };
      if (name.endsWith("directory/arrivals")) return { attendanceClock:()=>({day:"2026-12-13"}) };
      if (name.endsWith("contracts/src/attendance")) return {};
      if (name.endsWith("campus-directory")) return { directoryObject: unused };
      if (name.endsWith("teacher-attendance-calendar")) return { staffAttendanceSummary: unused };
      if (name.endsWith("attendance/staff-attendance")) return { readAttendance: unused };
      if (name.endsWith("components/staff-menu")) return staffMenu;
      if (name.endsWith("components/staff-progress")) return { loadStaffProgress: unused };
      if (name.endsWith("staff-binding-review")) return { loadStaffBindingQueue: unused, reviewStaffBinding: unused };
      if (name.endsWith("directory/people-search")) return { MiniPeopleSearch: "MiniPeopleSearch" };
      if (name.endsWith("directory/panel")) return { DirectoryPanel: "DirectoryPanel" };
      if (name.endsWith("components/family-today") || name.endsWith("notices/parent-notices") || name.endsWith("leave/leave-requests")) return {};
      if (name.endsWith("care-record/care-record")) return { loadParentCareRecords: unused };
      if (name.endsWith("parent-learning-summary")) return {
        selectParentLearningStudent: () => undefined,
        loadParentLearningSummary: unused, requestParentLearningContact: unused, saveParentLearningControls: unused,
      };
      if (name.endsWith("use-campus-activities")) return {
        usePublicCampusIntroductions: () => ({ campusNames: ["虚构东校区"], introductions: [{ id: "synthetic-east", name: "虚构东校区", description: "虚构校区简介。", hasPhoto: true }], error: introError }),
        usePublicCampusActivities: () => ({ activities: [], error: "", loading: !!props.waiting, reload: unused }),
        usePublicCampusGallery: () => ({ gallery: "gallery" in props ? props.gallery : {
          configured: true, status: "PUBLISHED", version: 2,
          photos: [{ source: "media", id: "00000000-0000-4000-8000-000000000031", alt: "合成照片一" }, { source: "media", id: "00000000-0000-4000-8000-000000000032", alt: "合成照片二" }],
        }, error: "", loading: false, reload: unused }),
      };
      if (name.endsWith("campus-content-client")) return { campusServiceText: campus => campus ? "模拟校区服务与费用" : "", publicCampusContentUrl: path => "/public/content/" + path };
      if (name.endsWith("institution-profile")) return { INSTITUTION_INTRODUCTION: "模拟机构介绍" };
      if (name.endsWith("community/client")) return { loadPublicCommunity: unused };
      if (name.endsWith(".css")) return {};
      if (/\.(?:png|jpg)$/u.test(name)) return { __esModule: true, default: name.split("/").at(-1) };
      throw Error("Unexpected page dependency: " + name);
    },
  }, { filename: route + ".js" });
  const component = props.control ? module.exports.LearningControls : module.exports.default;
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
  return { renderAgain, lifecycle, playerCalls, get tree() { return tree; }, routes, sessionCalls, nodes, text, within, findClass, button, click };
}

test("家长联系回执默认仅展示最近一次，北京时间跨日准确，仍有待联系时不开重复入口", async () => {
  const control = { studentLabel:"模拟学生", enabled:true, maxDurationMinutes:15, maxHintLevel:3,
    contactStatus:"NOT_REQUESTED", contactReceipts:[
      { requestedAt:"2026-12-13T15:00:00.000Z", resolvedAt:"2026-12-13T16:05:00.000Z" },
      { requestedAt:"2026-12-11T04:33:00.000Z", resolvedAt:"2026-12-11T08:00:00.000Z" },
    ] };
  const page = mountHome("parent/home","",{ control, disabled:false });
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

test("staff home moves the existing home action beside the logo and keeps account/logout together", async () => {
  const p = mountHome("staff/workbench"), header = p.findClass("staff-brand");
  assert.equal(p.within(header, "Image")[0]?.props.src, "brand-logo.png");
  const home = p.button("返回首页", header);
  assert(home, "Home must be inside the logo header");
  const utility = p.findClass("staff-utility-actions");
  const dock = p.findClass("mini-dock");
  assert.deepEqual(p.within(dock, "Button").map(p.text), ["工作台","全部","我的"]);
  assert.equal(p.button("我的", dock).props.ariaLabel, "我的账号");
  assert.deepEqual(p.within(utility, "Button").map(p.text), ["退出登录"]);
  await p.click(home);
  await p.click(p.button("我的", dock));
  await p.click(p.button("退出登录", utility));
  assert.deepEqual(p.routes, [
    { method: "redirectTo", url: "/pages/visitor/home/index" },
    { method: "navigateTo", url: "/pages/account/index" },
    { method: "redirectTo", url: "/pages/auth/login/index" },
  ]);
  assert.deepEqual(p.sessionCalls, ["logout"]);
});

test("parent home moves its safe visitor action beside the logo and preserves switch-account logout", async () => {
  const p = mountHome("parent/home"), header = p.findClass("parent-brand");
  assert.equal(p.within(header, "Image")[0]?.props.src, "brand-logo.png");
  const home = p.button("返回首页", header);
  assert(home, "The existing visitor-home action must be inside the logo header");
  const utility = p.findClass("parent-utility-actions");
  const dock = p.findClass("mini-dock");
  assert.deepEqual(p.within(dock, "Button").map(p.text), ["今天","月报","全部","我的"]);
  assert.equal(p.button("我的", dock).props.ariaLabel, "我的账号");
  assert.deepEqual(p.within(utility, "Button").map(p.text), ["切换账号"]);
  await p.click(home);
  await p.click(p.button("我的", dock));
  await p.click(p.button("切换账号", utility));
  assert.deepEqual(p.routes, [
    { method: "redirectTo", url: "/pages/visitor/home/index" },
    { method: "navigateTo", url: "/pages/account/index" },
    { method: "redirectTo", url: "/pages/auth/login/index" },
  ]);
  assert.deepEqual(p.sessionCalls, ["logout"]);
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
  assert.equal(p.within(p.tree, "Image").filter(i => i.props.src === "brand-logo.png").length, 1);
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

test("首页共用一个播放器，连续切换和重播不跳页，失败可重试，离开时卸载", async () => {
  const home = mountHome("visitor/home");
  const videos = () => home.within(home.tree, "Video");
  assert.equal(home.button("查看作息与动画"), undefined);
  const first = videos()[0];
  for (const key of ["enrich", "fun", "writing", "enrich"]) {
    const item = videos()[0];
    assert.equal(videos().length, 1);
    assert.equal(item.props.src, "https://media.example.test/assets/campus-" + key + ".mp4");
    assert.ok(item.props.autoplay && item.props.muted && item.props.controls);
    assert.equal(home.within(home.findClass("day-steps"), "Button").some(b => b.props.ariaSelected), false);
    item.props.onEnded();
    home.renderAgain();
  }
  for (let i = 0; i < 3; i++) {
    videos()[0].props.onError();
    home.renderAgain();
  }
  assert.equal(videos().length, 0);
  await home.click(home.button("重新播放"));
  home.renderAgain();
  assert.equal(videos()[0].props.src, first.props.src);
  const idle = videos()[0];
  const tabs = home.within(home.findClass("day-steps"), "Button");
  assert.deepEqual(tabs.map(home.text), ["放学接送", "课堂辅导", "营养用餐", "护送上学"]);
  let previous;
  for (const i of [0, 1, 2, 3, 0, 0]) {
    await home.click(home.button(home.text(tabs[i])));
    home.renderAgain();
    idle.props.onEnded();
    idle.props.onError();
    previous?.props.onError();
    home.renderAgain();
    assert.equal(videos().length, 1);
    const v = videos()[0];
    assert.ok(v.key != null && v.key !== previous?.key);
    assert.equal(v.props.src, "https://media.example.test/assets/campus-" + ["escort","class","meal","escort"][i] + ".mp4");
    assert.ok(v.props.autoplay && v.props.controls);
    assert.equal(v.props.objectFit, "cover");
    assert.ok(home.within(home.findClass("day-steps"), "Button")[i].props.className.includes("is-checked"));
    assert.equal(v.props.muted, false);
    v.props.onEnded();
    home.renderAgain();
    assert.equal(videos()[0].key, v.key);
    previous = v;
  }
  assert.deepEqual(home.playerCalls, [
    ["school-day-player","seek",0], ["school-day-player","play"],
    ["school-day-player","seek",0], ["school-day-player","play"],
  ]);
  previous.props.onError();
  home.renderAgain();
  assert.equal(videos().length, 0);
  await home.click(home.button("重新播放"));
  home.renderAgain();
  assert.equal(videos()[0].props.src, previous.props.src);
  home.lifecycle.hide();
  home.renderAgain();
  assert.equal(videos().length, 0);
  home.lifecycle.show();
  home.renderAgain();
  assert.equal(videos()[0].props.src, first.props.src);
  assert.deepEqual(home.routes, []);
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

test("活动延迟 8 秒仍可播放并进入专业陪护，失效校区不透传", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const props = { waiting:true };
  const home = mountHome("visitor/home", "", props);
  globalThis.setTimeout(() => { props.waiting = false; home.renderAgain(); }, 8000);
  t.mock.timers.tick(7999);
  assert.match(home.text(home.tree), /正在读取最新活动/);
  await home.click(home.button("营养用餐"));
  home.renderAgain();
  assert.ok(home.within(home.tree, "Video").length);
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
  const swiper = p.within(p.tree, "Swiper")[0];
  assert.equal(swiper.props.autoplay, true);
  assert.notEqual(swiper.props.indicatorDots, true);
  assert.equal(p.findClass("mini-gallery-controls"), undefined);
  assert.equal(p.button("暂停轮播"), undefined);
  assert.equal(p.button("继续轮播"), undefined);
  assert.equal(p.findClass("mini-play-toggle"), undefined);
  swiper.props.onChange({ detail: { current: 1, source: "touch" } });
  p.renderAgain();
  assert.equal(p.findClass("mini-campus-swiper").props.current, 1);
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
