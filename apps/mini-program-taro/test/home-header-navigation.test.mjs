import * as staffMenu from "../src/components/staff-menu.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import vm from "node:vm";

const require = createRequire(new URL("../package.json", import.meta.url));
const ts = require("typescript");

function mountHome(route) {
  const routes = [], sessionCalls = [];
  const taro = Object.fromEntries(["navigateTo", "redirectTo", "reLaunch"].map(method => [
    method, ({ url }) => { routes.push({ method, url }); return Promise.resolve(); },
  ]));
  const hooks = {
    useState: initial => [typeof initial === "function" ? initial() : initial, () => {}],
    useRef: initial => ({ current: initial }),
    useEffect: () => {},
  };
  const jsx = (type, props) => ({ type, props });
  const unused = () => { throw Error("Navigation rendering must not run a business request"); };
  const module = { exports: {} };
  const source = readFileSync(new URL(`../src/pages/${route}/index.tsx`, import.meta.url), "utf8");
  const compiled = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
    target: ts.ScriptTarget.ES2022, esModuleInterop: true,
  } }).outputText;
  vm.runInNewContext(compiled, {
    module, exports: module.exports,
    require(name) {
      if (name === "react") return hooks;
      if (name === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: "Fragment" };
      if (name === "@tarojs/components") return Object.fromEntries(
        ["Button", "Form", "Image", "Input", "Picker", "Switch", "Text", "View", "Swiper", "SwiperItem"].map(type => [type, type]),
      );
      if (name === "@tarojs/taro") return { __esModule: true, default: taro,
        useDidShow: () => {}, useDidHide: () => {}, useUnload: () => {} };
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
        usePublicCampusIntroductions: () => ({ introductions: [{ id: "synthetic-east", name: "虚构东校区", description: "虚构校区简介。", hasPhoto: true }], error: "", reload: unused }),
        usePublicCampusActivities: () => ({ activities: [], error: "", loading: false, reload: unused }),
        usePublicCampusGallery: () => ({ gallery: { configured: true, photos: [{ source: "preset", id: "photo-one", alt: "合成照片一" }, { source: "preset", id: "photo-two", alt: "合成照片二" }] }, error: "", loading: false, reload: unused }),
      };
      if (name.endsWith("campus-content-client")) return { publicCampusContentUrl: path => "/public/content/" + path };
      if (name.endsWith("campus-dynamics")) return { DEFAULT_CAMPUS_PHOTOS: [] };
      if (name.endsWith("institution-profile")) return { INSTITUTION_INTRODUCTION: "模拟机构介绍" };
      if (name.endsWith("community/client")) return { loadPublicCommunity: unused };
      if (name.endsWith(".css")) return {};
      if (/\.(?:png|jpg)$/u.test(name)) return { __esModule: true, default: name.split("/").at(-1) };
      throw Error("Unexpected page dependency: " + name);
    },
  }, { filename: route + ".js" });
  const tree = module.exports.default();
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
  return { tree, routes, sessionCalls, nodes, text, within, findClass, button, click };
}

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

test("visitor login stays beside the logo and three full-width actions follow the content", async () => {
  const p = mountHome("visitor/home"), header = p.findClass("brand");
  assert.equal(p.within(header, "Image")[0]?.props.src, "brand-logo.png");
  const login = p.button("登录", header);
  assert(login, "Login must be inside the logo header");
  assert.equal(p.button("学园介绍"), undefined);
  const footer = p.findClass("mini-home-footer");
  assert(footer);
  assert.equal(p.tree.props.children[2], footer, "Public actions must be directly below the illustration");
  assert.equal(p.button("预约咨询", footer), undefined);
  const labels = ["了解同芯学园", "服务理念", "联系我们"];
  assert.equal(p.text(p.findClass("day-heading")).trim(), "做有温度的教育 温暖孩子成长路");
  assert.equal(p.within(p.findClass("mini-home-hero"), "Image")[0].props.src, "tongxin-welcome.png");
  assert.match(p.text(footer), /放学接送课后点心学习陪伴安心离园/);
  assert.deepEqual(p.within(footer, "Button").map(p.text), labels);
  for (const label of labels) {
    assert.equal(p.within(p.tree, "Button").filter(b => p.text(b) === label).length, 1);
  }
  assert.equal(p.within(header, "Button").length, 1, "The login remains the only top button");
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

test("visitor home photos rotate and stay swipeable without visible navigation controls", async () => {
  const p = mountHome("visitor/home");
  const swiper = p.within(p.tree, "Swiper")[0];
  assert.equal(swiper.props.autoplay, true);
  assert.notEqual(swiper.props.indicatorDots, true);
  assert.equal(p.findClass("mini-gallery-controls"), undefined);
  assert(p.button("暂停轮播"));
  assert.equal(p.within(swiper, "Image").length, 2);
  await p.click(p.within(swiper, "SwiperItem")[0]);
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
