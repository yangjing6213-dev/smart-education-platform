import * as beijingTime from "../src/beijing-time.ts";
import { URL } from "node:url";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = async (path) => {
  try {
    return await readFile(new URL(path, import.meta.url), "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") return "";
    throw error;
  }
};

test("Taro registers both parent and staff leave pages and role homes link to them", async () => {
  const [appConfig, parentHome, staffHome] = await Promise.all([
    read("../src/app.config.ts"),
    read("../src/pages/parent/home/index.tsx"),
    read("../src/components/staff-menu.ts"),
  ]);

  assert.match(appConfig, /pages\/parent\/leave\/index/u);
  assert.match(appConfig, /pages\/staff\/leave\/index/u);
  assert.match(parentHome, /pages\/parent\/leave\/index/u);
  assert.match(parentHome, /请假申请/u);
  assert.match(staffHome, /pages\/staff\/leave\/index/u);
  assert.match(staffHome, /请假审核/u);
});

test("parent leave page reads approved children and uses native fixed-choice pickers", async () => {
  const page = await read("../src/pages/parent/leave/index.tsx");

  assert.match(page, /hasRoleAccess\(session, "PARENT"\)/u);
  assert.match(page, /loadParentGuardianRelationships/u);
  assert.match(page, /approvedStudents/u);
  assert.match(page, /loadParentLeaveRequests/u);
  assert.match(page, /mode="selector"/u);
  assert.match(page, /mode="date"/u);
  assert.match(page, /FAMILY_ARRANGEMENT/u);
  assert.match(page, /TEMPORARY_MATTER/u);
  assert.doesNotMatch(page, /<Input\b/u);
  assert.equal((page.match(/<Textarea\b/gu) ?? []).length, 1);
  assert.match(page,/请假事由（选填）/u);
  assert.match(page,/<Textarea\b[^>]*value=\{reasonNote\}[^>]*maxlength=\{200\}/u);
});

test("parent page renders only server-approved status actions and requires confirmation for withdrawal", async () => {
  const page = await read("../src/pages/parent/leave/index.tsx");

  assert.match(page, /request\.actions\.includes\("withdraw"\)/u);
  assert.match(page, /request\.actions\.includes\("resubmit"\)/u);
  assert.match(page, /request\.actions\.includes\("acknowledge"\)/u);
  assert.match(page, /Taro\.showModal/u);
  assert.match(page, /busyId|inFlight/u);
});

test("staff page rechecks staff role, shows server-returned actions, and confirms before review", async () => {
  const page = await read("../src/pages/staff/leave/index.tsx");

  assert.match(page, /hasRoleAccess\(session, "STAFF"\)/u);
  assert.match(page, /loadStaffLeaveRequests/u);
  assert.match(page, /request\.actions\.includes\("confirm"\)/u);
  assert.match(page, /request\.actions\.includes\("return"\)/u);
  assert.match(page, /Taro\.showModal/u);
  assert.match(page, /busyId|inFlight/u);
});

test("parent and staff pages show an error if invited-session restoration fails", async () => {
  const pages = await Promise.all([
    read("../src/pages/parent/leave/index.tsx"),
    read("../src/pages/staff/leave/index.tsx"),
  ]);

  for (const page of pages) {
    const initialLoad = page.match(/async function loadInitial\(\) \{([\s\S]*?)\n {2}\}/u)?.[1] ?? "";
    assert.match(initialLoad, /try\s*\{[\s\S]*inviteSession\.restore\(\)[\s\S]*catch\s*\(error\)/u);
    assert.match(initialLoad, /setMessage\(errorMessage\(error\)\)/u);
    assert.match(initialLoad, /setStatus\("ERROR"\)/u);
  }
});

test("staff page labels updatedAt as the most recent update", async () => {
  const record = { ...leaveRecords("staff")[0], updated_at: "2026-12-31T16:05:09.000Z" };
  const page = await leavePage("staff", { children: [relation(1)], records: [record] });
  assert.match(page.text(), /最近更新：2027-01-01 00:05:09/u);
  assert.doesNotMatch(page.text(), /提交时间：2027-01-01 00:05:09/u);
});

import { createRequire } from "node:module";
import vm from "node:vm";
import { setImmediate as tick } from "node:timers/promises";
import * as binding from "../src/binding/parent-binding.ts";
import * as leave from "../src/leave/leave-requests.ts";
import * as roles from "../src/auth/role-gate.ts";
const ts = createRequire(import.meta.url)("typescript");
const id = n => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const relation = n => ({
  id: id(n), student_id: id(10+n), student_display_ref: "模拟学生" + n, class_ref: "模拟班" + n,
  relationship: "GUARDIAN", status: "ACTIVE", source_application_id: id(20+n),
  version: 1, approved_at: "2026-12-01T08:00:00.000Z",
});

async function leavePage(role, data) {
  const slots = [], effects = [], posts = [], routes = [];
  const events = {};
  let tree, cursor;
  const hooks = {
    useEffect(fn) { effects.push(fn); },
    useRef(initial) { const i = cursor++; return slots[i] ??= { current: initial }; },
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = typeof initial === "function" ? initial() : initial;
      return [slots[i], next => { slots[i] = typeof next === "function" ? next(slots[i]) : next; }];
    },
  };
  const snapshot = {status:"READY", roles:[role.toUpperCase()]};
  const session = {
    brand: {name:"模拟机构"}, snapshot, restore: async () => {
      if (data.scope) session.snapshot = {...session.snapshot};
      return session.snapshot;
    },
    preferenceActor: () => data.actor,
    preferenceScope: () => data.scope,
    getAuthenticated: async path => {
      if (path === "/guardian-relationships?include=display") {
        data.reads = (data.reads ?? 0) + 1;
        if (data.reads === 2 && data.gate) await data.gate;
        return data.children;
      }
      if (role === "staff" && path === "/staff/leave-requests?history=approved") return data.history ?? [];
      assert.equal(path, "/" + role + "/leave-requests");
      return data.records ?? [];
    },
    postAuthenticated: async (path, body) => {
      posts.push({path, body});
      data.records = [];
      throw { statusCode: data.code ?? 409 };
    },
  };
  const jsx = (type, props) => ({type, props});
  const modules = {
    "../../../beijing-time": beijingTime,
    react: hooks,
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "@tarojs/components": Object.fromEntries(["Button","Image","Picker","Text","Textarea","View"].map(k => [k,k])),
    "@tarojs/taro": { __esModule: true, useDidShow: fn => { events.show = fn; }, useDidHide: fn => { events.hide = fn; }, default: {
      redirectTo: ({url}) => routes.push(url), pageScrollTo() {}, showModal: async options => { data.modal = options.content; return {confirm:true}; },
    } },
    "components/staff-jobs": { StaffJobs: "StaffJobs" },
    "auth/runtime-session": {useOrganizationPageSession: () => session},
    "auth/role-gate": roles, "binding/parent-binding": binding, "leave/leave-requests": leave,
    "campus/current-campus": {selectedCampus: () => data.campus},
    "learning/parent-learning-summary": {loadParentLearningSummary: async () => ({
      approvedStudents:data.children.map(row => ({studentId:row.student_id, studentLabel:row.student_display_ref})),
    })},
    "./index.css": {},
  };
  const code = ts.transpileModule(await read("../src/pages/" + role + "/leave/index.tsx"), {compilerOptions:{
    module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022, jsx:ts.JsxEmit.ReactJSX, esModuleInterop:true,
  }}).outputText;
  const exports = {};
  vm.runInNewContext(code, {exports, require: name => Object.entries(modules).find(([key]) => name.endsWith(key))[1]});
  function render() { cursor=0; tree=exports.default(); }
  const nodes = n => Array.isArray(n) ? n.flatMap(nodes) : n?.props ? [n, ...nodes(n.props.children)] : [];
  const text = n => Array.isArray(n) ? n.map(text).join("") : n?.props ? text(n.props.children) : typeof n === "string" ? n : "";
  const button = label => nodes(tree).find(n => n.type === "Button" && text(n) === label);
  const picker = i => nodes(tree).filter(n => n.type === "Picker")[i];
  const click = async label => {
    const b = button(label);
    assert.ok(b && !b.props.disabled, label + " " + text(tree));
    b.props.onClick();
    await tick();
    render();
  };
  render();
  effects.forEach(mount => mount());
  await tick();
  render();
  return { posts, routes, button, click, picker, settle: async () => {await tick(); render();}, text: () => text(tree),
    async reenter() {
      assert.equal(button("刷新申请"), undefined);
      events.hide();
      events.show();
      await tick();
      render();
    },
    note() { return nodes(tree).find(n => n.type === "Textarea")?.props; },
    typeNote(value) { this.note().onInput({ detail: {value} }); render(); },
    changeRole(next) { session.snapshot.roles = [next]; render(); },
    choose(i, value) { picker(i).props.onChange({ detail: {value} }); render(); } };
}

function leaveRecords(role) {
  return Array.from({ length: 101 }, (_, i) => {
    const student = i === 100 ? 2 : 1;
    const day = new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10);
    return {
      id: id(1000 + i), student_id: id(10 + student), student_display_ref: "模拟学生" + student,
      start_date: day, end_date: day, reason_category: "TEMPORARY_MATTER", version: 1,
      status: "SUBMITTED", acknowledged: false, updated_at: "2026-01-01T08:00:00.000Z",
      ...(role === "staff" ? { class_ref: "模拟班", actions: ["confirm"] } : { actions: ["withdraw"] }),
    };
  });
}

test("两端 101 条每页只显示 20 条，末条可见，换学生、刷新和跨角色不串页", async () => {
  for (const role of ["parent", "staff"]) {
    const data = { children: [relation(1), relation(2)], records: leaveRecords(role) };
    const page = await leavePage(role, data);
    assert.equal(page.text().match(/全天/g)?.length, 20);
    assert.ok(page.button("上一页").props.disabled);
    assert.match(page.text(), /2026-01-01 全天/);
    for (let i = 1; i <= 5; i++) await page.click("下一页");
    assert.equal(page.text().match(/全天/g)?.length, 1);
    assert.match(page.text(), /2026-04-11 全天/);
    assert.ok(page.button("下一页").props.disabled);
    await page.click("上一页");
    assert.match(page.text(), /2026-03-22 全天/);
    page.choose(0, role === "parent" ? 1 : 2);
    assert.equal(page.text().match(/全天/g)?.length, 1);
    assert.match(page.text(), /2026-04-11 全天/);
    assert.equal(page.button("下一页"), undefined);
    page.choose(0, role === "parent" ? 0 : 1);
    assert.match(page.text(), /2026-01-01 全天/);
    await page.click("下一页");
    assert.match(page.text(), /2026-01-21 全天/);
    data.records = data.records.slice(0, 1);
    if (role === "parent") await page.reenter(); else await page.click("刷新申请");
    assert.match(page.text(), /2026-01-01 全天/);
    assert.equal(page.button("上一页"), undefined);
    page.changeRole(role === "parent" ? "STAFF" : "PARENT");
    assert.doesNotMatch(page.text(), /模拟学生|全天/);
    assert.equal(page.posts.length, 0);
  }
});

test("家长先按关联与撤回状态过滤，再分页；撤销关联后不显示旧申请", async () => {
  const records = leaveRecords("parent").slice(0, 21);
  records[0] = { ...records[0], status: "WITHDRAWN", actions: [] };
  const data = { children: [relation(1)], records };
  const page = await leavePage("parent", data);
  assert.equal(page.button("下一页"), undefined);
  assert.doesNotMatch(page.text(), /2026-01-01 全天/);
  await page.click("查看撤回记录");
  await page.click("下一页");
  assert.match(page.text(), /2026-01-21 全天/);
  await page.click("收起撤回记录");
  assert.equal(page.text().match(/全天/g)?.length, 20);
  data.children = [relation(2)];
  await page.reenter();
  assert.doesNotMatch(page.text(), /全天|模拟学生1/);
});

test("多孩主动选择，重排、冲突保留原孩子与日期，撤销和切换校区后不能自动换人", async () => {
  const data = { children: [1,2,3].map(relation), campus: id(90) };
  const page = await leavePage("parent", data);
  assert.ok(page.button("提交请假申请").props.disabled);
  assert.match(page.picker(0).props.range[1], /模拟学生2.*模拟班2/);
  page.choose(0, 1);
  page.choose(1, "2026-12-15");
  page.choose(2, "2026-12-17");
  data.children = [2,3].map(relation);
  await page.reenter();
  assert.equal(page.picker(0).props.value, 0);
  await page.click("提交请假申请");
  assert.equal(page.posts[0].body.student_id, id(12));
  assert.equal(page.posts.length, 1);
  assert.equal(page.picker(2).props.value, "2026-12-17");
  assert.match(page.text(), /模拟学生2.*模拟班2/);
  assert.doesNotMatch(page.text(), /00000000-/);
  data.children = [relation(3)];
  await page.reenter();
  assert.ok(page.button("提交请假申请").props.disabled);
  page.choose(0, 0);
  data.campus = id(91);
  await page.click("提交请假申请");
  assert.equal(page.posts.length, 1);
  assert.ok(page.button("提交请假申请").props.disabled);
  assert.deepEqual(page.routes, []);
});

test("同名同班不可误选，单孩可核对，403 后清除不可见信息，401 导回登录", async () => {
  const ambiguous = await leavePage("parent", {children: [relation(1),
    {...relation(2), student_display_ref:"模拟学生1", class_ref:"模拟班1"}]});
  ambiguous.choose(0, 1);
  assert.ok(ambiguous.button("提交请假申请").props.disabled);
  for (const code of [401,403]) {
    const page = await leavePage("parent", {children:[relation(1)], code});
    assert.match(page.text(), /模拟学生1.*模拟班1/);
    await page.click("提交请假申请");
    assert.doesNotMatch(page.text(), /模拟学生1/);
    assert.equal(page.routes.length, code === 401 ? 1 : 0);
  }
});

test("家长指定实际起止时间后提交，冲突保留时段，退回重提正确回填，老师确认展示同一时段", async () => {
  const input = {children:[relation(1)], campus:id(90)};
  const page = await leavePage("parent", input);
  page.choose(1, "2026-12-14");
  page.choose(3, 1);
  assert.match(page.text(), /指定时段/);
  assert.ok(page.button("提交请假申请").props.disabled);
  page.choose(3,"12:40");
  page.choose(4,"12:39");
  assert.ok(page.button("提交请假申请").props.disabled);
  page.choose(4,"15:00");
  await page.click("提交请假申请");
  const body = page.posts[0].body;
  assert.equal(body.start_date, "2026-12-14");
  assert.equal(body.end_date, body.start_date);
  assert.equal(body.start_time,"12:40");
  assert.equal(body.end_time,"15:00");
  assert.equal(page.picker(3).props.value, "12:40");
  const previous = { ...body, id:id(42), student_display_ref:"模拟学生1", version:1,
    status:"RETURNED", actions:["resubmit"], acknowledged:false, updated_at:"2026-12-13T08:00:00.000Z" };
  const retry = await leavePage("parent",{ ...input, records:[previous] });
  await retry.click("修改并重提");
  assert.equal(retry.picker(3).props.value, "12:40");
  retry.choose(4,"15:30");
  await retry.click("重新提交审核");
  assert.equal(retry.posts[0].body.end_time, "15:30");
  const staffData = { records:[{ ...previous, class_ref:"模拟班", status:"SUBMITTED", actions:["confirm"] }] };
  const staff = await leavePage("staff", staffData);
  assert.match(staff.text(), /12:40.*15:00.*北京/);
  await staff.click("同意请假");
  assert.match(staffData.modal, /12:40.*15:00.*北京/);
});

test("降级响应的家长端合并关联称呼后仍能核对时段，教师复核窗口不误报全天", async () => {
  const row = {
    id:id(42), student_id:id(11), student_display_ref:"时段假 09:40–11:35 · 模拟学生1",
    start_date:"2026-12-14", end_date:"2026-12-14", reason_category:"TEMPORARY_MATTER",
    version:1, status:"RETURNED", actions:["withdraw","acknowledge"], acknowledged:false, updated_at:"2026-12-13T08:00:00.000Z",
  };
  const parent = await leavePage("parent", { children:[relation(1)], records:[row] });
  assert.match(parent.text(), /模拟学生1.*模拟班1.*09:40 至 11:35（北京时间）/);
  assert.doesNotMatch(parent.text(), /全天|修改并重提/);
  const data = { records:[{ ...row, class_ref:"模拟班1", status:"SUBMITTED", actions:["confirm"] }] };
  const staff = await leavePage("staff", data);
  await staff.click("同意请假");
  assert.match(data.modal, /模拟学生1.*09:40 至 11:35（北京时间）/);
  assert.doesNotMatch(data.modal, /全天|时段假/);
});

test("两名教师操作冲突时自动重读，原待办消失，不自动重发", async () => {
  const page = await leavePage("staff", {records:[{
    id:id(15), student_id:id(1), student_display_ref:"模拟学生1", class_ref:"模拟班",
    start_date:"2026-12-14", end_date:"2026-12-14", reason_category:"TEMPORARY_MATTER",
    version:1, status:"SUBMITTED", actions:["confirm"], acknowledged:false, updated_at:"2026-12-13T08:00:00.000Z",
  }]});
  await page.click("同意请假");
  assert.equal(page.posts.length, 1);
  assert.equal(page.button("同意请假"), undefined);
  assert.match(page.text(), /暂无待审核申请/);
  assert.deepEqual(page.routes, []);
});

test("家长事由仅留在当前孩子，老师在审核记录中看到事由",async()=>{
  const records=[{...leaveRecords("parent")[0],reason_note:"模拟请假事由"}];
  const parent=await leavePage("parent",{children:[relation(1),relation(2)],records});
  parent.choose(0,0);
  parent.typeNote("仅为模拟学生甲填写");
  assert.equal(parent.note().value,"仅为模拟学生甲填写");
  parent.choose(0,1);
  assert.equal(parent.note().value,"");
  assert.doesNotMatch(parent.text(),/模拟请假事由/u);
  parent.choose(0,0);
  assert.equal(parent.note().value,"");
  assert.match(parent.text(),/模拟请假事由/u);
  const teacher=await leavePage("staff",{children:[],records:[{...leaveRecords("staff")[0],reason_note:"模拟请假事由"}]});
  assert.match(teacher.text(),/模拟请假事由/u);
});

test("老师可在已批准请假记录中核对学生和时段，历史中不能再次审核", async () => {
  const pending = leaveRecords("staff")[0];
  const approved = {...pending, id:id(450), student_display_ref:"模拟已批准学生",status:"CONFIRMED",actions:[],acknowledged:true};
  const page = await leavePage("staff",{records:[pending],history:[approved]});
  assert.ok(page.button("同意请假"));
  await page.click("请假记录");
  assert.match(page.text(), /模拟已批准学生/);
  assert.match(page.text(), /2026-01-01 全天/);
  assert.equal(page.button("同意请假"), undefined);
  await page.click("待审核申请");
  assert.ok(page.button("同意请假"));
  assert.doesNotMatch(page.text(), /模拟已批准学生/);
});

test("请假返回后按同一登录及监护关系保留草稿，新会话不能沿用", async () => {
  const data = {children:[relation(1), relation(2)], actor:id(81), scope:{}, campus:id(71)};
  const page = await leavePage("parent", data);
  page.choose(0,1);
  page.choose(1,"2026-12-18");
  page.choose(2,"2026-12-19");
  page.typeNote("模拟请假说明");
  await page.reenter();
  assert.equal(page.note().value, "模拟请假说明");
  assert.equal(page.picker(0).props.value,1);
  assert.equal(page.picker(2).props.value,"2026-12-19");
  data.scope = {};
  await page.reenter();
  assert.equal(page.note().value,"");
  assert.ok(page.button("提交请假申请").props.disabled);
  assert.equal(page.posts.length,0);
});
test("提交遇到冲突正在重读时切后台，返回会再取一次当前结果，无自动重交",async()=>{
  const {promise,resolve} = Promise.withResolvers();
  const data={children:[relation(1)], gate:promise};
  const page=await leavePage("parent",data);
  await page.click("提交请假申请");
  assert.equal(data.reads,2);
  await page.reenter();
  resolve();
  await page.settle();
  assert.equal(data.reads,3);
  assert.equal(page.posts.length,1);
  assert.ok(page.button("提交请假申请"));
});
