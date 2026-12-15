import { URL } from "node:url";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { setImmediate as tick } from "node:timers/promises";
import test from "node:test";
import vm from "node:vm";
import * as contract from "../../../packages/contracts/src/web-contact.ts";

const ts = createRequire(import.meta.url)("typescript");
const code = ts.transpileModule(readFileSync(new URL("../src/pages/visitor/contact/index.tsx", import.meta.url), "utf8"), {
  compilerOptions: { module:ts.ModuleKind.CommonJS, jsx:ts.JsxEmit.ReactJSX, target:ts.ScriptTarget.ES2022, esModuleInterop:true },
}).outputText;
function mount(params = {}) {
  const slots = [], calls = [], routes = [];
  let cursor, tree, sequence=0;
  const data = {campusNames:["模拟甲校区", "模拟乙校区"], publicRef:"mock-original"};
  const hooks = {
    useRef(value) { const i=cursor++; return slots[i] ??= { current:value }; },
    useState(value) {
      const i=cursor++;
      if (!(i in slots)) slots[i] = typeof value === "function" ? value() : value;
      return [slots[i], next => { slots[i] = typeof next === "function" ? next(slots[i]) : next; }];
    },
  };
  const jsx = (type, props) => ({type, props});
  const taro = {
    getCurrentInstance: () => ({router:{params}}),
    getCurrentPages: () => data.stack.map(route => ({ route })),
    navigateBack: async ({ delta }) => {
      routes.push(delta);
      if (data.failBack) throw new Error("synthetic navigation failure");
    },
    reLaunch: ({ url }) => routes.push(url),
    request: async options => {
      calls.push(options);
      if (data.offline) throw new Error("synthetic network interruption");
      if (data.conflict) return {statusCode:409, data:{error:{code:"CONTACT_REQUEST_CONFLICT"}}};
      return {statusCode:201, data:{data:{accepted:true}}};
    },
  };
  const modules = {
    react: hooks, "react/jsx-runtime":{jsx,jsxs:jsx},
    "@tarojs/components":Object.fromEntries(["View","Button","Input","Text","Image","Picker","Switch"].map(k=>[k,k])),
    "@tarojs/taro": {__esModule:true, default:taro},
    "organization/public-boundary": {withPublicOrganization: Comp => Comp},
    "auth/runtime-session": {scopedPublicReference: () => data.publicRef},
    "contracts/src/web-contact": contract,
    "community/client": {communityId: async () => "00000000-0000-4000-8000-" + String(++sequence).padStart(12,"0")},
    "public/campus-content-client": {campusServiceText: row => row?.service?.fees ?? ""},
    "public/use-campus-activities": {usePublicCampusIntroductions: () => data},
    "public/institution-profile": {INSTITUTION_CULTURE:[]},
    "./index.css": {},
  };
  const exports = {};
  vm.runInNewContext(code, {exports, URL, __TARO_API_BASE_URL__:"https://local.example.test",
    require: name => Object.entries(modules).find(([key]) => name.endsWith(key))[1] });
  const render = () => { cursor=0; tree=exports.default({organization:{publicRef:"mock-original",brand:{}}}); };
  const nodes = n => Array.isArray(n) ? n.flatMap(nodes) : n?.props ? [n,...nodes(n.props.children)] : [];
  const text = n => Array.isArray(n) ? n.map(text).join("") : n?.props ? text(n.props.children) : typeof n==="string" ? n : "";
  const field = (tag, i=0) => nodes(tree).filter(n => n.type===tag)[i]?.props;
  const change = (tag, i, value) => {
    const props = field(tag,i);
    (props.onInput || props.onChange)({detail:{value}});
    render();
  };
  const submit = async (twice = false) => {
    const button = nodes(tree).find(n => n.type==="Button" && text(n)==="提交");
    assert.ok(button && !button.props.disabled);
    button.props.onClick();
    if (twice) button.props.onClick();
    await tick();
    render();
  };
  render();
  return { data, calls, routes, field, submit, change, render, text: () => text(tree),
    back: () => nodes(tree).find(n => n.type === "Button" && text(n) === "返回首页").props.onClick(),
  };
}

test("咨询首次错误定位、隐私告知、选校区、断网重试和双击，只提交同一笔咨询", async () => {
  const page = mount({campus:encodeURIComponent("模拟乙校区")});
  assert.match(page.text(), /查看.*更正.*删除.*撤回/);
  assert.match(page.text(), /模拟乙校区/);
  assert.equal(page.field("Image"), undefined);
  page.change("Switch",0,true);
  await page.submit();
  assert.equal(page.field("Input").focus,true);
  page.change("Input",0,"模拟家长");
  await page.submit();
  assert.equal(page.field("Input",1).focus,true);
  assert.equal(page.calls.length,0);
  page.change("Input",1,"13000000000");
  page.data.offline=true;
  await page.submit(true);
  assert.equal(page.calls.length,1);
  assert.doesNotMatch(page.text(), /synthetic/);
  page.data.offline=false;
  await page.submit();
  assert.equal(page.calls.length,2);
  assert.equal(page.calls[0].data.request_id,page.calls[1].data.request_id);
  assert.equal(page.calls[1].data.campus_preference,"模拟乙校区");
  assert.equal(page.calls[1].url,"https://local.example.test/public/contact-requests?public_ref=mock-original");
  assert.match(page.text(), /咨询已提交/);
  assert.doesNotMatch(page.text(), /预约成功/);
  assert.equal(page.field("Input",1).value,"");
  assert.equal(page.field("Switch").checked,false);
});

test("咨询仅展示所选校区公开服务，资料撤下立即隐藏，隐私提醒保留", () => {
  const page = mount({campus:"模拟乙校区"});
  page.data.introductions = page.data.campusNames.map(name => ({name, service:{fees:name + "费用"}}));
  page.render();
  assert.match(page.text(), /模拟乙校区费用/);
  assert.doesNotMatch(page.text(), /模拟甲校区费用/);
  page.data.introductions = [];
  page.render();
  assert.doesNotMatch(page.text(), /模拟乙校区费用/);
  assert.match(page.text(), /请勿填写孩子/);
  assert.equal(page.field("Input").adjustPosition, true);
  assert.equal(page.field("Input",1).adjustPosition, true);
});

test("服务器拒绝已变更的校区后保留表单，主动选择还不确定后才能按新偏好提交", async () => {
  const page = mount({campus:"模拟甲校区"});
  page.change("Input",0,"模拟家长");
  page.change("Input",1,"13000000000");
  page.change("Switch",0,true);
  page.data.conflict = true;
  await page.submit();
  assert.match(page.text(), /校区信息可能已变化.*重新进入.*还不确定.*确认后重试/);
  assert.equal(page.field("Input").value,"模拟家长");
  assert.equal(page.calls.length,1);
  page.data.conflict = false;
  page.change("Picker",0,0);
  await page.submit();
  assert.equal(page.calls.length,2);
  assert.ok(!("campus_preference" in page.calls[1].data));
  assert.notEqual(page.calls[0].data.request_id, page.calls[1].data.request_id);
});

test("未指定校区可咨询，撤回或异常的校区值不能提交，跨机构请求被拦截", async () => {
  for (const campus of ["", "模拟甲校区", "%ZZ"]) {
    const page = mount({campus});
    page.change("Input",0,"模拟家长");
    page.change("Input",1,"13000000000");
    page.change("Switch",0,true);
    page.data.campusNames=[];
    page.render();
    await page.submit();
    if (campus === "模拟甲校区") {
      assert.equal(page.calls.length,0);
      assert.match(page.text(), /重新选择/);
      page.change("Picker",0,0);
      await page.submit();
    }
    assert.equal(page.calls.length,1);
    assert.ok(!("campus_preference" in page.calls[0].data));
    page.change("Input",0,"模拟家长");
    page.change("Input",1,"13000000000");
    page.change("Switch",0,true);
    page.data.publicRef="other";
    await page.submit();
    assert.equal(page.calls.length,1);
  }
});

test("预约返回复用原首页，跨过访客详情，保留原校区和阅读位置", async () => {
  for (const previous of [[], ["pages/visitor/day-flow/index"], ["pages/visitor/institution/index"]]) {
    const page = mount({ campus: encodeURIComponent("模拟乙校区") });
    page.data.stack = ["pages/visitor/home/index", ...previous, "pages/visitor/contact/index"];
    await page.back();
    assert.deepEqual(page.routes, [previous.length + 1]);
    assert.equal(page.calls.length, 0);
  }
});

test("预约直达、经过非访客页或返回失败，重新进入访客首页", async () => {
  for (const previous of [[], ["pages/visitor/home/index", "pages/auth/login/index"], ["pages/visitor/home/index"]]) {
    const page = mount();
    page.data.stack = [...previous, "pages/visitor/contact/index"];
    page.data.failBack = true;
    await page.back();
    assert.deepEqual(page.routes, [...(previous.length === 1 ? [1] : []), "/pages/visitor/home/index"]);
    assert.equal(page.calls.length, 0);
  }
});
