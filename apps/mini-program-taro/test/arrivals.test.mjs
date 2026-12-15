import assert from "node:assert/strict";
import { test } from "node:test";
import { canArrive, canWithdraw, writeArrivals, requestTimeCorrection } from "../src/directory/arrivals.ts";

const day = "2026-12-13";
const current = () => ({ day, time: "08:30" });
const student = (id) => ({ id, name: "模拟学生" + id, class_ref: "模拟班", attendance_status: "NORMAL", record_status: "ACTIVE" });
const record = (id, arrived = false) => ({
  student_id: id, id: "item-" + id, class_ref: "模拟班", student_display_ref: "模拟学生",
  service_date: day, version: arrived ? 5 : 4, corrected: false,
  correction_status: null, status: arrived ? "ARRIVED" : "NOT_ARRIVED",
  arrival_time: arrived ? "08:30" : null, departure_time: null, actions: arrived ? ["depart"] : ["arrive"],
});
const write = (students, rows, post, action = "arrive", clock = current) =>
  writeArrivals({ students, rows, day, action, clock, post, authorized: () => true });

test("仅原班授权的现有记录能申请时间更正，无更改、无权限、重复审核或无效时序均不写入", async () => {
  const row = { ...record("a",true), status:"DEPARTED", departure_time:"08:28", arrival_time:"07:40", actions:["correct"] };
  const calls = [];
  const post = async (url, body) => { calls.push({url,body}); return {...row, version:6, correction_status:"PENDING", actions:[]}; };
  const correct = (r, start="07:42", end="08:29") => requestTimeCorrection(post, student("a"), r, start, end, current());
  for (const denied of [{...row,actions:[]}, {...row, class_ref:"他班"}, {...row, correction_status:"PENDING"},
    {...row, service_date:"2026-12-12"}]) await assert.rejects(correct(denied));
  for (const [a,b] of [["07:40","08:28"],["25:20","25:31"],["08:20","08:10"],["08:20","08:31"]])
    await assert.rejects(correct(row,a,b));
  assert.equal(calls.length,0);
  await correct(row);
  assert.deepEqual(calls, [{url:"/staff/attendance-records/item-a/correction",body:{
    version:5, reason:"TIME_ENTRY_ERROR", proposed:{status:"DEPARTED", arrival_time:"07:42", departure_time:"08:29"},
  }}]);
  await assert.rejects(requestTimeCorrection(async () => ({ ...row, version:6, correction_status:"APPROVED" }),
    student("a"), row, "07:42", "08:29", current()));
});

test("只允许在读、未请假、未到校及有权登记的学生，禁止更正待审和错误日期", () => {
  const s = student("a"), r = record("a");
  assert.ok(canArrive(s, undefined, day));
  assert.ok(canArrive(s, r, day));
  assert.ok(!canArrive({ ...s, record_status: "ARCHIVED" }, undefined, day));
  assert.ok(!canArrive({ ...s, attendance_status: "LEAVE" }, undefined, day));
  for (const invalid of [record("b"), record("a", true), { ...r, class_ref: "模拟另一班" }, { ...r, service_date: "2026-12-12" }, { ...r, actions: [] }, { ...r, correction_status: "PENDING" }])
    assert.ok(!canArrive(s, invalid, day));
});

test("批量登记逐人核验，可部分失败，不重复提交，不跟随被篡改的创建回执", async () => {
  const calls = [];
  const result = await write(["a", "a", "b", "c", "d"].map(student), [record("a"), record("b"), record("d", true)], async (url, body) => {
    calls.push([url, body]);
    if (url.endsWith("/item-b/arrive")) throw { statusCode: 409 };
    if (url === "/staff/attendance-records") return record("x");
    return record("a", true);
  });
  assert.equal(result.saved, 1);
  assert.deepEqual(result.failed, ["模拟学生b", "模拟学生c", "模拟学生d"]);
  assert.equal(calls.length, 3);
  assert.deepEqual(calls[0], ["/staff/attendance-records/item-a/arrive", { version: 4, time: "08:30" }]);
  assert.deepEqual(calls[2][1], { student_id: "c", service_date: day });
});

test("已离校和待更正不能撤回，当天已到校按版本撤回", async () => {
  const s = student("a"), r = record("a", true);
  for (const invalid of [{ ...r, status: "DEPARTED" }, { ...r, class_ref: "模拟另一班" }, { ...r, correction_status: "APPROVED" }, { ...r, correction_status: "RETURNED" }, { ...r, actions: [] }, { ...r, correction_status: "PENDING" }])
    assert.ok(!canWithdraw(s, invalid, day));
  let args;
  const result = await write([s], [r], async (...call) => { args = call; return { ...record("a"), version: 6 }; }, "withdraw");
  assert.equal(result.saved, 1);
  assert.deepEqual(args, ["/staff/attendance-records/item-a/withdraw", { version: 5 }]);
});

test("跨日、页面失效、权限失效后终止后续写入", async () => {
  let calls = 0;
  const post = async () => { calls++; throw { statusCode: 403 }; };
  await assert.rejects(write([student("a")], [], post, "arrive", () => ({ day: "2026-12-14", time: "00:01" })));
  await assert.rejects(writeArrivals({ students: [student("a")], rows: [], day, action: "arrive", clock: current, post, authorized: () => false }));
  assert.equal(calls, 0);
  await assert.rejects(write([student("a"), student("b")], [], post));
  assert.equal(calls, 1);
});

test("已有登记改班或创建回执班级不符时，不写入下一步", async () => {
  const different = { ...record("a"), class_ref: "模拟另一班" };
  const writes = [];
  for (const rows of [[different], []]) {
    const result = await write([student("a")], rows, async path => { writes.push(path); return different; });
    assert.deepEqual(result, { saved: 0, failed: ["模拟学生a"] });
  }
  assert.deepEqual(writes, ["/staff/attendance-records"]);
});

test("登记和撤回成功回执必须同时满足班级不变、版本递增、状态符合操作", async () => {
  for (const action of ["arrive", "withdraw"]) {
    const before = record("a", action === "withdraw");
    const after = { ...record("a", action === "arrive"), version: before.version + 1 };
    for (const invalid of [before, { ...after, class_ref: "模拟另一班" }, { ...after, version: before.version }, { ...after, version: 1 }]) {
      const result = await write([student("a")], [before], async () => invalid, action);
      assert.deepEqual(result, { saved: 0, failed: ["模拟学生a"] });
    }
  }
});
