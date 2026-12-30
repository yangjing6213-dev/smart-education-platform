import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { mountChildMonthlyPage } from "./helpers/child-monthly-page-harness.mjs";

const appConfig = await readFile(new URL("../src/app.config.ts", import.meta.url), "utf8");
const staffWorkbench = await readFile(
  new URL("../src/components/staff-menu.ts", import.meta.url),
  "utf8",
);
const parentHome = await readFile(new URL("../src/pages/parent/home/index.tsx", import.meta.url), "utf8");
const reportId = "00000000-0000-4000-8000-000000000354";
const studentId = "00000000-0000-4000-8000-000000000353";
const relationshipId = "00000000-0000-4000-8000-000000000352";
const secondStudentId = "00000000-0000-4000-8000-000000000356";
const secondRelationshipId = "00000000-0000-4000-8000-000000000355";
const secondReportId = "00000000-0000-4000-8000-000000000358";
const supplements = {
  learningParticipation: "PROGRESSING",
  dailyHabits: "KEEP_WATCHING",
  activityParticipation: "FOLLOW_UP",
  familySchoolCollaboration: "PROGRESSING",
};
const counts = { GROWTH_RECORD: 3, ATTENDANCE_OVERVIEW: 18 };
const staffDraft = {
  id: reportId,
  studentId,
  studentLabel: "合成学生-0353",
  classRef: "合成三年级甲班",
  month: "2026-10",
  status: "DRAFT",
  version: 1,
  sourceVersion: 1,
  publicationVersion: 0,
  supplements,
  sourceCounts: counts,
  actions: ["edit", "submit"],
};

test("没有成长或考勤来源的孩子月报显示说明并禁止提交，不发送写请求", async () => {
  const page = await mountChildMonthlyPage("staff", {
    get: async () => ({
      students: [{ id: studentId, displayRef: "合成学生-0353", classRef: "合成三年级甲班" }],
      records: [{ ...staffDraft, sourceCounts: { GROWTH_RECORD: 0, ATTENDANCE_OVERVIEW: 0 } }],
    }),
  });
  assert.equal(page.button("提交负责人审核").props.disabled, true);
  assert.match(page.text(), /暂无已发布成长记录或已确认考勤/u);
  assert.equal(page.calls.filter((call) => call[0] === "POST").length, 0);
});

test("两个月报页面已注册，员工工作台与家长首页提供入口", () => {
  assert.match(appConfig, /pages\/staff\/child-monthly\/index/u);
  assert.match(appConfig, /pages\/parent\/child-monthly\/index/u);
  assert.match(staffWorkbench, /pages\/staff\/child-monthly\/index/u);
  assert.match(staffWorkbench, /孩子个人月报/u);
  assert.match(parentHome, /pages\/parent\/child-monthly\/index/u);
  assert.match(parentHome, /孩子月报/u);
});

test("B09 手机仍在十二月时，孩子月报按北京时间跨年，手动选择的月份仍可保存", async (t) => {
  const previousZone = process.env.TZ;
  process.env.TZ = "UTC";
  t.after(() => {
    if (previousZone === undefined) delete process.env.TZ;
    else process.env.TZ = previousZone;
  });
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-31T15:59:59Z") });
  const open = () => mountChildMonthlyPage("staff", {
    get: async () => ({
      students: [{ id: studentId, displayRef: "模拟学生", classRef: "模拟班级" }],
      records: [],
    }),
    post: async (_path, body) => ({ ...staffDraft, month: body.month, supplements: body.supplements }),
  });
  const month = (page) => page.nodes().find(
    (node) => node.props["data-child-monthly-field"] === "month",
  ).props.value;
  assert.equal(month(await open()), "2026-12");
  t.mock.timers.tick(1000);
  const page = await open();
  assert.equal(month(page), "2027-01");
  await page.choose("student", 0);
  await page.choose("month", "2026-11");
  await page.click("保存月报草稿");
  assert.equal(page.calls.find(([method]) => method === "POST")[2].month, "2026-11");
});

test("员工页可保存草稿、修改记录并按服务端动作提交审核", async () => {
  let record = null;
  const page = await mountChildMonthlyPage("staff", {
    get: async (path) => {
      assert.equal(path, "/staff/child-monthly-reports");
      return {
        students: [{ id: studentId, displayRef: "合成学生-0353", classRef: "合成三年级甲班" }],
        records: record ? [record] : [],
      };
    },
    post: async (path, body) => {
      if (path.endsWith("/submit")) {
        assert.deepEqual(body, { version: 2 });
        record = { ...staffDraft, status: "SUBMITTED", version: 3, actions: [] };
      } else {
        record = { ...staffDraft, studentId: body.studentId, month: body.month, supplements: body.supplements, status: "DRAFT", version: 1 };
      }
      return record;
    },
    patch: async (path, body) => {
      assert.equal(path, `/staff/child-monthly-reports/${reportId}`);
      assert.equal(body.version, 1);
      assert.equal(body.supplements.dailyHabits, "FOLLOW_UP");
      record = { ...record, supplements: body.supplements, version: 2 };
      return record;
    },
  });
  assert.match(page.text(), /孩子月度报告/u);
  await page.choose("student", 0);
  await page.choose("month", "2026-09");
  await page.choose("learningParticipation", 1);
  await page.click("保存月报草稿");
  assert.match(page.text(), /草稿已保存/u);
  const createCall = page.calls.find((call) => call[0] === "POST" && call[1] === "/staff/child-monthly-reports");
  assert.equal(createCall[2].month, "2026-09");
  assert.equal(createCall[2].supplements.learningParticipation, "PROGRESSING");
  await page.click("修改草稿");
  await page.choose("dailyHabits", 2);
  await page.click("保存修改");
  const editCall = page.calls.find((call) => call[0] === "PATCH");
  assert.equal(editCall[2].version, 1);
  assert.equal(editCall[2].supplements.dailyHabits, "FOLLOW_UP");
  await page.click("提交负责人审核");
  assert.match(page.text(), /已提交负责人审核/u);
  assert.equal(page.calls.filter((call) => call[0] === "POST" && call[1].endsWith("/submit")).length, 1);
  assert.doesNotMatch(page.text(), /审核通过|发布月报/u);
});

test("员工页遇到版本冲突只刷新记录，不自动重复提交", async () => {
  let submitCalls = 0;
  let record = staffDraft;
  const page = await mountChildMonthlyPage("staff", {
    get: async () => ({
      students: [{ id: studentId, displayRef: "合成学生-0353", classRef: "合成三年级甲班" }],
      records: [record],
    }),
    post: async (path) => {
      if (path.endsWith("/submit")) {
        submitCalls += 1;
        throw Object.assign(new Error("conflict"), { statusCode: 409 });
      }
      return record;
    },
  });
  await page.click("提交负责人审核");
  assert.equal(submitCalls, 1);
  assert.match(page.text(), /已重新读取，请重新核对/u);
  assert.equal(page.calls.filter((call) => call[0] === "GET" && call[1] === "/staff/child-monthly-reports").length, 2);
});

test("家长页只显示本人有效关系返回的已发布摘要，确认后重新读取并隐藏确认按钮", async () => {
  const acknowledged = new Set();
  const page = await mountChildMonthlyPage("parent", {
    get: async (path) => {
      if (path === "/guardian-relationships?include=display")
        return [
          {
            id: relationshipId,
            student_id: studentId,
            relationship: "GUARDIAN",
            status: "ACTIVE",
            source_application_id: "00000000-0000-4000-8000-000000000357",
            version: 2,
            approved_at: "2026-10-01T00:00:00.000Z",
          },
          {
            id: secondRelationshipId,
            student_id: secondStudentId,
            relationship: "GUARDIAN",
            status: "ACTIVE",
            source_application_id: "00000000-0000-4000-8000-000000000359",
            version: 3,
            approved_at: "2026-09-01T00:00:00.000Z",
          },
        ];
      if (path === `/parent/relationships/${relationshipId}/monthly-reports`)
        return { records: [{
          id: reportId,
          studentId,
          studentLabel: "合成学生-0353",
          month: "2026-10",
          publicationVersion: 4,
          relationshipVersion: 2,
          supplements,
          sourceCounts: counts,
          acknowledged: acknowledged.has(reportId),
        }] };
      return { records: [{
        id: secondReportId,
        studentId: secondStudentId,
        studentLabel: "合成学生-0356",
        month: "2026-09",
        publicationVersion: 5,
        relationshipVersion: 3,
        supplements,
        sourceCounts: counts,
        acknowledged: acknowledged.has(secondReportId),
      }] };
    },
    post: async (path, body) => {
      assert.equal(path, `/parent/relationships/${secondRelationshipId}/monthly-reports/${secondReportId}/ack`);
      assert.deepEqual(body, { publicationVersion: 5, relationshipVersion: 3 });
      acknowledged.add(secondReportId);
      return { acknowledged: true };
    },
  });
  assert.match(page.text(), /2026-10/u);
  assert.match(page.text(), /合成学生-0353/u);
  assert.doesNotMatch(page.text(), /合成三年级甲班/u);
  await page.choose("student", 1);
  assert.match(page.text(), /合成学生-0356/u);
  assert.doesNotMatch(page.text(), /合成学生-0353/u);
  await page.click("确认已阅读");
  assert.match(page.text(), /已确认/u);
  assert.equal(page.button("确认已阅读"), undefined);
});

test("错误角色不会看到月报数据并返回登录页", async () => {
  const page = await mountChildMonthlyPage("staff", {
    snapshot: { status: "READY", roles: ["PARENT"], canReadMonthlyFeedback: false },
  });
  assert.deepEqual(page.routes, ["/pages/auth/login/index"]);
  assert.doesNotMatch(page.text(), /合成学生/u);
});


test("未分配班级时解释范围拒绝、不要求重新登录并可刷新恢复", async () => {
 const campus="00000000-0000-4000-8000-000000000811",tenant="00000000-0000-4000-8000-000000000812";
 const me={actor_id:"00000000-0000-4000-8000-000000000813",display_name:"虚构老师",features:{campus_directory:true},memberships:[{tenant_id:tenant,campus_ids:[campus],status:"ACTIVE",capabilities:["care:write","feedback:read"]}]};
 let refused=true;
 const page=await mountChildMonthlyPage("staff", {
  get:async path=>{
   if(path==="/me")return me;
   if(path==="/staff/directory")return {campus:{id:campus,tenant_id:tenant},classes:[]};
   if(refused)throw Object.assign(new Error("scope"),{statusCode:403});
   return {records:[],students:[]};
  }
 });
 assert.match(page.text(),/当前校区尚未分配负责班级，请联系校区管理员。/u);
 assert.doesNotMatch(page.text(),/重新登录/u); assert.deepEqual(page.routes,[]);
 assert.ok(page.calls.every(call=>call[0]==="GET"));
 refused=false; await page.click("重新读取"); assert.doesNotMatch(page.text(),/尚未分配负责班级/u);
});


test("401仍沿用登录失效流程，不被班级诊断覆盖", async () => {
 const session={snapshot:{status:"READY",roles:["STAFF"],canReadMonthlyFeedback:true},async restore(){return this.snapshot;}};
 const page=await mountChildMonthlyPage("staff", { session,get:async()=>{
  session.snapshot={status:"ANONYMOUS",roles:[],canReadMonthlyFeedback:false};
  throw Object.assign(new Error("expired"),{statusCode:401});
 }});
 assert.deepEqual(page.routes,["/pages/auth/login/index"]);
 assert.doesNotMatch(page.text(),/尚未分配负责班级/u);
});

test("individual reports accept excellent in all fields and preserve feedback",async()=>{
  let record;
  const page = await mountChildMonthlyPage("staff", {
    get: async () => ({students:[{id:studentId,displayRef:"合成学生",classRef:"合成班级"}],records:record?[record]:[]}),
    post: async (_path,body) => record = {...staffDraft,month:body.month,supplements:body.supplements},
  });
  await page.choose("student",0);
  await page.choose("month","2026-10");
  for(const key of Object.keys(supplements)) await page.choose(key,3);
  const note="模拟阅读习惯保持良好";
  page.nodes().find(node=>node.type==="Textarea").props.onInput({detail:{value:note}});
  await page.click("保存月报草稿");
  for(const key of Object.keys(supplements)) assert.equal(record.supplements[key],"EXCELLENT");
  assert.equal(record.supplements.reportNote,note);
  assert.match(page.text(),/学园反馈：模拟阅读习惯保持良好/u);
});

test("没有发布月报时仍可选中已绑定孩子，显示姓名及班级", async () => {
  const page=await mountChildMonthlyPage("parent",{
    get: async path => {
      if(path==="/guardian-relationships?include=display")return [{
        id:relationshipId,student_id:studentId,relationship:"GUARDIAN",status:"ACTIVE",
        student_display_ref:"模拟学生甲",class_ref:"虚构一班",version:1,
        source_application_id:"00000000-0000-4000-8000-000000000357",approved_at:"2026-10-01T00:00:00.000Z"
      }];
      assert.equal(path,"/parent/relationships/"+relationshipId+"/monthly-reports");
      return {records:[]};
    },
  });
  assert.match(page.text(),/模拟学生甲 · 虚构一班/u);
  assert.match(page.text(),/暂无已发布月报/u);
  assert.doesNotMatch(page.text(),/孩子 1|自定义选项|未绑定/u);
});
