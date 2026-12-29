import { URL } from "node:url";
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
const source = (p) => readFileSync(new URL("../src/" + p, import.meta.url), "utf8");
test("all public legacy routes are behind the same availability and original brand boundary", () => {
  const config = source("app.config.ts");
  for (const [, p] of config.matchAll(/"(pages\/visitor\/[^"]+)"/g))
    assert.match(source(p + ".tsx"), /withPublicOrganization/);
});
test("administrator workbench has a licensing entry; recovery, expiry, switching and share are reachable", () => {
  assert.match(source("community/panel.tsx"), /授权码管理/);
  assert.match(source("pages/organization/index.tsx"), /redeemOrganizationCode/);
  assert.match(source("pages/organization/index.tsx"), /licenseHistory/);
  assert.match(source("organization/public-boundary.tsx"), /useShareAppMessage/);
  assert.match(source("pages/organization/index.tsx"), /reLaunch/);
  assert.match(source("pages/organization/index.tsx"), /联系机构管理员/);
});

import { createRequire } from "node:module";
import vm from "node:vm";
import { setImmediate as tick } from "node:timers/promises";
import * as entryModule from "../src/organization/public-entry.ts";
import * as accessModule from "../src/organization/access.ts";
const scopedRequire = createRequire(new URL("../package.json", import.meta.url)),
  ts = scopedRequire("typescript");
const cardA = {
  id: "00000000-0000-4000-8000-000000000a01",
  name: "模拟原校",
  slug: "first-campus",
  publicRef: "original-public",
  role: "INSTITUTION_ADMIN",
};
const cardB = {
  id: "00000000-0000-4000-8000-000000000b01",
  name: "模拟新校",
  slug: "second-campus",
  publicRef: "second-public",
  role: "GUARDIAN",
};
function renderModule(file, dependencies, build, query = {}) {
  let cursor = 0,
    tree,
    widget;
  const slots = [],
    lifecycle = {},
    routes = [];
  const hooks = {
    useRef: (v) => {
      const i = cursor++;
      return (slots[i] ??= { current: v });
    },
    useState: (initial) => {
      const i = cursor++;
      if (!(i in slots)) slots[i] = typeof initial === "function" ? initial() : initial;
      return [
        slots[i],
        (v) => {
          slots[i] = typeof v === "function" ? v(slots[i]) : v;
        },
      ];
    },
    useEffect: (fn) => { lifecycle.mount = fn; },
  };
  const taro = {
    getCurrentPages: () => [],
    setNavigationBarTitle: async ({ title }) => { lifecycle.title = title; },
    reLaunch: async ({ url }) => routes.push(url),
    navigateTo: async ({ url }) => routes.push("PUSH " + url),
  };
  const construct = (type, props) => ({ type, props: props || {} });
  const env = { exports: {} };
  vm.runInNewContext(
    ts.transpileModule(source(file), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText,
    {
      exports: env.exports,
      module: env,
      setInterval(fn, ms) { lifecycle.timer = fn; lifecycle.delay = ms; },
      clearInterval() {},
      require: (n) => {
        if (n === "react") return hooks;
        if (n === "react/jsx-runtime")
          return { jsx: construct, jsxs: construct, Fragment: "fragment" };
        if (n === "@tarojs/taro")
          return {
            __esModule: true,
            default: taro,
            useRouter: () => ({ params: query }),
            useDidShow: (fn) => {
              lifecycle.show = fn;
            },
            useDidHide: (fn) => {
              lifecycle.hide = fn;
            },
            useShareAppMessage: (fn) => {
              lifecycle.share = fn;
            },
          };
        if (n === "@tarojs/components")
          return { View: "View", Text: "Text", Button: "Button", Image: "Image", Input: "Input" };
        if (n.endsWith(".css")) return {};
        if (n.endsWith("/public-entry")) return entryModule;
        if (n === "../community/client" && !dependencies[n]) return { loadPublicCommunity: async () => ({ teachers: [] }) };
        if (n.endsWith("/access")) return accessModule;
        if (n.startsWith(".") && dependencies[n]) return dependencies[n];
        throw Error("Unexpected import " + n);
      },
    },
  );
  widget = build(env.exports);
  const render = () => {
    cursor = 0;
    tree = widget();
  };
  const walk = (node) =>
    Array.isArray(node)
      ? node.flatMap(walk)
      : node && typeof node === "object"
        ? [node, ...walk(node.props.children)]
        : [];
  const words = (node) =>
    Array.isArray(node)
      ? node.map(words).join("")
      : node && typeof node === "object"
        ? words(node.props.children)
        : typeof node === "string" || typeof node === "number"
          ? String(node)
          : "";
  const settle = async () => {
    await tick();
    await tick();
    render();
  };
  render();
  return {
    routes,
    lifecycle,
    text: () => words(tree),
    nodes: () => walk(tree),
    show: async () => {
      lifecycle.show();
      await settle();
    },
    hide: () => {
      lifecycle.hide();
      render();
    },
    settle,
    button: (title) => walk(tree).find((n) => n.type === "Button" && words(n) === title),
  };
}
test("compiled boundary renders no old brand for missing legacy default, unavailable or second organization, including direct links", async () => {
  for (const [context, slug, available, old] of [
    [null, undefined, false, false],
    [cardA, cardA.slug, false, false],
    [cardB, cardB.slug, true, false],
    [cardA, cardA.slug, true, true],
  ]) {
    const entry = new entryModule.PublicEntry(async () =>
      context ? { ...context, available, brand: { name: context.name } } : null,
    );
    const runtime = {
      hasOriginalBrand: (ref) => ref === cardA.publicRef,
      applyOriginalFont: () => {},
      publicBrandImage: () => "",
      publicEntry: entry,
    };
    function OldContent() {
      return null;
    }
    const m = renderModule(
      "organization/public-boundary.tsx",
      { "../auth/runtime-session": runtime },
      (exports) => exports.withPublicOrganization(OldContent, "contact"),
      slug ? { slug } : {},
    );
    assert.ok(!m.nodes().some((n) => n.type === OldContent));
    await m.show();
    assert.equal(
      m.nodes().some((n) => n.type === OldContent),
      old,
    );
    if (context && !available) assert.match(m.text(), /服务暂不可用/);
    if (context === cardB) {
      assert.match(m.text(), /模拟新校/);
      assert.doesNotMatch(m.text(), /同芯/);
      assert.equal(m.lifecycle.share().path, "/pages/visitor/home/index?slug=second-campus");
    }
    if (!context) assert.match(m.text(), /尚未确认机构入口/);
    m.hide();
    assert.ok(!m.nodes().some((n) => n.type === OldContent));
  }
});
for (const route of ["home", "institution"]) test(route + " 只有在服务端确认当前原机构且可用后才挂载，换机构核验时与隐藏后不展示", async () => {
  let resolve;
  const entry = new entryModule.PublicEntry(() => new Promise(done => { resolve = done; }));
  const runtime = {
    hasOriginalBrand: ref => ref === cardA.publicRef,
    publicBrandImage: () => "",
    publicEntry: entry,
  };
  const Home = () => null;
  const page = renderModule("organization/public-boundary.tsx", {"../auth/runtime-session":runtime},
    exports => exports.withPublicOrganization(Home, route));
  const visible = () => page.nodes().some(n => n.type === Home);
  assert.ok(!visible());
  page.lifecycle.mount();
  await page.settle();
  assert.ok(!visible());
  resolve({ ...cardA, available:true, brand:{} });
  await page.settle();
  assert.ok(visible());
  assert.equal(page.lifecycle.title, route === "home" ? "同芯智慧学园" : undefined);
  entry.entry = {kind:"slug", value:cardB.slug};
  page.lifecycle.timer();
  await page.settle();
  assert.ok(!visible());
  resolve({ ...cardB, available:true, brand:{} });
  await page.settle();
  assert.equal(page.lifecycle.title, route === "home" ? cardB.name : undefined);
  assert.ok(!visible());
  page.hide();
  assert.ok(!visible());
});

for (const route of ["contact", "day-flow", "home", "institution"]) test(route + " 同一机构定时核验保持页面，失效或隐藏立即卸载", async () => {
  let resolve;
  const entry = new entryModule.PublicEntry(() => new Promise(done => { resolve = done; }));
  const runtime = {
    hasOriginalBrand: ref => ref === cardA.publicRef,
    publicBrandImage: () => "",
    publicEntry: entry,
  };
  const Form = () => null;
  const page = renderModule("organization/public-boundary.tsx", {"../auth/runtime-session": runtime},
    exports => exports.withPublicOrganization(Form, route), {slug: cardA.slug});
  const visible = () => page.nodes().some(n => n.type === Form);
  page.lifecycle.mount();
  resolve({ ...cardA, available:true, brand:{} });
  await page.settle();
  assert.ok(visible());
  assert.equal(page.lifecycle.delay, 45000);
  page.lifecycle.timer();
  await page.settle();
  assert.ok(visible(), "核验期间不应卸载页面");
  resolve({ ...cardA, available:true, brand:{} });
  await page.settle();
  assert.ok(visible(), "同一机构复核通过，保留已挂载页面");
  assert.equal(page.lifecycle.title, route === "home" ? "同芯智慧学园" : undefined);
  page.lifecycle.timer();
  await page.settle();
  assert.ok(visible(), "第二次重验也应保留页面");
  resolve({ ...cardA, available:false, brand:{} });
  await page.settle();
  assert.ok(!visible());
  page.hide();
  assert.ok(!visible());
});
test("rendered recovery page hides commercial information from families and offers authorized admin actions by state", async () => {
  for (const [member, status] of [
    [cardB, "UNAVAILABLE"],
    [cardA, "UNACTIVATED"],
    [cardA, "EXPIRED"],
    [cardA, "SUSPENDED"],
    [cardA, "REVOKED"],
    [cardA, "ACTIVE"],
  ]) {
    const admin = member === cardA,
      calls = [];
    const state = {
      selected: member,
      organizations: [member],
      problem: "",
      license: {
        status,
        features: ["core"],
        plan: "STANDARD",
        remainingDays: 7,
        endsAt: "2099-01-01T00:00:00Z",
        contact: "产品测试",
        brand: { phone: "机构测试联系方式" },
      },
    };
    const session = {
      restore: async () => ({ status: "READY", roles: [] }),
      licenseHistory: async () => {
        calls.push("history");
        return [];
      },
      organizationEntryCode: async () => ({
        officialCodeAvailable: false,
        path: entryModule.sharePath(member.slug),
      }),
      redeemOrganizationCode: async (input) => {
        calls.push(input);
      },
    };
    const m = renderModule(
      "pages/organization/index.tsx",
      {
        "../../auth/runtime-session": {
          inviteSession: session,
          organizationAccess: { state },
          publicEntry: {},
        },
        "../../community/client": {
          communityId: async () => "00000000-0000-4000-8000-000000000222",
        },
        "../../navigation": { accountHomeForRoles: () => "/role" },
      },
      (e) => e.default,
    );
    await m.show();
    assert.equal(
      m.nodes().some((n) => n.type === "Input"),
      admin && ["ACTIVE", "UNACTIVATED", "EXPIRED"].includes(status),
    );
    if (!admin) {
      assert.match(m.text(), /联系机构管理员/);
      assert.doesNotMatch(m.text(), /套餐|授权码|产品测试|授权记录/);
      assert.deepEqual(calls, []);
    }
    if (admin && status === "ACTIVE") {
      assert.match(m.text(), /7 天/);
      assert.match(m.text(), /北京时间/);
    }
    if (status === "UNACTIVATED") {
      const input = m.nodes().find((n) => n.type === "Input");
      input.props.onInput({ detail: { value: "SYNTHETIC-ONLY" } });
      await m.settle();
      await m.button("激活机构").props.onClick();
      await m.settle();
      assert.ok(calls.includes("SYNTHETIC-ONLY"));
      assert.match(m.text(), /授权已更新/);
    }
    m.hide();
    assert.doesNotMatch(m.text(), /模拟原校|模拟新校|产品测试|授权已更新/);
  }
});

test("parent home keeps the organization brand without a public-home shortcut", () => {
  const parent = source("pages/parent/home/index.tsx");
  assert.match(parent, /const session = useOrganizationPageSession\(\)/u);
  assert.match(parent, /src=\{session\.brand\.logo\}/u);
  assert.match(parent, /\{session\.brand\.name\}/u);
  assert.doesNotMatch(parent, /返回首页|parent-return|\.publicHome|pages\/visitor\/home/u);
});

test("private home navigation carries the verified selected organization and switching clears the navigation stack", async () => {
  for (const f of [
    "pages/staff/workbench/index.tsx",
    "community/panel.tsx",
    "pages/admin/audit/index.tsx",
  ])
    assert.match(source(f), /(?:inviteSession|session)\.publicHome/u);
  const state = {
    selected: cardA,
    organizations: [cardA, cardB],
    license: { status: "ACTIVE", features: ["core"] },
    problem: "",
  };
  const entered = [];
  let needsLogin = true;
  const session = {
    snapshot: { roles: ["ADMIN"] },
    restore: async () => ({ status: "READY" }),
    licenseHistory: async () => [],
    organizationEntryCode: async () => ({
      officialCodeAvailable: false,
      path: entryModule.sharePath(cardA.slug),
    }),
    selectOrganization: async (id) => {
      assert.equal(id, cardB.id);
      if (needsLogin) throw {code:"ORGANIZATION_RELOGIN_REQUIRED", statusCode:409};
      state.selected = cardB;
      return { roles: ["PARENT"] };
    },
  };
  const m = renderModule(
    "pages/organization/index.tsx",
    {
      "../../auth/runtime-session": {
        inviteSession: session,
        organizationAccess: { state },
        publicEntry: { clear() {}, open: async (value) => entered.push(value.value) },
      },
      "../../community/client": {},
      "../../navigation": { accountHomeForRoles: (roles) => "/" + roles[0] },
    },
    (e) => e.default,
  );
  await m.show();
  await m.button(cardB.name).props.onClick();
  await m.settle();
  assert.match(m.text(), /重新登录/u);
  assert.equal(state.selected, cardA);
  assert.deepEqual(entered, []);
  assert.deepEqual(m.routes, []);
  needsLogin = false;
  await m.button(cardB.name).props.onClick();
  await m.settle();
  assert.deepEqual(entered, [cardB.slug]);
  assert.deepEqual(m.routes, ["/PARENT"]);
});

test("首页重验仅恢复本次同机构的校区选择，隐藏不渲染，机构变化或不可用即丢弃", async () => {
  let current = { ...cardA, available:true, brand:{} };
  const runtime = {
    hasOriginalBrand: ref => ref === cardA.publicRef,
    publicBrandImage: () => "",
    publicEntry: new entryModule.PublicEntry(async () => current),
  };
  const Home = () => null;
  const page = renderModule("organization/public-boundary.tsx", {"../auth/runtime-session":runtime},
    exports => exports.withPublicOrganization(Home, "home"));
  const home = () => page.nodes().find(n => n.type === Home)?.props;
  page.lifecycle.mount();
  await page.settle();
  home().rememberCampus("模拟东校区");
  page.hide();
  assert.equal(home(), undefined);
  await page.show();
  assert.equal(home().homeCampus, "模拟东校区");
  page.lifecycle.timer();
  await page.settle();
  assert.equal(home().homeCampus, "模拟东校区");
  for (const other of [{ ...cardB, available:true }, { ...cardA, available:false }, null]) {
    home().rememberCampus("模拟东校区");
    current = other && { ...other, brand:{} };
    await page.show();
    assert.equal(home(), undefined);
    current = { ...cardA, available:true, brand:{} };
    await page.show();
    assert.equal(home().homeCampus, "");
  }
});

test("S04 其他机构的教师团队入口只跟随本次已公开的教师资料", async () => {
  const runtime = {
    hasOriginalBrand: ref => ref === cardA.publicRef,
    publicBrandImage: () => "",
    publicEntry: new entryModule.PublicEntry(async () => ({ ...cardB, brand: {}, available: true })),
  };
  let load = async () => ({ teachers: [] });
  const page = renderModule("organization/public-boundary.tsx", {
    "../auth/runtime-session": runtime,
    "../community/client": { loadPublicCommunity: () => load() },
  }, exports => exports.withPublicOrganization(() => null, "home"), { slug: cardB.slug });
  await page.show();
  assert.ok(page.button("机构活动"));
  assert.equal(page.button("教师团队"), undefined);
  load = async () => ({ teachers: [{ name: "模拟公开老师" }] });
  await page.show();
  page.button("教师团队").props.onClick();
  assert.equal(page.routes.at(-1), "PUSH /pages/visitor/teachers/index?slug=" + cardB.slug);
  let deliver;
  load = () => new Promise(resolve => { deliver = resolve; });
  await page.show();
  page.hide();
  load = async () => { throw Error("模拟服务中断"); };
  await page.show();
  deliver({ teachers: [{ name: "旧响应" }] });
  await page.settle();
  assert.equal(page.button("教师团队"), undefined);
  assert.ok(page.button("登录账号"));
});
