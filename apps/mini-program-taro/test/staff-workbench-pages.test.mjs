import * as beijingTime from "../src/beijing-time.ts";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { resolveWebsiteIdentity } from "../../../packages/contracts/src/website-role.ts";
import { URL } from "node:url";

const read = async (path) => readFile(new URL(path, import.meta.url), "utf8");

test("staff workbench reloads its scoped review queue when shown again", async () => {
  const page = await read("../src/pages/staff/workbench/index.tsx") + await read("../src/components/staff-menu.ts");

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

test("老师菜单在消息前且只显示一次，登记到校独立于学生资料，菜单支持长按调整", async () => {
  const page = await read("../src/pages/staff/workbench/index.tsx") + await read("../src/components/staff-menu.ts");
  const directory = await read("../src/directory/panel.tsx");
  const arrivals = await read("../src/pages/staff/arrivals/index.tsx");
  assert.ok(page.indexOf('className="staff-menu"') > 0 && page.indexOf('className="staff-menu"') < page.indexOf('<OperationInbox'));
  assert.equal(page.match(/pages\/staff\/arrivals\/index/g)?.length, 1);
  assert.match(page, /onLongPress/);
  assert.match(page, /loadStaffProgress/);
  assert.doesNotMatch(page, /staff-footer-actions|请选择下方已开通的老师任务/);
  assert.doesNotMatch(directory, /登记到校|attendance-records/);
  assert.match(directory, /次日由另一位负责人复核，批准后生效/);
  assert.match(directory, /跨日未离校.*待更正考勤.*原班/);
  assert.match(directory, /删除学生资料/);
  assert.match(directory, /student\.id \+ "\/remove"/);
  assert.match(page, /sections\.care/);
  assert.match(arrivals, /按系统当前时间登记，补录请申请考勤更正/);
  assert.equal(arrivals.match(/mode="time"/g)?.length, 2, "仅更正弹层有两个时间选择器");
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
import * as notices from "../src/notices/staff-notices.ts";
import * as progress from "../src/components/staff-progress.ts";
import * as menu from "../src/components/staff-menu.ts";

const ts = createRequire(import.meta.url)("typescript");
const mockId = index => "00000000-0000-4000-8000-" + String(index).padStart(12, "0");
const teacher = caps => ({
  actor_id: mockId(13), display_name: "模拟老师",
  memberships: [{ status: "ACTIVE", capabilities: caps }],
});

async function renderStaff(route, session, taro, role = "staff") {
  let refresh;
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
    "../../../beijing-time": beijingTime,
    react: hooks,
    "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "Fragment" },
    "@tarojs/components": Object.fromEntries(["Button", "Input", "Text", "View", "Picker", "Checkbox", "Image", "Switch"].map(x => [x, x])),
    "@tarojs/taro": { __esModule: true, default: taro, useDidShow() {}, useDidHide() {} },
    "community/client": { communityId: taro.communityId }, "tongxin-welcome.png": "tongxin-welcome.png",
    "auth/runtime-session": { useOrganizationPageSession: () => session },
    "components/operation-inbox": { OperationInbox:"OperationInbox" },
    "components/trail-inbox": { TrailInboxCard:"TrailInboxCard" },
    "auth/role-gate": roles, "contracts/src/website-role": website,
    "contracts/src/campus-directory": directory, "contracts/src/attendance": attendance,
    "campus/current-campus": {selectedCampus: () => mockId(1)},
    "notices/staff-notices": notices, "directory/arrivals": arrivals, "components/staff-menu": menu, "components/staff-jobs": {StaffJobs:"StaffJobs"}, "components/teacher-leaves": { TeacherLeaves:"TeacherLeaves" }, "components/staff-progress": progress,
    "teacher-attendance-calendar": {}, "attendance/staff-attendance": {}, "staff-binding-review": {},
    "directory/people-search": { MiniPeopleSearch: "MiniPeopleSearch" }, "./index.css": {},
  };
  const path = route === "directory" ? "../src/directory/panel.tsx" : "../src/pages/staff/" + route + "/index.tsx";
  const script = ts.transpileModule(await read(path), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const exports = {};
  vm.runInNewContext(script.outputText, {
    exports, setInterval(cb,ms){assert.equal(ms,10000);refresh=cb;return 1;}, clearInterval(){refresh=undefined;}, require(name) {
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
  const studentForm = () => all(tree).find(node => node.type?.name === "StudentForm")?.props;
  const trail = () => all(tree).find(node => node.type === "TrailInboxCard");
  return { button, click, flush, trail, fields: type => all(tree).filter(n => n.type === type), async poll(){assert.ok(refresh);await refresh();await flush();}, studentForm, pickers: () => all(tree).filter(n => n.type === "Picker"), text: () => text(tree) };
}

function mockSession(getAuthenticated) {
  const snapshot = { status: "READY", roles: ["STAFF"] };
  return {
    snapshot, restore: async () => snapshot, getAuthenticated,
    async postAuthenticated(path, body) {
      assert.equal(path, "/growth-trail/feed");
      assert.deepEqual(JSON.parse(JSON.stringify(body)), {kind:"homework",reviewList:"pending",offset:0});
      return { role:"staff", records:[], more:false };
    },
    organization: { selected: { id: mockId(3) } }, brand: { name: "模拟机构" },
  };
}

test("默认老师和拆分权限均无通知入口，双授权老师仅起草和送审，复查权限失效即隐藏", async () => {
  let caps = ["care:write"];
  const posts = [], reads = [];
  let list = [];
  const session = mockSession(async path => {
    reads.push(path);
    if (path === "/me") return teacher(caps);
    if (path === "/staff/notices/targets") return {classRefs:["模拟班"]};
    if (path === "/staff/notices") return list;
    throw Error("不访问其他资源");
  });
  const readPending = session.postAuthenticated;
  session.postAuthenticated = async (path, body) => {
    if(path==="/growth-trail/feed")return readPending(path,body);
    posts.push([path,body]);
    list = [{
      id: mockId(52), classRef:"模拟班", target:"CLASS", templateCode:"CLASS_ACTIVITY", synthetic:true,
      status:posts.length === 1 ? "DRAFT" : "SUBMITTED", version:posts.length, published:false,
      title:"模拟活动", body:"模拟班级活动内容", createdAt:"2026-12-14T00:00:00.000Z",updatedAt:"2026-12-14T00:00:00.000Z",
    }];
    return list[0];
  };
  const taro = {communityId: async () => mockId(52), showModal: async () => ({confirm:true}), getStorageSync: () => []};
  const denied = await renderStaff("notices",session,taro);
  assert.equal(denied.button("保存草稿"),undefined);
  assert.deepEqual(reads,["/me"]);
  const split = teacher(["care:write","notice:create"]);
  split.memberships.push({status:"ACTIVE",capabilities:["notice:submit"]});
  const splitSession = mockSession(async path => { assert.equal(path, "/me"); return split; });
  assert.equal((await renderStaff("notices",splitSession,taro)).button("保存草稿"),undefined);
  caps.push("notice:create");
  assert.equal((await renderStaff("workbench",session,taro)).button("通知起草"),undefined);
  caps.push("notice:submit");
  assert.ok((await renderStaff("workbench",session,taro)).button("通知起草"));
  const page = await renderStaff("notices",session,taro);
  page.pickers()[0].props.onChange({detail:{value:1}});
  await page.flush();
  await page.click("保存草稿");
  assert.match(page.text(),/模拟班级活动内容/);
  assert.deepEqual(JSON.parse(JSON.stringify(posts[0])), ["/staff/notices", {
    templateCode:"CLASS_ACTIVITY", classRef:"模拟班", draftId:mockId(52),
  }]);
  page.pickers()[0].props.onChange({detail:{value:1}});
  await page.flush();
  assert.equal(page.button("保存草稿"), undefined);
  assert.ok(page.button("另建一份"));
  taro.showModal = async () => ({confirm:false});
  await page.click("提交审核");
  assert.equal(posts.length,1);
  taro.showModal = async () => ({confirm:true});
  await page.click("提交审核");
  assert.equal(posts.length,2);
  assert.match(page.text(),/待审核/);
  assert.equal(page.button("提交审核"),undefined);
  assert.equal(page.button("发布"),undefined);
  caps = ["care:write"];
  await page.click("刷新");
  assert.doesNotMatch(page.text(),/模拟班级活动内容/);
});

test("通知草稿遇到弱网或权限失效时清空表单，不重放不明结果，刷新重新鉴权", async () => {
  const calls = [];
  const session = mockSession(async path => {
    calls.push(path);
    if (path === "/me") return teacher(["care:write","notice:create","notice:submit"]);
    return path.endsWith("targets") ? {classRefs:["模拟班"]} : [];
  });
  let writes = 0;
  session.postAuthenticated = async () => { writes++; throw Error("模拟网络中断，隐藏内部错误"); };
  const page = await renderStaff("notices",session,{communityId: async () => mockId(53)});
  page.pickers()[0].props.onChange({detail:{value:1}});
  await page.flush();
  const create = page.button("保存草稿");
  create.props.onClick();
  create.props.onClick();
  await page.flush();
  assert.equal(writes,1);
  assert.match(page.text(), /未能确认结果/);
  assert.doesNotMatch(page.text(), /隐藏内部错误|模拟班/);
  assert.equal(page.button("保存草稿"),undefined);
  await page.click("刷新");
  assert.equal(calls.filter(path => path === "/me").length,2);
  assert.equal(writes,1);
  assert.equal(page.button("保存草稿").props.disabled,true);
});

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
  assert.doesNotMatch(page.text(), /人待登记|到校进度|退出登录|学习跟进与摘要复核/);
  assert.match(page.text(), /星期[一二三四五六日]/u);
  await page.click("我的账号");
  assert.deepEqual(opened.splice(0), ["/pages/account/index"]);
  assert.equal(!!page.button("登记到校").props.hidden, false);
  assert.equal(!!page.button("接送核验").props.hidden, false);
  assert.equal(page.button("全部功能"), undefined);
  assert.equal(!!page.button("班级名单").props.hidden, false);
  assert.ok(page.text().indexOf("班级名单") > page.text().indexOf("登记到校"));
  page.button("班级名单").props.onLongPress();
  await page.flush();
  await page.click("登记到校");
  assert.deepEqual(opened, []);
  const again = await renderStaff("workbench", session, taro);
  assert.ok(again.text().indexOf("登记到校") > again.text().indexOf("班级名单"));
  await again.click("登记到校");
  assert.deepEqual(opened, ["/pages/staff/arrivals/index"]);
  caps = ["care:write"];
  const restricted = await renderStaff("workbench", session, taro);
  assert.equal(restricted.button("登记到校"), undefined);
  assert.doesNotMatch(restricted.text(), /人待登记/);
  assert.equal(restricted.trail()?.props.role, "staff");
  caps = ["task:read"];
  assert.equal((await renderStaff("workbench", session, taro)).trail(), undefined);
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

test("老师点选同名学生才显示对应资料，搜索、退园开关和名单更新清除失效选择", async () => {
  const roster = mockRoster();
  const [a, b] = roster.students;
  a.school = "模拟甲校";
  b.school = "模拟乙校";
  b.name = a.name;
  roster.students.push({ ...a, id: mockId(9), name: "模拟退园", record_status: "ARCHIVED", school: "模拟丙校" });
  const page = await renderStaff("directory", mockSession(async () => roster), { getCurrentInstance: () => ({}) });
  const pick = row => row.name + " · " + row.id.slice(-6);
  assert.match(page.text(), /显示退园学生.*学生名单/);
  assert.doesNotMatch(page.text(), /模拟[甲乙丙]校|模拟退园|编辑资料/);
  await page.click(pick(a));
  assert.match(page.text(), /模拟甲校/);
  assert.doesNotMatch(page.text(), /模拟乙校/);
  await page.click(pick(b));
  assert.doesNotMatch(page.text(), /模拟甲校/);
  assert.match(page.text(), /模拟乙校/);
  await page.click(pick(b));
  assert.doesNotMatch(page.text(), /模拟乙校/);
  await page.click(pick(a));
  const search = async value => { page.fields("Input")[0].props.onInput({ detail:{ value } }); await page.flush(); };
  await search("乙校");
  assert.doesNotMatch(page.text(), /模拟甲校|编辑资料/);
  assert.equal(page.button(pick(a)), undefined);
  await search("");
  assert.doesNotMatch(page.text(), /模拟甲校/);
  const archived = async value => { page.fields("Switch")[0].props.onChange({detail:{value}}); await page.flush(); };
  await archived(true);
  await page.click(pick(roster.students[2]) + " · 退园");
  assert.match(page.text(), /模拟丙校/);
  await archived(false);
  assert.doesNotMatch(page.text(), /模拟丙校|模拟退园/);
  await page.click(pick(b));
  roster.students.splice(1, 1);
  await page.poll();
  assert.doesNotMatch(page.text(), /模拟乙校|编辑资料/);
  roster.students.push(b);
  await page.poll();
  assert.doesNotMatch(page.text(), /模拟乙校|编辑资料/);
});

for (const role of ["staff", "admin"]) {
  test(role + " 回执丢失但名单已更新时，不清空下一位学生的表单", async () => {
    const roster = mockRoster(), writes = [];
    let consent = false, stored = roster.students[0].id;
    const session = mockSession(async path => path === "/me" ? { actor_id:mockId(13) } : roster);
    session.snapshot.roles = [role.toUpperCase()];
    session.postAuthenticated = async (path, value) => {
      writes.push(path);
      roster.students.push({...roster.students[0], ...value, id:mockId(101), version:1});
      return {saved:true};
    };
    const page = await renderStaff("directory", session, {
      communityId: async () => mockId(101), getCurrentInstance: () => ({}),
      getStorageSync: () => stored, setStorageSync: (_, value) => { stored = value; },
      removeStorageSync: () => { stored = ""; },
      showModal: async () => ({confirm:consent}),
    }, role);
    const form = page.studentForm(), next = {...form.initial, name:"模拟学生另一位"};
    assert.equal(await form.save(next),false);
    assert.equal(writes.length,0);
    assert.equal(stored,roster.students[0].id);
    consent=true;
    assert.equal(await form.save(next),true);
    assert.deepEqual(writes,["/"+role+"/directory/students/"+mockId(101)]);
  });
  test(role + " 建档双击只提交一次，回执丢失时重进仍沿用同一操作编号，名单读取失败只可刷新", async () => {
    const roster = mockRoster(), writes = [], stored = new Map();
    let sequence = 100, readFailed = false, lost = true;
    const taro = {
      communityId: async () => mockId(++sequence),
      getCurrentInstance: () => ({}),
      getStorageSync: key => stored.get(key) ?? "",
      setStorageSync: (key, value) => stored.set(key, value),
      removeStorageSync: key => stored.delete(key),
    };
    const session = mockSession(async path => {
      if (path === "/me") return { actor_id: mockId(13) };
      if (readFailed) throw { statusCode: 503 };
      return roster;
    });
    session.snapshot.roles = [role.toUpperCase()];
    session.postAuthenticated = async (path, value) => {
      writes.push(path);
      if (lost) throw { statusCode: 503 };
      roster.students.push({ ...roster.students[0], ...value, id: path.split("/").at(-1), version: 1 });
      readFailed = true;
      return { saved: true };
    };
    let page = await renderStaff("directory", session, taro, role);
    const form = page.studentForm();
    const draft = { ...form.initial, name: "模拟学生同名" };
    await Promise.all([form.save(draft), form.save(draft)]);
    await page.flush();
    assert.equal(writes.length, 1);
    assert.match(page.text(), /结果尚未确认/);
    assert.doesNotMatch(JSON.stringify([...stored]), /模拟学生/);
    lost = false;
    page = await renderStaff("directory", session, taro, role);
    assert.equal(await page.studentForm().save(draft), true);
    await page.flush();
    assert.equal(writes[0], writes[1]);
    assert.match(page.text(), /已保存.*名单.*未刷新/);
    assert.ok(!page.studentForm() || page.studentForm().busy);
    readFailed = false;
    if (role === "staff") {
      assert.equal(page.button("刷新名单"), undefined);
      await page.poll();
      assert.doesNotMatch(page.text(), /名单已更新/);
    } else await page.click("刷新名单");
    assert.equal(writes.length, 2);
    assert.match(page.text(), /模拟学生同名/);
    assert.equal(await page.studentForm().save(draft), true);
    assert.notEqual(writes[2], writes[1]);
  });
}

test("已离校与请假时段冲突时先提醒核对，只有点击有权限的更正入口才能选择时间", async () => {
  const day = arrivals.attendanceClock().day;
  const row = { id:mockId(7), student_id:mockId(4), service_date:day, class_ref:"模拟班", student_display_ref:"模拟学生4",
    version:3, corrected:false, correction_status:null, leave_overlap:true, status:"DEPARTED", arrival_time:"00:00",
    departure_time:"00:01", actions:["correct"] };
  const session = mockSession(async path => path === "/me" ? teacher(["care:write","attendance:write"]) :
    path === "/staff/directory" ? mockRoster() : [row]);
  const page = await renderStaff("arrivals", session, {});
  assert.match(page.text(), /请假.*重叠/);
  assert.equal(page.pickers().filter(n => n.props.mode === "time").length,0);
  await page.click("申请更正");
  assert.match(page.text(), /独立审核/);
  assert.equal(page.pickers().filter(n => n.props.mode === "time").length,2);
  await page.click("取消更正");
  assert.equal(page.pickers().filter(n => n.props.mode === "time").length,0);
});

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
    if (role === "staff") await page.click(roster.students[0].name + " · " + roster.students[0].id.slice(-6));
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
  assert.ok(workbench.button("班级名单"));
  assert.ok(workbench.button("接送核验"));
  assert.equal(workbench.button("登记到校"), undefined);
  const page = await renderStaff("arrivals", session, {});
  assert.match(page.text(), /没有学生名单或到校登记权限/);
  const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  assert.deepEqual(calls, ["/me", "/staff/learning-review?date=" + today, "/me"]);
});
