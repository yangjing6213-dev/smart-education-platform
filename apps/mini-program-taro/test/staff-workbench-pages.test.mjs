import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { resolveWebsiteIdentity } from "../../../packages/contracts/src/website-role.ts";
import { URL } from "node:url";

const read = async (path) => readFile(new URL(path, import.meta.url), "utf8");

test("staff workbench reloads its scoped review queue when shown again", async () => {
  const page = await read("../src/pages/staff/workbench/index.tsx");

  assert.match(page, /useDidShow/u);
  assert.match(page, /hasShown\.current && initialLoadDone\.current/u);
  assert.match(page, /void refreshQueue\(\)/u);
  assert.match(page, /loadStaffBindingQueue/u);
  assert.match(page, /hasRoleAccess\(inviteSession\.snapshot, "STAFF"\)/u);
  assert.match(page, /staff-refresh-button/u);
  assert.match(page, /queueRefreshInFlight\.current/u);
  assert.match(page, /pages\/staff\/daily-report\/index/u);
  assert.match(page, /工作日报/u);
  assert.match(page, /pages\/staff\/monthly\/index/u);
  assert.match(page, /班级月度总结/u);
  assert.match(page, /resolveWebsiteIdentity/u);
  const identity=capabilities=>resolveWebsiteIdentity({actor_id:"00000000-0000-4000-8000-000000000001",display_name:"虚构老师",memberships:[{status:"ACTIVE",capabilities}]});
  assert.equal(identity(["care:write","task:read"]).services.some(s=>s.href==="/web/staff/monthly"),false);
  assert.equal(identity(["care:write","task:read","feedback:read"]).services.some(s=>s.href==="/web/staff/monthly"),true);
  assert.equal(identity(["care:write","task:read"]).services.some(s=>s.href.startsWith("/web/parent/")),false);
});

test("老师菜单在标题前且只显示一次，登记到校独立于学生资料，菜单支持长按调整", async () => {
  const page = await read("../src/pages/staff/workbench/index.tsx");
  const directory = await read("../src/directory/panel.tsx");
  const arrivals = await read("../src/pages/staff/arrivals/index.tsx");
  assert.ok(page.indexOf('className="staff-menu"') > 0 && page.indexOf('className="staff-menu"') < page.indexOf('className="staff-title"'));
  assert.equal(page.match(/pages\/staff\/arrivals\/index/g)?.length, 1);
  assert.match(page, /onLongPress/);
  assert.match(page, /loadStaffProgress/);
  assert.doesNotMatch(page, /staff-footer-actions|请选择下方已开通的老师任务/);
  assert.doesNotMatch(directory, /登记到校|attendance-records/);
  assert.match(directory, /删除学生资料/);
  assert.match(directory, /student\.id \+ "\/remove"/);
  assert.match(arrivals, /writeArrivals/);
  assert.match(arrivals, /一键登记到校/);
  assert.match(arrivals, /canWithdraw/);
  assert.match(arrivals, /showModal/);
});

import { createRequire } from "node:module";
import { setImmediate as tick } from "node:timers/promises";
import vm from "node:vm";
import * as website from "../../../packages/contracts/src/website-role.ts";
import * as directory from "../../../packages/contracts/src/campus-directory.ts";
import * as attendance from "../../../packages/contracts/src/attendance.ts";
import * as roles from "../src/auth/role-gate.ts";
import * as arrivals from "../src/directory/arrivals.ts";
import * as progress from "../src/components/staff-progress.ts";
import * as menu from "../src/components/staff-menu.ts";

const ts = createRequire(import.meta.url)("typescript");
const mockId = index => "00000000-0000-4000-8000-" + String(index).padStart(12, "0");
const teacher = caps => ({
  actor_id: mockId(13), display_name: "模拟老师",
  memberships: [{ status: "ACTIVE", capabilities: caps }],
});

async function renderStaff(route, session, taro, role = "staff") {
  const slots = [];
  let cursor, tree;
  const effects = [];
  const hooks = {
    useEffect(onMount) { effects.push(onMount); },
    useRef(v) { const i = cursor++; return slots[i] ??= { current: v }; },
    useState(v) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = typeof v === "function" ? v() : v;
      return [slots[i], value => { slots[i] = typeof value === "function" ? value(slots[i]) : value; }];
    },
  };
  const jsx = (type, props) => ({ type, props });
  const modules = {
    react: hooks,
    "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "Fragment" },
    "@tarojs/components": Object.fromEntries(["Button", "Input", "Text", "View", "Picker", "Checkbox", "Image"].map(x => [x, x])),
    "@tarojs/taro": { __esModule: true, default: taro, useDidShow() {} },
    "community/client": {}, "tongxin-welcome.png": "tongxin-welcome.png",
    "auth/runtime-session": { useOrganizationPageSession: () => session },
    "auth/role-gate": roles, "contracts/src/website-role": website,
    "contracts/src/campus-directory": directory, "contracts/src/attendance": attendance,
    "directory/arrivals": arrivals, "components/staff-menu": menu, "components/staff-progress": progress,
    "teacher-attendance-calendar": {}, "attendance/staff-attendance": {}, "staff-binding-review": {},
    "directory/people-search": { MiniPeopleSearch: "MiniPeopleSearch" }, "./index.css": {},
  };
  const path = route === "directory" ? "../src/directory/panel.tsx" : "../src/pages/staff/" + route + "/index.tsx";
  const script = ts.transpileModule(await read(path), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const exports = {};
  vm.runInNewContext(script.outputText, {
    exports, require(name) {
      const [, value] = Object.entries(modules).find(([suffix]) => name.endsWith(suffix)) ?? [];
      assert.ok(value, name);
      return value;
    },
  });
  const render = () => { cursor = 0; tree = route === "directory" ? exports.DirectoryPanel({role}) : exports.default(); };
  const flush = async () => { await tick(); render(); };
  const all = node => Array.isArray(node) ? node.flatMap(all) :
    (node && node.props ? [node, ...all(node.props.children)] : []);
  const text = node => Array.isArray(node) ? node.map(text).join("") :
    node && node.props ? text(node.props.children) : ["string", "number"].includes(typeof node) ? String(node) : "";
  const button = label => all(tree).find(node => node.type === "Button" && text(node) === label);
  const click = async label => {
    const node = button(label);
    assert.ok(node && !node.props.disabled, "可操作：" + label);
    node.props.onClick();
    await flush();
  };
  render();
  effects.slice().forEach(mount => mount());
  await flush();
  return { button, click, flush, text: () => text(tree) };
}

function mockSession(getAuthenticated) {
  const snapshot = { status: "READY", roles: ["STAFF"] };
  return {
    snapshot, restore: async () => snapshot, getAuthenticated,
    organization: { selected: { id: mockId(3) } }, brand: { name: "模拟机构" },
  };
}

test("老师工作台实页长按后选择目标、重进保持顺序，权限收回后隐藏登记入口", async () => {
  const stored = new Map(), opened = [];
  const taro = {
    getStorageSync: key => stored.get(key),
    setStorageSync: (key, value) => stored.set(key, value),
    navigateTo: ({ url }) => opened.push(url),
  };
  let caps = ["care:write", "attendance:write"];
  const session = mockSession(async path => {
    if (path === "/staff/directory") return mockRoster();
    if (path.startsWith("/staff/attendance-records?service_date=")) return [];
    assert.equal(path, "/me");
    return teacher(caps);
  });
  const page = await renderStaff("workbench", session, taro);
  assert.match(page.text(), /1 人待登记/);
  assert.equal(page.button("登记到校").props.hidden, false);
  assert.equal(page.button("接送核验").props.hidden, false);
  assert.equal(page.button("班级学生名单").props.hidden, true);
  await page.click("全部功能");
  assert.equal(page.button("班级学生名单").props.hidden, false);
  assert.ok(page.text().indexOf("班级学生名单") > page.text().indexOf("登记到校"));
  page.button("班级学生名单").props.onLongPress();
  await page.flush();
  await page.click("登记到校");
  assert.deepEqual(opened, []);
  const again = await renderStaff("workbench", session, taro);
  assert.ok(again.text().indexOf("登记到校") > again.text().indexOf("班级学生名单"));
  await again.click("登记到校");
  assert.deepEqual(opened, ["/pages/staff/arrivals/index"]);
  caps = ["care:write"];
  const restricted = await renderStaff("workbench", session, taro);
  assert.equal(restricted.button("登记到校"), undefined);
  assert.doesNotMatch(restricted.text(), /人待登记/);
});

function mockRoster() {
  return {
    campus: { id: mockId(1), tenant_id: mockId(3), name: "模拟校区" },
    classes: [{ name: "模拟班", version: 1, status: "ACTIVE" }],
    students: [4, 5].map(id => ({
      id: mockId(id), name: "模拟学生" + id, age: null, school: "", grade: "", contacts: [],
      class_ref: "模拟班", version: 1, record_status: "ACTIVE", care_type: "LUNCH", gender: "UNDISCLOSED",
      bound_guardians: [], emergency_contact: { name: "", phone: "" }, attendance_status: id === 5 ? "LEAVE" : "NORMAL",
    })), staff: [],
  };
}

test("到校实页全选跳过请假、取消无写入、确认后刷新并撤回，当日可重登", async () => {
  const roster = mockRoster();
  const writes = [];
  let row, confirm = false;
  const session = mockSession(async path => {
    if (path === "/me") return teacher(["care:write", "attendance:write"]);
    if (path === "/staff/directory") return roster;
    assert.match(path, /^\/staff\/attendance-records\?service_date=/);
    return row ? [row] : [];
  });
  session.postAuthenticated = async (path, body) => {
    writes.push(path);
    if (path === "/staff/attendance-records") {
      assert.equal(body.student_id, mockId(4));
      row = {
        id: mockId(7), service_date: body.service_date, student_id: body.student_id,
        student_display_ref: "模拟学生4", class_ref: "模拟班", version: 1,
        corrected: false, correction_status: null, status: "NOT_ARRIVED", actions: ["arrive"],
        arrival_time: null, departure_time: null,
      };
    } else {
      assert.equal(body.version, row.version);
      const arrive = path.endsWith("/arrive");
      row = { ...row, version: row.version + 1, status: arrive ? "ARRIVED" : "NOT_ARRIVED",
        actions: [arrive ? "depart" : "arrive"], arrival_time: arrive ? body.time : null };
    }
    return row;
  };
  const page = await renderStaff("arrivals", session, { showModal: async () => ({ confirm }) });
  assert.match(page.text(), /已请假/);
  await page.click("全选可登记");
  await page.click("一键登记到校（1 人）");
  assert.equal(writes.length, 0);
  confirm = true;
  await page.click("一键登记到校（1 人）");
  assert.match(page.text(), /已到校/);
  await page.click("撤回");
  assert.match(page.text(), /已撤回 1 人/);
  assert.match(writes[2], /\/withdraw$/);
  await page.click("全选可登记");
  await page.click("一键登记到校（1 人）");
  assert.match(writes[3], /\/arrive$/);
  assert.equal(writes.length, 4);
});

test("老师和管理员实页删除资料需确认及版本号，刷新读回才显示成功，家长无入口", async () => {
  for (const role of ["staff", "admin", "parent"]) {
    const roster = mockRoster();
    const writes = [];
    const session = mockSession(async path => { assert.equal(path, "/" + role + "/directory"); return roster; });
    session.snapshot.roles = [role.toUpperCase()];
    session.postAuthenticated = async (path, body) => {
      writes.push([path, body.version]);
      if (writes.length === 2) roster.students.shift();
      return { saved: true };
    };
    let confirm = false;
    const page = await renderStaff("directory", session, {
      showModal: async () => ({ confirm }), getCurrentInstance: () => ({}),
    }, role);
    if (role === "parent") {
      assert.equal(page.button("删除资料"), undefined);
      continue;
    }
    await page.click("删除资料");
    assert.equal(writes.length, 0);
    confirm = true;
    await page.click("删除资料");
    assert.match(page.text(), /资料仍在名单中/);
    await page.click("删除资料");
    assert.match(page.text(), /学生资料已删除/);
    assert.doesNotMatch(page.text(), /模拟学生4/);
    assert.deepEqual(writes[1], ["/" + role + "/directory/students/" + mockId(4) + "/remove", 1]);
  }
});

test("不同成员身份分别持有名单和到校权限时，菜单与直达页均不合并授权", async () => {
  const me = teacher(["care:write"]);
  me.memberships.push({ status: "ACTIVE", capabilities: ["attendance:write"] });
  const calls = [];
  const session = mockSession(async path => { calls.push(path); return me; });
  const workbench = await renderStaff("workbench", session, { getStorageSync: () => [] });
  assert.ok(workbench.button("班级学生名单"));
  assert.ok(workbench.button("接送核验"));
  assert.equal(workbench.button("登记到校"), undefined);
  const page = await renderStaff("arrivals", session, {});
  assert.match(page.text(), /没有学生名单或到校登记权限/);
  assert.deepEqual(calls, ["/me", "/me"]);
});
