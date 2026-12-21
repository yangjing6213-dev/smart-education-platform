import assert from "node:assert/strict";
import test from "node:test";

const leaveModule = await import("../src/leave/leave-requests.ts").catch((error) => {
  if (error?.code === "ERR_MODULE_NOT_FOUND") return null;
  throw error;
});

const requestId = "00000000-0000-4000-8000-000000000401";
const studentId = "00000000-0000-4000-8000-000000000402";
const parentRequest = {
  id: requestId,
  student_id: studentId,
  student_display_ref: "模拟学生甲",
  start_date: "2026-10-21",
  end_date: "2026-10-22",
  reason_category: "FAMILY_ARRANGEMENT",
  status: "SUBMITTED",
  version: 1,
  acknowledged: false,
  actions: ["withdraw"],
  updated_at: "2026-10-20T02:00:00.000Z",
};
const staffRequest = {
  ...parentRequest,
  class_ref: "模拟三年级甲班",
  actions: ["confirm", "return"],
};
const parsedParentRequest = {
  id: requestId,
  studentId,
  studentLabel: "模拟学生甲",
  startDate: "2026-10-21",
  endDate: "2026-10-22",
  reasonCategory: "FAMILY_ARRANGEMENT",
  status: "SUBMITTED",
  version: 1,
  acknowledged: false,
  actions: ["withdraw"],
  updatedAt: "2026-10-20T02:00:00.000Z",
};
const parsedStaffRequest = {
  ...parsedParentRequest,
  classLabel: "模拟三年级甲班",
  actions: ["confirm", "return"],
};

test("两端可按原序读取 101 条，跨批次重复和最后一条异常时整批拒绝", async () => {
  for (const [load, template] of [
    [leaveModule.loadParentLeaveRequests, parentRequest],
    [leaveModule.loadStaffLeaveRequests, staffRequest],
  ]) {
    const rows = Array.from({ length: 101 }, (_, i) => ({
      ...template, id: "00000000-0000-4000-8000-" + String(i + 1).padStart(12, "0"),
    }));
    assert.deepEqual((await load(async () => rows)).map(row => row.id), rows.map(row => row.id));
    for (const patch of [{ id: rows[0].id }, { version: 0 }, { unexpected: "模拟字段" }]) {
      await assert.rejects(load(async () => [...rows.slice(0, 100), { ...rows[100], ...patch }]));
    }
  }
});

test("教师第一条也必须是待审核记录", async () => {
  await assert.rejects(leaveModule.loadStaffLeaveRequests(async () => [
    { ...staffRequest, status: "CONFIRMED", actions: [] },
  ]));
});

test("指定时段仅同日成对、顺序正确才可提交，回执日期及时间必须吻合", async () => {
  const fields = { start_time: "11:40", end_time: "13:20" };
  const input = { studentId, startDate: parentRequest.start_date, endDate: parentRequest.start_date,
    startTime: fields.start_time, endTime: fields.end_time, reasonCategory: parentRequest.reason_category };
  const payload = { ...parentRequest, end_date: parentRequest.start_date, ...fields };
  const result = await leaveModule.createParentLeaveRequest(async (_, body) => {
    assert.deepEqual(body, { student_id: studentId, start_date: payload.start_date, end_date: payload.end_date,
      reason_category: payload.reason_category, ...fields });
    return payload;
  }, input);
  assert.equal(result.startTime, fields.start_time);
  const returned = { ...result, actions: ["resubmit"], status:"RETURNED" };
  await leaveModule.runParentLeaveAction(async (_, body) => {
    assert.deepEqual(body, { version:1, start_date: payload.start_date, end_date: payload.end_date,
      reason_category: payload.reason_category, ...fields });
    return { ...payload, version:2 };
  }, returned, "resubmit", input);
  await assert.rejects(leaveModule.createParentLeaveRequest(async () => ({...payload, end_time:"13:21"}), input));
  const teacherView = { ...payload, class_ref:"模拟班", actions:["confirm"] };
  const [review] = await leaveModule.loadStaffLeaveRequests(async () => [teacherView]);
  assert.equal(review.endTime, fields.end_time);
  await assert.rejects(leaveModule.reviewStaffLeaveRequest(async () =>
    ({...teacherView, status:"CONFIRMED", version:2, actions:[], start_time:"11:41"}), review, "confirm"));
  let calls = 0;
  for (const patch of [{ endDate: "2026-10-22" }, { startTime: "8:00" }, { endTime: undefined },
    { endTime:"24:00" }, { startTime:"13:20" }, { startTime:"14:00" }]) {
    await assert.rejects(leaveModule.createParentLeaveRequest(async () => { calls++; }, {...input, ...patch}));
  }
  assert.equal(calls, 0);
  for (const patch of [{end_time:"11:39"}, {start_time: null}, {end_date: "2026-10-22"}]) {
    await assert.rejects(leaveModule.loadParentLeaveRequests(async () => [{...payload, ...patch}]));
    await assert.rejects(leaveModule.loadStaffLeaveRequests(async () => [{...teacherView, ...patch}]));
  }
});

test("时段响应降级后恢复北京时间，旧版退回不重提，正常姓名和结构化字段优先", async () => {
  const encoded = { ...parentRequest, end_date: parentRequest.start_date, status: "RETURNED",
    student_display_ref: "时段假 09:40–11:35 · 模拟学生甲", actions:["withdraw","acknowledge"] };
  const read = async patch => (await leaveModule.loadParentLeaveRequests(async () => [{ ...encoded, ...patch }]))[0];
  const parent = await read({});
  assert.equal(parent.studentLabel, "模拟学生甲");
  assert.equal(parent.startTime, "09:40");
  assert.equal(parent.endTime, "11:35");
  assert.equal(parent.actions.includes("resubmit"), false);
  const [staff] = await leaveModule.loadStaffLeaveRequests(async () =>
    [{ ...encoded, status:"SUBMITTED", class_ref:"模拟班", actions:["confirm"] }]);
  assert.equal(staff.studentLabel, "模拟学生甲");
  assert.equal(leaveModule.leavePeriod(staff), "2026-10-21 09:40 至 11:35（北京时间）");
  const fullDay = await read({ student_display_ref: "时段假 模拟同学" });
  assert.equal(fullDay.studentLabel, "时段假 模拟同学");
  assert.equal(leaveModule.leavePeriod(fullDay), "2026-10-21 全天");
  const typed = await read({ start_time:"12:00", end_time:"15:00" });
  assert.equal(typed.startTime, "12:00");
  assert.equal(typed.studentLabel, encoded.student_display_ref);
  for (const student_display_ref of ["时段假 25:00–26:30 · 模拟甲", "时段假 09:30–09:29 · 模拟甲",
    "时段假 09:40–11:35 · " + studentId, "时段假 09:40– · 模拟甲"])
    await assert.rejects(read({ student_display_ref }));
  await assert.rejects(read({ end_date: "2026-10-22" }));
});

test("parent leave list uses the authenticated route and parses only the safe projection", async () => {
  assert.ok(leaveModule?.loadParentLeaveRequests, "parent leave reader must exist");
  const calls = [];

  const result = await leaveModule.loadParentLeaveRequests(async (path) => {
    calls.push(path);
    return [parentRequest];
  });

  assert.deepEqual(calls, ["/parent/leave-requests"]);
  assert.deepEqual(result, [parsedParentRequest]);
  assert.doesNotMatch(JSON.stringify(result), /phone|address|medical|internalNote/u);
});

test("parent create submits only the selected approved student and fixed request fields", async () => {
  assert.ok(leaveModule?.createParentLeaveRequest, "parent leave submitter must exist");
  const calls = [];

  const result = await leaveModule.createParentLeaveRequest(
    async (path, body) => {
      calls.push({ path, body });
      return parentRequest;
    },
    {
      studentId,
      startDate: "2026-10-21",
      endDate: "2026-10-22",
      reasonCategory: "FAMILY_ARRANGEMENT",
    },
  );

  assert.deepEqual(calls, [
    {
      path: "/parent/leave-requests",
      body: {
        student_id: studentId,
        start_date: "2026-10-21",
        end_date: "2026-10-22",
        reason_category: "FAMILY_ARRANGEMENT",
      },
    },
  ]);
  assert.deepEqual(result, parsedParentRequest);
});

test("a response for a different student or request cannot confirm the current operation", async () => {
  await assert.rejects(leaveModule.createParentLeaveRequest(
    async () => ({ ...parentRequest, student_id: requestId }), parsedParentRequest), /核对/);
  await assert.rejects(leaveModule.runParentLeaveAction(
    async () => ({ ...parentRequest, id: studentId, status: "WITHDRAWN" }), parsedParentRequest, "withdraw"), /核对/);
  await assert.rejects(leaveModule.reviewStaffLeaveRequest(
    async () => ({ ...staffRequest, id: studentId, status: "CONFIRMED", actions: [] }), parsedStaffRequest, "confirm"), /核对/);
});

test("parent create rejects invalid date ranges and unsupported free-form categories before sending", async () => {
  assert.ok(leaveModule?.createParentLeaveRequest, "parent leave submitter must exist");
  let calls = 0;
  const post = async () => {
    calls += 1;
    return parentRequest;
  };

  await assert.rejects(
    leaveModule.createParentLeaveRequest(post, {
      studentId,
      startDate: "2026-10-23",
      endDate: "2026-10-22",
      reasonCategory: "FAMILY_ARRANGEMENT",
    }),
    /日期/u,
  );
  await assert.rejects(
    leaveModule.createParentLeaveRequest(post, {
      studentId,
      startDate: "2026-10-21",
      endDate: "2026-10-22",
      reasonCategory: "HEALTH_DETAILS",
    }),
    /原因/u,
  );
  assert.equal(calls, 0);
});

test("parent can use only the action in the latest server projection with its version", async () => {
  assert.ok(leaveModule?.runParentLeaveAction, "parent leave action runner must exist");
  const calls = [];

  await leaveModule.runParentLeaveAction(
    async (path, body) => {
      calls.push({ path, body });
      return { ...parentRequest, status: "WITHDRAWN", actions: [], version: 2 };
    },
    parsedParentRequest,
    "withdraw",
  );

  assert.deepEqual(calls, [
    { path: `/parent/leave-requests/${requestId}/withdraw`, body: { version: 1 } },
  ]);
  await assert.rejects(
    leaveModule.runParentLeaveAction(async () => parentRequest, parentRequest, "acknowledge"),
    /没有此操作/u,
  );
});

test("staff queue uses the scoped server route and rejects unknown projection fields", async () => {
  assert.ok(leaveModule?.loadStaffLeaveRequests, "staff leave reader must exist");
  const calls = [];

  const result = await leaveModule.loadStaffLeaveRequests(async (path) => {
    calls.push(path);
    return [staffRequest];
  });

  assert.deepEqual(calls, ["/staff/leave-requests"]);
  assert.deepEqual(result, [parsedStaffRequest]);
  await assert.rejects(
    leaveModule.loadStaffLeaveRequests(async () => [{ ...staffRequest, guardianPhone: "not-real" }]),
    /格式/u,
  );
});

test("staff review submits only a server-allowed decision and current version", async () => {
  assert.ok(leaveModule?.reviewStaffLeaveRequest, "staff leave reviewer must exist");
  const calls = [];

  await leaveModule.reviewStaffLeaveRequest(
    async (path, body) => {
      calls.push({ path, body });
      return { ...staffRequest, status: "CONFIRMED", version: 2, actions: [] };
    },
    parsedStaffRequest,
    "confirm",
  );

  assert.deepEqual(calls, [
    {
      path: `/staff/leave-requests/${requestId}/review`,
      body: { version: 1, action: "confirm" },
    },
  ]);
  await assert.rejects(
    leaveModule.reviewStaffLeaveRequest(async () => staffRequest, staffRequest, "withdraw"),
    /没有此审核操作/u,
  );
});

test("事由由已授权家长提交，老师可以阅读；超长、非法内容禁止发送或展示",async()=>{
  const reasonNote="模拟家庭安排";
  const saved=await leaveModule.createParentLeaveRequest(async(_,body)=>{
    assert.equal(body.reason_note,reasonNote);
    return {...parentRequest,reason_note:reasonNote};
  },{...parsedParentRequest,reasonNote:"  "+reasonNote+" "});
  assert.equal(saved.reasonNote,reasonNote);
  const [staff]=await leaveModule.loadStaffLeaveRequests(async()=>[{...staffRequest,reason_note:reasonNote}]);
  assert.equal(staff.reasonNote,reasonNote);
  let calls=0;
  for(const value of ["文".repeat(201),"模拟\0数据",{}]){
    await assert.rejects(leaveModule.createParentLeaveRequest(async()=>{calls++}, {...parsedParentRequest,reasonNote:value}));
    await assert.rejects(leaveModule.loadStaffLeaveRequests(async()=>[{...staffRequest,reason_note:value}]));
  }
  assert.equal(calls,0);
});
