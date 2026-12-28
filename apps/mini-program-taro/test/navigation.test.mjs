import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("single-page entry redirects to its safe fallback while a real history stack goes back", async () => {
  const { navigateBackOrRedirect } = await import("../src/navigation.ts");
  const calls = [];

  navigateBackOrRedirect(1, "/pages/visitor/home/index", () => calls.push("back"), (url) => calls.push(url));
  navigateBackOrRedirect(0, "/pages/staff/workbench/index", () => calls.push("back"), (url) => calls.push(url));
  navigateBackOrRedirect(2, "/pages/parent/home/index", () => calls.push("back"), (url) => calls.push(url));

  assert.deepEqual(calls, [
    "/pages/visitor/home/index",
    "/pages/staff/workbench/index",
    "back",
  ]);
});

test("account fallback follows the active role, with visitor home for an unavailable role", async () => {
  const { accountHomeForRoles } = await import("../src/navigation.ts");

  assert.equal(accountHomeForRoles(["ADMIN"]), "/pages/admin/community/index");
  assert.equal(accountHomeForRoles(["ADMIN","STAFF","PARENT"]), "/pages/admin/community/index");
  assert.equal(accountHomeForRoles(["PARENT"]), "/pages/parent/home/index");
  assert.equal(accountHomeForRoles(["STAFF"]), "/pages/staff/workbench/index");
  assert.equal(accountHomeForRoles([]), "/pages/visitor/home/index");
});

test("all pages whose visible back action promises a destination handle direct entry", async () => {
  const routes = [
    ["../src/pages/visitor/activity-detail/index.tsx", "/pages/visitor/activities/index"],
    ["../src/pages/parent/binding/index.tsx", "/pages/parent/home/index"],
    ...["care-record", "health-notices", "learning-summary", "children", "privacy", "fees", "notices", "child-monthly", "leave"]
      .map(page => ["../src/pages/parent/" + page + "/index.tsx", "/pages/parent/home/index"]),
    ["../src/pages/parent/pickup/index.tsx", "/pages/parent/home/index"],
    ["../src/pages/staff/pickup/index.tsx", "/pages/staff/workbench/index"],
  ];

  for (const [path, route] of routes) {
    const page = await read(path);
    if (path.includes("/parent/")) assert.match(page, /Taro\.reLaunch\(\{ url: "\/pages\/parent\/home\/index"/u);
    else assert.match(page, /navigateBackOrRedirect/u, path);
    assert.ok(page.includes(route), `${path} should use ${route} as direct-entry fallback`);
  }

  const care = await read("../src/pages/staff/care-record/index.tsx");
  assert.match(care, /<StaffJobs \/>/u);
  const back = await read("../src/components/staff-jobs.tsx");
  assert.ok(back.includes("/pages/staff/workbench/index"));
  assert.match(back, /index < 0.*Taro\.redirectTo/u);
  assert.match(back, /Taro\.navigateBack\(\{ delta: pages\.length - 1 - index/u);

  const account = await read("../src/pages/account/index.tsx");
  assert.match(account, /navigateBackOrRedirect/u);
  assert.match(account, /accountHomeForRoles\(roles\)/u);
});
