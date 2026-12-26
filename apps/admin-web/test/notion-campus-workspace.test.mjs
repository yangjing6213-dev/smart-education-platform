import assert from "node:assert/strict";
import test from "node:test";
import { ADMIN_NAV_GROUPS, ADMIN_ROUTES } from "../src/app/admin-routes.ts";

const label = (path) => ADMIN_ROUTES.find((row) => row.href === path)?.label;

test("daily operations starts with the workbench and campus overview and contains account management", () => {
  const operations = ADMIN_NAV_GROUPS.find((g) => g.id === "operations");
  assert.deepEqual(operations.hrefs.slice(0, 2), ["/admin/workbench", "/admin/institution"]);
  assert.ok(operations.hrefs.includes("/admin/accounts"));
  assert.equal(label("/admin/institution"), "校区概览");
  assert.equal(label("/admin/campus-people"), "校区名单");
});

test("teachers, files and publication shortcuts converge on their existing canonical management pages", () => {
  const menu = ADMIN_NAV_GROUPS.flatMap((g) => g.hrefs);
  for (const retired of ["/admin/staff", "/admin/files", "/admin/activities", "/admin/publishing", "/admin/staff-operations", "/admin/consent-review", "/admin/privacy-requests", "/admin/learning", "/admin/learning-safety", "/admin/health-incident-review"]) {
    assert.ok(!menu.includes(retired), retired);
  }
  assert.equal(label("/admin/resources"), "校区资源");
  assert.equal(label("/admin/home-content"), "首页展示");
  assert.equal(ADMIN_NAV_GROUPS.find((g) => g.id === "approvals").label, "审核管理");
  const internal = ADMIN_NAV_GROUPS.find((g) => g.id === "accounts-security");
  assert.equal(internal.label, "内部管理");
  assert.ok(!internal.hrefs.includes("/admin/guides"));
  assert.ok(ADMIN_NAV_GROUPS.find(g => g.id === "operations").hrefs.includes("/admin/guides"));
  assert.equal(label("/admin/guides"), "教师培训指南");
});

test("account edits without class choices preserve an explicit omission for the service", async () => {
  const { parseManagedAccountEditInput } = await import("../../../packages/contracts/src/managed-account-edit.ts");
  const base = { display_name: "模拟老师", campus_id: "00000000-0000-4000-8000-000000000002", revision: "1".repeat(64) };
  assert.deepEqual(parseManagedAccountEditInput(base), base);
  assert.deepEqual(parseManagedAccountEditInput({ ...base, class_refs: [] }), { ...base, class_refs: [] });
  assert.equal(parseManagedAccountEditInput({ ...base, class_refs: ["相同班级", "相同班级"] }), undefined);
  assert.equal(parseManagedAccountEditInput({ ...base, tenant_id: base.campus_id }), undefined);
});

test("only an explicit OpenStreetMap marker yields an attendance centre", async () => {
  const attendance = await import("../../../packages/contracts/src/teacher-attendance.ts");
  assert.equal(typeof attendance.parseAttendanceMapMarker, "function");
  const parse = attendance.parseAttendanceMapMarker;
  assert.deepEqual(parse("https://www.openstreetmap.org/?mlat=18.2354&mlon=109.4732#map=19/18.24/109.48"), { latitude: 18.2354, longitude: 109.4732 });
  assert.equal(parse("https://www.openstreetmap.org/#map=19/18.23/109.47"), undefined);
  assert.equal(parse("https://www.openstreetmap.org.evil.example/?mlat=18&mlon=109"), undefined);
  assert.equal(parse("https://www.openstreetmap.org/?mlat=91&mlon=109"), undefined);
  assert.equal(parse("https://www.openstreetmap.org/?mlat=&mlon=109"), undefined);
  assert.equal(parse("https://www.openstreetmap.org/?mlat=18&mlat=19&mlon=109"), undefined);
});

test("task assignment accepts bounded plain-text instructions without weakening the scoped request shape", async () => {
  const { validTaskInput } = await import("../src/app/admin/staff-tasks/staff-tasks-client.ts");
  const base = { code: "DAILY_CHECK", assigneeRef: "00000000-0000-4000-8000-000000000001", classRef: "模拟班", targetType: "CLASS", targetRef: "模拟班", dueDate: "2026-12-12", priority: "NORMAL" };
  assert.equal(validTaskInput(base), true);
  assert.equal(validTaskInput({ ...base, instructions: "检查活动用具。\n核对后在工作台提交。" }), true);
  assert.equal(validTaskInput({ ...base, instructions: " " }), false);
  assert.equal(validTaskInput({ ...base, instructions: "数".repeat(801) }), false);
  assert.equal(validTaskInput({ ...base, instructions: "操作\u0000说明" }), false);
  assert.equal(validTaskInput({ ...base, instructions: "说明", campus_id: "someone-else" }), false);
});
