import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setImmediate as tick } from "node:timers/promises";
import test from "node:test";
import { familyAttendance } from "../src/components/family-today.ts";
import { loadStaffProgress } from "../src/components/staff-progress.ts";

const day = "2026-12-13";
const arrived = { id:"synthetic-row", service_date:day, status:"ARRIVED",
  arrival_time:"16:01", departure_time:null, corrected:false, confirmed_leave:false };
const source = path => readFileSync(new URL("../src/" + path, import.meta.url), "utf8");

test("家长今日到校记录按有效服务日期汇总，跨孩子、休假或未到校不得冒充已到校", () => {
  const rows = [
    arrived, { ...arrived, id:"left", status:"DEPARTED", departure_time:"17:00" },
    { ...arrived, id:"on-leave", status:"NOT_ARRIVED", arrival_time:null, confirmed_leave:true },
    { ...arrived, id:"yesterday", service_date:"2026-12-12" },
  ];
  assert.equal(familyAttendance(rows, day), "到校 2 人次 · 离园 1 人次");
  assert.equal(familyAttendance(rows.slice(2), day), "暂无到校记录");
  assert.throws(() => familyAttendance([arrived,arrived], day));
  assert.throws(() => familyAttendance([{ ...arrived, status:"invalid" }], day));
  assert.throws(() => familyAttendance([{ ...arrived, arrival_time:"25:08" }], day));
});

test("物资接口缓慢或失败时先显示已返回的老师任务，单独重试失败项", async () => {
  const sections = new Map(), paths = [];
  let reject;
  const pending = new Promise((_, no) => { reject = no; });
  const get = async path => {
    paths.push(path);
    if (path === "/staff/supply-requests?format=supply-v3") return pending;
    if (path === "/staff/tasks") return { tasks:[{ title:"模拟任务", targetLabel:"模拟班级", status:"ASSIGNED", dueDate:day }] };
    assert.fail(path);
  };
  const result = loadStaffProgress(get, ["/web/staff/workbench","/web/staff/supplies"], (key,items)=>sections.set(key,items));
  await tick();
  assert.equal(sections.get("workbench")[0].title,"模拟任务 · 待领取");
  assert.equal(sections.has("supplies"), false);
  reject(new Error("synthetic outage"));
  await result;
  const item = sections.get("supplies")[0];
  assert.equal(item.retry,"supplies");
  await loadStaffProgress(get, ["/web/staff/"+item.retry]);
  assert.deepEqual(paths, ["/staff/tasks", "/staff/supply-requests?format=supply-v3", "/staff/supply-requests?format=supply-v3"]);
});

test("家长和老师首页仅显示机构品牌与日期，管理端和登录页插图仍受品牌开关保护", () => {
  const css = source("app.css");
  assert.match(css, /font-family: "Microsoft YaHei", "微软雅黑"/);
  assert.doesNotMatch(css, /OPPO/);
  for (const path of ["pages/parent/home/index.tsx","pages/staff/workbench/index.tsx","community/panel.tsx"]) {
    const page = source(path);
    if (path === "community/panel.tsx") {
      assert.match(page, /brand\??\.original && <Image/);
      assert.match(page, /className="mini-dock"/);
    } else {
      assert.match(page, /src=\{\w+\.brand\.logo\}/);
      assert.match(page, /beijingDayLabel\(/);
      assert.doesNotMatch(page, /mini-dock|parent-scene|staff-scene|tongxin-(bye|welcome)\.png/);
    }
  }
  assert.match(source("pages/auth/login/index.tsx"), /brand\.original && <Image/);
  assert.match(source("pages/visitor/home/index.tsx"), /withPublicOrganization\(VisitorHome, "home"\)/);
  assert.match(source("pages/visitor/home/index.css"), /day-school[^}]+data:image\/svg/);
});
