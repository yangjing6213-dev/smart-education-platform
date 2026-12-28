/* global process, URL, Request, Response, document, innerWidth */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import test from "node:test";
import next from "next";
import { chromium } from "playwright";
import { catalogue } from "../src/app/api/admin/model-providers/providers.mjs";
import { ADMIN_NAV_GROUPS, ADMIN_ROUTES } from "../src/app/admin-routes.ts";
import { websiteRoleFixture } from "../../../tests/e2e/helpers/website-role-fixture.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const pagePath = "/admin/model-providers";

function useOrganizationSession(t) {
  const api = "https://model-provider-session.test";
  const before = process.env.ADMIN_WEB_NEST_API_BASE_URL;
  process.env.ADMIN_WEB_NEST_API_BASE_URL = api;
  t.after(() => {
    if (before === undefined) delete process.env.ADMIN_WEB_NEST_API_BASE_URL;
    else process.env.ADMIN_WEB_NEST_API_BASE_URL = before;
  });
  const credentials = { username: "synthetic-provider-admin", password: randomUUID() };
  const token = randomBytes(32).toString("base64url");
  const organization = { id: randomUUID(), name: "模拟模型配置机构", slug: "model-test", role: "INSTITUTION_ADMIN" };
  const upstream = globalThis.fetch.bind(globalThis);
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.origin !== api) {
      if (url.hostname === "127.0.0.1") return upstream(input, init);
      throw new Error("Unexpected network origin in synthetic provider test");
    }
    const req = new Request(input, init);
    if (req.method === "POST" && url.pathname === "/identity/login") {
      const body = await req.json();
      if (body.username !== credentials.username || body.password !== credentials.password)
        return new Response(null, { status: 401 });
      return Response.json({ data: {
        access_token: token, token_type: "Bearer", expires_at: new Date(Date.now() + 60000).toISOString(),
      } });
    }
    if (req.method !== "GET" || req.headers.get("authorization") !== "Bearer " + token)
      return new Response(null, { status: 401 });
    if (url.pathname === "/licensing/context")
      return Response.json({ data: { owner: false, organizations: [organization], selectedId: organization.id } });
    if (req.headers.get("x-organization-selection") !== organization.id)
      return new Response(null, { status: 403 });
    if (url.pathname === "/licensing/status")
      return Response.json({ data: { organizationId: organization.id, status: "ACTIVE", brand: {} } });
    if (url.pathname === "/me")
      return Response.json({ data: websiteRoleFixture("admin") });
    if (url.pathname === "/admin/platform-operations/access")
      return Response.json({ data: { enabled: false } });
    return new Response(null, { status: 404 });
  });
  return { credentials, organization };
}
test("model providers are available from the accounts and security navigation", () => {
  assert.ok(ADMIN_ROUTES.some((route) => route.href === pagePath));
  assert.ok(ADMIN_NAV_GROUPS.find((group) => group.id === "accounts-security").hrefs.includes(pagePath));
});

test("model provider choices and records protect keys, confirm diagnostics, hide on expiry and clear denied views", {
  skip: existsSync(resolve(root, process.env.TASK20_NEXT_DIST_DIR || ".next", "BUILD_ID")) ? false : "requires an admin production build",
  timeout: 90000,
}, async (t) => {
  const { credentials, organization } = useOrganizationSession(t);
  const app = next({ dir: root, dev: false, hostname: "127.0.0.1" });
  await app.prepare();
  const server = createServer(app.getRequestHandler());
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(async () => { server.closeAllConnections(); await new Promise((done) => server.close(done)); await app.close(); });
  const origin = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch({ ...(process.env.ADMIN_WEB_BROWSER && {executablePath: process.env.ADMIN_WEB_BROWSER}) });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  let deny = false;
  let conflict = false;
  const calls = [];
  const first = {id:"deepseek",name:"DeepSeek",capabilities:["chat"],enabled:true,hasKey:true,revision:3,chatModel:"mock-chat",imageModel:"",workspaceId:""};
  const second = {id:"bailian",name:"阿里云百炼",capabilities:["chat","image"],enabled:false,hasKey:false,revision:0,chatModel:"",imageModel:"",workspaceId:""};
  const rows = Object.entries(catalogue).map(([id, entry]) => ({
    ...second, id, ...entry, updatedAt: null,
    ...(id === "deepseek" ? { ...first, updatedAt: Date.now() } : {}),
  }));
  const exampleKey = randomUUID();
  let checks = 0;
  await page.route("**/*", async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname !== "/api/admin/model-providers") return route.continue();
    assert.equal(req.headers()["x-organization-selection"], organization.id);
    if (deny) return route.fulfill({status:403,json:{}});
    if (req.method() !== "GET") {
      const body = req.postDataJSON();
      if (req.method() === "POST" && body.action === "reveal") {
        checks++;
        assert.equal(body.id, "deepseek");
        assert.equal(body.revision, 4);
        assert.equal(req.url(), origin + "/api/admin/model-providers");
        if (body.currentPassword !== credentials.password) return route.fulfill({status:422,json:{}});
        return route.fulfill({json:{data:{apiKey:exampleKey}}});
      }
      calls.push({method:req.method(),body});
      if (conflict) return route.fulfill({status:409,json:{}});
      if (req.method() === "POST") return route.fulfill({json:{data:{ok:true}}});
      const item = rows.find(r=>r.id===body.id);
      Object.assign(item,{chatModel:body.chatModel,imageModel:body.imageModel,workspaceId:body.workspaceId,enabled:body.enabled,hasKey:item.hasKey||Boolean(body.apiKey),revision:item.revision+1});
    }
    return route.fulfill({json:{data:{tenantId:organization.id,providers:rows}}});
  });
  await page.goto(origin + pagePath);
  assert.equal(new URL(page.url()).pathname, "/admin/login");
  const session = await page.request.post(origin + "/api/admin/identity/login", {
    headers: { origin }, data: credentials,
  });
  assert.equal(session.status(), 200, "the local account must sign in through the admin BFF");
  await page.goto(origin + pagePath);
  assert.equal(new URL(page.url()).pathname, pagePath);
  const menu = page.getByRole("combobox", {name:"对话模型", exact:true});
  const records = page.getByRole("region", { name:"配置记录" });
  await page.getByLabel("供应商",{exact:true}).waitFor();
  assert.equal(await menu.count(), 1);
  for (const control of [menu,page.getByLabel("供应商",{exact:true})]) {
    assert.ok(await control.evaluate(el=>{
      const styles = el.ownerDocument.defaultView.getComputedStyle(el);
      return styles.appearance !== "none" || styles.backgroundImage !== "none";
    }),"the dropdown must have a visible indicator");
  }
  const reload = page.getByRole("button",{name:"重新读取"});
  const selectBox = await page.getByLabel("供应商",{exact:true}).boundingBox();
  assert.ok((await reload.boundingBox()).height <= selectBox.height + 2, "mobile reload must align to the select");
  assert.equal(await menu.inputValue(), "mock-chat");
  assert.equal(await records.getByText("mock-chat", {exact:true}).count(),1);
  assert.equal(await records.getByRole("button",{name:"查看密钥"}).count(),1);
  assert.equal(await page.getByText(exampleKey).count(),0);
  for (const row of rows) {
    await page.getByLabel("供应商",{exact:true}).selectOption(row.id);
    const options = await menu.locator("option").allTextContents();
    for (const m of row.models) assert.ok(options.some(option => option.includes(m.id) && option.includes(m.purpose)));
    await menu.selectOption(row.models[0].id);
    await page.getByText(row.models[0].purpose, {exact:true}).waitFor();
    if (row.id !== "deepseek") assert.equal(await menu.locator('option[value="deepseek-v4-pro"]').count(),0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  await page.getByLabel("供应商",{exact:true}).selectOption("deepseek");
  const modal = page.getByRole("dialog", {name:"自定义模型编号"});
  const configSave = page.getByRole("button", {name:"保存配置",exact:true});
  const manage = async () => {
    await menu.selectOption({label:"自定义模型编号"});
    assert.equal(await modal.isVisible(), true, "the custom entry opens a settings dialog");
  };
  const addModel = async id => {
    await modal.getByRole("textbox", {name:"自定义模型编号",exact:true}).fill(id);
    await modal.getByRole("button", {name:"添加并选用"}).click();
  };
  const initial = await menu.locator("option").allTextContents();
  await manage();
  await page.keyboard.press("Escape");
  assert.equal(await menu.inputValue(),"mock-chat");
  assert.equal(await configSave.isEnabled(),false);
  await manage();
  for (const id of ["mock-chat","deepseek-v4-pro","bad/id","bad id"]) {
    await addModel(id);
    assert.equal(await modal.getByRole("alert").isVisible(),true);
    assert.equal(calls.length,0);
  }
  await addModel("mock-local");
  assert.equal(await menu.inputValue(), "mock-local");
  assert.equal(await menu.locator("option").count(),initial.length + 1);
  assert.equal(calls.length,0);
  await page.getByLabel("供应商",{exact:true}).selectOption("bailian");
  assert.equal(await menu.locator('option[value="mock-local"]').count(),0);
  await page.getByLabel("供应商",{exact:true}).selectOption("deepseek");
  assert.equal(await menu.locator('option[value="mock-local"]').count(),1);
  await manage();
  await modal.getByRole("button",{name:"删除 mock-local"}).click();
  await modal.getByRole("button",{name:"关闭",exact:true}).click();
  assert.deepEqual(await menu.locator("option").allTextContents(),initial);
  assert.equal(await configSave.isEnabled(),false);
  await manage();
  const longId = "m".repeat(128);
  await addModel(longId);
  await manage();
  for (const width of [1280,390,320]) {
    await page.setViewportSize({width,height:720});
    assert.equal(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth && el.getBoundingClientRect().right<=innerWidth),true);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  await modal.getByRole("button",{name:"删除 " + longId}).click();
  await modal.getByRole("button",{name:"关闭",exact:true}).click();
  assert.equal(await menu.inputValue(),"mock-chat");
  assert.equal(calls.length,0);
  await manage();
  await page.setViewportSize({width:390,height:844});
  await addModel("mock-edited");
  assert.equal(await menu.inputValue(), "mock-edited");
  assert.equal(await menu.locator('option[value="mock-chat"]').count(),1);
  assert.equal(calls.length,0);
  await page.getByRole("button",{name:"保存配置"}).click();
  await page.getByText("配置已保存。").waitFor();
  assert.equal(calls[0].body.revision,3);
  assert.equal(Object.hasOwn(calls[0].body,"apiKey"),false);
  assert.equal(calls[0].body.chatModel,"mock-edited");
  await records.getByText("mock-edited", {exact:true}).waitFor();
  assert.equal(checks,0);
  const showKey = records.getByRole("button",{name:"查看密钥"});
  const password = records.getByLabel("当前账号登录密码");
  const verify = records.getByRole("button",{name:"验证并显示"});
  await showKey.click();
  await password.fill("wrong-example");
  await verify.click();
  await records.getByText(/登录密码不正确/).waitFor();
  assert.equal(await password.inputValue(),"");
  assert.equal(await page.getByText(exampleKey).count(),0);
  await password.fill(credentials.password);
  await verify.click();
  const visible = records.getByText(exampleKey, {exact:true});
  await visible.waitFor();
  assert.equal(checks,2);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await records.getByRole("button",{name:"隐藏密钥"}).click();
  await visible.waitFor({state:"detached"});
  await page.setViewportSize({width:1280,height:800});
  await page.clock.install();
  await showKey.click();
  await password.fill(credentials.password);
  await verify.click();
  await visible.waitFor();
  await page.clock.fastForward(21000);
  await visible.waitFor({state:"detached",timeout:3000});
  await showKey.click();
  await password.fill(credentials.password);
  await verify.click();
  await visible.waitFor();
  await page.getByLabel("供应商",{exact:true}).selectOption("bailian");
  await visible.waitFor({state:"detached"});
  await page.getByLabel("供应商",{exact:true}).selectOption("deepseek");
  await page.setViewportSize({width:320,height:768});
  const chat = page.getByRole("button",{name:"测试对话"});
  page.once("dialog", d=>d.dismiss());
  await chat.click();
  assert.equal(calls.length,1);
  page.once("dialog", d=>{ assert.match(d.message(),/将使用服务商额度/); return d.accept(); });
  await chat.click();
  await page.getByText("对话测试成功。").waitFor();
  assert.deepEqual(calls[1],{method:"POST",body:{id:"deepseek",revision:4,capability:"chat"}});
  assert.equal(await page.getByRole("button",{name:"测试图片"}).count(),0);
  await page.getByLabel("供应商",{exact:true}).selectOption("bailian");
  await page.getByLabel("API 密钥",{exact:true}).fill("synthetic-only-fixture");
  await page.getByLabel("供应商",{exact:true}).selectOption("deepseek");
  assert.equal(await page.getByLabel("API 密钥",{exact:true}).inputValue(),"");
  await page.getByLabel("供应商",{exact:true}).selectOption("bailian");
  assert.equal(await page.getByLabel("API 密钥",{exact:true}).inputValue(),"");
  await page.getByLabel("启用此供应商").check();
  await page.getByLabel("北京地域 Workspace ID").fill("invalid.domain");
  assert.equal(await page.getByLabel("北京地域 Workspace ID").evaluate(el=>el.checkValidity()),false);
  await page.getByLabel("北京地域 Workspace ID").fill("ws-test");
  await menu.selectOption("qwen-plus");
  await page.getByLabel("图片模型").fill("example-image");
  await page.getByLabel("API 密钥",{exact:true}).fill("synthetic-only-fixture");
  assert.equal(await page.getByRole("button",{name:"测试图片"}).isDisabled(),true);
  conflict=true;
  await page.getByRole("button",{name:"保存配置"}).click();
  await page.getByText(/配置已变更/).waitFor();
  assert.equal(await page.getByLabel("API 密钥",{exact:true}).inputValue(),"");
  assert.equal(calls.at(-1).body.workspaceId,"ws-test");
  assert.equal(calls.at(-1).body.chatModel,"qwen-plus");
  assert.equal(calls.at(-1).body.apiKey,"synthetic-only-fixture");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  deny=true;
  await page.getByRole("button",{name:"重新读取"}).click();
  await page.getByText(/没有管理模型供应商的权限/).waitFor();
  assert.equal(await page.getByLabel("API 密钥",{exact:true}).count(),0);
  assert.equal(await records.count(),0);
});
