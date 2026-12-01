import assert from "node:assert/strict";
import test from "node:test";
import {createRequire} from "node:module";
import {readFile} from "node:fs/promises";
import vm from "node:vm";
import {ADMIN_NAV_GROUPS,ADMIN_ROUTES} from "../src/app/admin-routes.ts";
const require=createRequire(new URL("../package.json",import.meta.url)),React=require("react"),{renderToStaticMarkup}=require("react-dom/server"),ts=createRequire(new URL("../../../package.json",import.meta.url))("typescript");
test("admin menu puts daily work before reviews and monthly work while keeping every route once and account last",()=>{
  assert.deepEqual(ADMIN_NAV_GROUPS.map(g=>g.id),["operations","approvals","monthly","public-content","accounts-security"]);
  const links=ADMIN_NAV_GROUPS.flatMap(g=>g.hrefs);
  assert.equal(links.length,ADMIN_ROUTES.length);assert.equal(new Set(links).size,ADMIN_ROUTES.length);
  assert.deepEqual(new Set(links),new Set(ADMIN_ROUTES.map(r=>r.href)));
  assert.equal(links.at(-1),"/admin/account");
  assert.deepEqual(ADMIN_NAV_GROUPS.find(g=>g.id==="approvals").hrefs.slice(0,3),["/admin/leave-review","/admin/staff-daily-review","/admin/care-record-review"]);
});
test("actual shell renders accessible group controls and source logo without secondary arrow icons",async()=>{
  const source=await readFile(new URL("../src/app/admin-shell-frame.tsx",import.meta.url),"utf8");
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
  const module={exports:{}};
  vm.runInNewContext(code,{module,exports:module.exports,Map,require(name){
    if(name==="react"||name==="react/jsx-runtime"||name==="lucide-react")return require(name);
    if(name==="next/link")return {__esModule:true,default:({prefetch,...props})=>React.createElement("a",props)};
    if(name==="./admin-routes")return {ADMIN_NAV_GROUPS,ADMIN_ROUTES};
    if(name.includes("website-navigation"))return {WebsiteBreadcrumb:()=>null,WebsiteFooterLinks:()=>null};
    if(name==="./admin-site-inbox")return {AdminSiteInbox:()=>null};
    throw new Error("Unexpected shell import");
  }});
  const html=renderToStaticMarkup(React.createElement(module.exports.AdminShellFrame,{currentPath:"/admin/parent-reviews"},React.createElement("p",null,"内容")));
  assert.match(html,/src="\/assets\/admin-brand-logo.png"/u);
  assert.equal((html.match(/data-admin-group-toggle=/gu)||[]).length,5);
  assert.equal((html.match(/data-admin-group-toggle="[^"]+"[^>]*aria-expanded="true"/gu)||[]).length,1);
  assert.match(html,/aria-controls="admin-group-approvals"/u);
  const links=html.match(/<a[^>]+class="admin-nav-link[^"]*"[^>]*>[\s\S]*?<\/a>/gu)??[];
  assert.equal(links.length,36);assert(links.every(link=>!link.includes("<svg")));
});
