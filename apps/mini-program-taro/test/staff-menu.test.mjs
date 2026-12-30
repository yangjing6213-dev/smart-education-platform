import assert from "node:assert/strict";
import { test } from "node:test";
import { menuKey, orderMenu, moveMenu, staffEntries } from "../src/components/staff-menu.ts";
import { loadStaffProgress } from "../src/components/staff-progress.ts";

test("老师将旧菜单的学习入口换成我的账号，原排序继续有效", () => {
  const account = "/pages/account/index";
  const saved = ["/pages/staff/learning/index", "/pages/staff/students/index", account];
  for (const services of [["/web/staff/care", "/web/staff/students"], ["/web/staff/students"]]) {
    const entries = staffEntries(services, false, false, false);
    assert.deepEqual(entries.slice(-2), [[account, "我的账号"], ["/pages/usage-guide/index", "使用指导"]]);
    const ordered = orderMenu(entries, saved);
    assert.deepEqual(ordered.map(([url]) => url), [account, saved[1],
      ...(services.includes("/web/staff/care") ? ["/pages/staff/care-record/index"] : []), "/pages/usage-guide/index"]);
  }
});

test("菜单顺序仅适用于当前教师与机构，忽略无权限、重复和伪造路径", () => {
  const key = menuKey("mock-teacher", "mock-org");
  assert.notEqual(key, menuKey("mock-teacher", "mock-org2"));
  assert.notEqual(key, menuKey("mock-teacher2", "mock-org"));
  assert.doesNotMatch(key, /mock/u);
  const entries = [["a", "甲"], ["b", "乙"], ["c", "丙"]];
  const reordered = orderMenu(entries, ["b", "b", "untrusted"]);
  assert.deepEqual(reordered, [entries[1], entries[0], entries[2]]);
  assert.deepEqual(orderMenu(entries, { a: "untrusted" }), entries);
  assert.deepEqual(moveMenu(reordered, "b", "c"), ["a", "c", "b"]);
  assert.deepEqual(moveMenu(reordered, "c", "b"), ["c", "b", "a"]);
  assert.deepEqual(moveMenu(reordered, "unauthorized", "b"), ["b", "a", "c"]);
});

test("获准老师待办只展示联系和摘要的计数，旧数据兼容，弱网单独重试", async () => {
  const row = {
    studentId: "00000000-0000-4000-8000-000000000001", studentLabel: "模拟学生", classRef: "模拟班",
    usedMinutes: 12, sessionCount: 2, completedSessions: 2, attentionCount: 0, activeSessions: 0,
    knowledgePoints: [], contactRequestedAt: "2026-12-14T10:00:00.000Z", publishedAt: null,
    canPublish: true, sourceFingerprint: "b".repeat(64),
  };
  const load = students => loadStaffProgress(async path => {
    const date = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
    assert.equal(path, "/staff/learning-review?date=" + date);
    return { date, assigned: true, students };
  }, ["/web/staff/care"]);
  const [task] = await load([{ ...row, contactQueue: { pending: 2, guardianOrder: 1 } }]);
  assert.equal(task.url, "/pages/staff/learning/index");
  assert.match(task.detail, /待联系 2 条.*待复核 1 份/);
  assert.doesNotMatch(JSON.stringify(task), /模拟|00000000|fingerprint/i);
  assert.match((await load([row]))[0].detail, /待联系 1 条/);
  assert.deepEqual(await load([]), []);
  assert.equal((await load([{ ...row, privateNotes: "不可见" }]))[0].retry, "care");
});

test("工作进度只读取获准的服务，保留真实物资申请和任务说明，不展示已关闭任务", async () => {
  const paths = [];
  const row = {
    id: "a1652000-0000-4000-8000-000000000001", classRef: "模拟一班", catalog: "STATIONERY_SET",
    quantity: 2, purpose: "CLASS_ACTIVITY", version: 1, status: "DRAFT", authorLabel: "模拟老师",
    reviewerLabel: null, claimerLabel: null, createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
  };
  const task = { title: "完成活动准备", status: "ASSIGNED", dueDate: "2026-12-20", instructions: "模拟活动安排", targetLabel: "模拟一班" };
  const result = await loadStaffProgress(async path => {
    paths.push(path);
    if (path === "/staff/tasks") return { tasks: [task, ...["COMPLETED", "CHECKED", "CANCELLED"].map(status => ({ ...task, status }))] };
    if (path === "/staff/supply-requests?format=supply-v3")
      return { records: [row, { ...row, id: "a1652000-0000-4000-8000-000000000002", status: "OUT_OF_STOCK", reviewerLabel: "模拟管理员" }], classes: ["模拟一班"], canCreate: true, canReview: false };
    throw new Error();
  }, ["/web/staff/workbench", "/web/staff/supplies", "/web/staff/daily"]);
  assert.equal(paths.length, 3);
  assert.equal(result.length, 3);
  assert.match(result[0].detail, /模拟活动安排/);
  assert.equal(result[1].title, "物资申请 · 1 笔");
  assert.doesNotMatch(result[1].detail, /审核未通过/);
  assert.match(result[1].detail, /日常文具包.*2.*草稿/);
  assert.equal(result[1].url, "/pages/staff/supplies/index");
  assert.match(result[2].detail, /暂时无法读取/);
  assert.deepEqual(await loadStaffProgress(() => assert.fail(), []), []);
});

test("家长固定入口按人、按机构、按角色分开，默认四个任务可达", async () => {
  const { familyOrder, familyMenuKey } = await import("../src/components/staff-menu.ts");
  const { readFileSync } = await import("node:fs");
  const parentEntries = [...readFileSync(new URL("../src/pages/parent/home/index.tsx",import.meta.url),"utf8").matchAll(/\["([^"]+)", "(\/[^"]+)"\]/g)].map(([,name,path])=>[name,path]);
  assert.equal(parentEntries.length,12);
  const labels = rows => rows.map(([,title]) => title);
  assert.deepEqual(labels(familyOrder(parentEntries,null)).slice(0,4), ["学园消息","课后作业","接送授权","请假申请"]);
  const path = parentEntries.at(-1)[1];
  const fixed = familyOrder(parentEntries,[path, path, "/pages/admin/index"]);
  assert.equal(fixed.length, parentEntries.length);
  assert.equal(fixed[0][0], path);
  const key = familyMenuKey("actor","org");
  assert.notEqual(key,menuKey("actor","org"));
  assert.notEqual(key,familyMenuKey("actor2","org"));
  assert.notEqual(key,familyMenuKey("actor","org2"));
  assert.doesNotMatch(key,/actor|org/);
});
