/* global AbortSignal, Response */
import { URL } from "node:url";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/app/organization/workbench-access.tsx", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
const org = { id: "test-org", name: "模拟机构", role: "STAFF" };
const context = { owner: false, organizations: [org], selectedId: org.id };
function access(reply, info = context, admin = false) {
  const exports = {};
  const mocks = {
    cookies: async () => "",
    readWebsiteSession: () => ({ token: "synthetic" }),
    websiteOrganization: () => org.id,
    redirect: (url) => { throw new Error("redirect " + url); },
  };
  runInNewContext(outputText, {
    exports, require: () => mocks, URL, AbortSignal,
    fetch: async (url, options) => {
      if (url.pathname === "/licensing/context") return Response.json({ data: info });
      if (url.pathname !== "/licensing/status" || options.headers["x-organization-selection"] !== org.id || options.cache !== "no-store") throw Error("unexpected scope");
      if (reply instanceof Error) throw reply;
      return reply;
    },
  });
  return exports.organizationAccess(new URL("http://localhost"), admin);
}

test("仅返回当前机构有效的状态，网络故障、异常数据与跨机构返回均停在可重试页面", async () => {
  const status = { status: "ACTIVE", organizationId: org.id, name: org.name, brand: {} };
  assert.equal((await access(Response.json({ data: status }))).status.status, "ACTIVE");
  for (const reply of [
    Error("timeout"), new Response(null, { status: 503 }),
    Response.json({ data: { ...status, organizationId: "another" } }),
    Response.json({ data: { ...status, status: "UNKNOWN" } }),
    Response.json({ data: null }),
  ]) await assert.rejects(access(reply), /暂时无法核对机构服务/);
});
test("未选和选择变更才返回机构选择，普通无权限显示不可用", async () => {
  await assert.rejects(access(null, { ...context, selectedId: null }), /redirect \/web\/organizations/);
  for (const code of ["ORGANIZATION_SELECTION_REQUIRED", "ORGANIZATION_CHANGED"]) {
    await assert.rejects(access(Response.json({ error: { code } }, { status: 409 })), /redirect \/web\/organizations/);
  }
  assert.equal((await access(new Response(null, { status: 403 }))).status.status, "UNAVAILABLE");
});
test("读取状态时的失效会话回到对应登录页", async () => {
  for (const admin of [true, false]) {
    await assert.rejects(access(new Response(null, { status: 401 }), context, admin), new RegExp("redirect /" + (admin ? "admin" : "web") + "/login"));
  }
});