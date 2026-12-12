import assert from "node:assert/strict";
import { test } from "node:test";
import { menuKey, orderMenu, moveMenu } from "../src/components/staff-menu.ts";
import { loadStaffProgress } from "../src/components/staff-progress.ts";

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
    if (path === "/staff/tasks") return { tasks: [task, { ...task, status: "CHECKED" }] };
    if (path === "/staff/supply-requests")
      return { records: [row], classes: ["模拟一班"], canCreate: true, canReview: false };
    throw new Error();
  }, ["/web/staff/workbench", "/web/staff/supplies", "/web/staff/daily"]);
  assert.equal(paths.length, 3);
  assert.equal(result.length, 3);
  assert.match(result[0].detail, /模拟活动安排/);
  assert.match(result[1].detail, /日常文具包.*2.*草稿/);
  assert.equal(result[1].url, "/pages/staff/supplies/index");
  assert.match(result[2].detail, /暂时无法读取/);
  assert.deepEqual(await loadStaffProgress(() => assert.fail(), []), []);
});
