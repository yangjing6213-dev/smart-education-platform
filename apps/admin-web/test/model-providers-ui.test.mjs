/* global process, URL */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import test from "node:test";
import next from "next";
import { chromium } from "playwright";
import { ADMIN_NAV_GROUPS, ADMIN_ROUTES } from "../src/app/admin-routes.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const pagePath = "/admin/model-providers";
test("model providers are available from the accounts and security navigation", () => {
  assert.ok(ADMIN_ROUTES.some((route) => route.href === pagePath));
  assert.ok(ADMIN_NAV_GROUPS.find((group) => group.id === "accounts-security").hrefs.includes(pagePath));
});

test("model providers keep keys write-only, test only on confirmation, and clear denied views", {
  skip: existsSync(resolve(root, process.env.TASK20_NEXT_DIST_DIR || ".next", "BUILD_ID")) ? false : "requires an admin production build",
  timeout: 90000,
}, async (t) => {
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
  const rows = [first,second];
  await page.route("**/*", async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname !== "/api/admin/model-providers") return route.continue();
    if (deny) return route.fulfill({status:403,json:{}});
    if (req.method() !== "GET") {
      const body = req.postDataJSON();
      calls.push({method:req.method(),body});
      if (conflict) return route.fulfill({status:409,json:{}});
      if (req.method() === "POST") return route.fulfill({json:{data:{ok:true}}});
      const item = rows.find(r=>r.id===body.id);
      Object.assign(item,{chatModel:body.chatModel,imageModel:body.imageModel,workspaceId:body.workspaceId,enabled:body.enabled,hasKey:item.hasKey||Boolean(body.apiKey),revision:item.revision+1});
    }
    return route.fulfill({json:{data:{tenantId:"mock-tenant",providers:rows}}});
  });
  await page.goto(origin + pagePath);
  await page.getByLabel("对话模型").fill("mock-edited");
  await page.getByRole("button",{name:"保存配置"}).click();
  await page.getByText("配置已保存。").waitFor();
  assert.equal(calls[0].body.revision,3);
  assert.equal(Object.hasOwn(calls[0].body,"apiKey"),false);
  assert.equal(calls[0].body.chatModel,"mock-edited");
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
  await page.getByLabel("对话模型").fill("example-chat");
  await page.getByLabel("图片模型").fill("example-image");
  await page.getByLabel("API 密钥",{exact:true}).fill("synthetic-only-fixture");
  assert.equal(await page.getByRole("button",{name:"测试图片"}).isDisabled(),true);
  conflict=true;
  await page.getByRole("button",{name:"保存配置"}).click();
  await page.getByText(/配置已变更/).waitFor();
  assert.equal(await page.getByLabel("API 密钥",{exact:true}).inputValue(),"");
  assert.equal(calls.at(-1).body.workspaceId,"ws-test");
  assert.equal(calls.at(-1).body.apiKey,"synthetic-only-fixture");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  deny=true;
  await page.getByRole("button",{name:"重新读取"}).click();
  await page.getByText(/没有管理模型供应商的权限/).waitFor();
  assert.equal(await page.getByLabel("API 密钥",{exact:true}).count(),0);
});
