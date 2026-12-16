import { setImmediate } from "node:timers";
import { URL } from "node:url";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createRequire} from "node:module";
import vm from "node:vm";
import test from "node:test";
import * as contracts from "../../../packages/contracts/src/campus-content.ts";
import * as galleryContracts from "../../../packages/contracts/src/campus-gallery.ts";
const require=createRequire(new URL("../package.json",import.meta.url)),ts=require("typescript");
const source=await readFile(new URL("../src/public/campus-content-client.ts",import.meta.url),"utf8");
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
function client(request,publicUrl="https://site.example/public/community?public_ref=synthetic"){
  const module={exports:{}};
  vm.runInNewContext(compiled,{module,exports:module.exports,URL,require(name){
    if(name==="@tarojs/taro")return {request};
    if(name.includes("campus-content"))return contracts;
    if(name.includes("campus-gallery"))return galleryContracts;
    if(name==="../community/client")return {publicCommunityUrl:()=>publicUrl};
    throw new Error("Unexpected import");
  }},{filename:"actual-campus-content-client.js"});
  return module.exports;
}
const row={id:"a1652000-0000-4000-8000-000000000001",version:2,title:"虚构活动",summary:"简介",body:"正文",startDate:"2026-12-01",endDate:"2026-12-03",location:"虚构教室",images:[],publishedAt:"2026-12-01T00:00:00.000Z"};
test("Mini public activity client uses only configured public scope and fresh validated published data",async()=>{
  let calls=0;
  const api=client(async options=>{
    calls++;const url=new URL(options.url);
    assert.equal(url.pathname,"/public/content/activities-with-media");assert.equal(url.searchParams.get("public_ref"),"synthetic");
    assert.equal(options.method,"GET");assert.equal(options.header,undefined);
    return {statusCode:200,data:{data:{activities:calls===1?[row]:[]}}};
  });
  assert.deepEqual(await api.loadPublicCampusActivities(),[row]);
  assert.deepEqual(await api.loadPublicCampusActivities(),[]);
  assert.equal(new URL(api.publicCampusContentUrl("media/"+row.id)).pathname,"/public/content/media/"+row.id);
  assert.throws(()=>api.publicCampusContentUrl("media/../../private"));
  assert.throws(()=>api.publicCampusContentUrl("activities?campusId=other"));
});
test("Mini public gallery preserves explicit withdrawal and rejects private data and outside presets",async()=>{
  const hidden={configured:true,version:4,status:"UNPUBLISHED",photos:[]};
  const api=client(async options=>{assert.equal(new URL(options.url).pathname,"/public/content/gallery");return{statusCode:200,data:{data:hidden}};});
  assert.deepEqual(await api.loadPublicCampusGallery(),hidden);
  for(const data of [{...hidden,privateNotes:"private"},{...hidden,status:"PUBLISHED",photos:[{source:"preset",id:"outside",alt:"照片"}]}])
    await assert.rejects(client(async()=>({statusCode:200,data:{data}})).loadPublicCampusGallery(),/响应未能核对/u);
  await assert.rejects(client(async()=>{throw new Error("PRIVATE");}).loadPublicCampusGallery(),e=>e.message==="动态照片暂时无法读取，请检查网络后重试。");
});
test("Mini rejects private or invalid responses and translates transport errors",async()=>{
  for(const data of [{data:{activities:[{...row,privateNotes:"private"}]}},{data:{activities:[]},key:"private"},{data:{activities:[row,row]}}]){
    await assert.rejects(client(async()=>({statusCode:200,data})).loadPublicCampusActivities(),/响应未能核对/u);
  }
  await assert.rejects(client(async()=>{throw new Error("Failed to fetch PRIVATE");}).loadPublicCampusActivities(),error=>error.message==="活动暂时无法读取，请检查网络后重试。");
  await assert.rejects(client(async()=>({statusCode:403,data:{}})).loadPublicCampusActivities(),/稍后重试/u);
});
test("Mini activities filter inclusive dates and safely refuse unknown details",()=>{
  const api=client(()=>{throw new Error();});
  assert.equal(api.filterPublishedCampusActivities([row],"2026-12-01").length,1);
  assert.equal(api.filterPublishedCampusActivities([row],"2026-12-03").length,1);
  assert.equal(api.filterPublishedCampusActivities([row],"2026-12-04").length,0);
  assert.equal(api.filterPublishedCampusActivities([row],"2026-02-30").length,0);
  assert.equal(api.getPublishedCampusActivity([row],row.id),row);
  assert.equal(api.getPublishedCampusActivity([row],"unknown"),undefined);
});

test("actual Mini activity hook discards hidden and unmounted replies and refreshes withdrawn content on show",async()=>{
  const hookSource=await readFile(new URL("../src/public/use-campus-activities.ts",import.meta.url),"utf8"),
    code=ts.transpileModule(hookSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  let cursor=0,slots=[],first=true,cleanup,unmounted=false,lateWrites=0;
  const events={},pending=[];
  const module={exports:{}};
  vm.runInNewContext(code,{module,exports:module.exports,require(name){
    if(name==="react")return{
      useRef(initial){const i=cursor++;slots[i]??={current:initial};return slots[i];},
      useState(initial){const i=cursor++;if(!(i in slots))slots[i]=initial;return[slots[i],next=>{if(unmounted)lateWrites++;slots[i]=typeof next==="function"?next(slots[i]):next;}];},
      useEffect(fn){if(first)cleanup=fn();},
    };
    if(name==="@tarojs/taro")return{useDidShow:fn=>events.show=fn,useDidHide:fn=>events.hide=fn};
    if(name==="../auth/runtime-session")return {publicEntry:{state:{loading:false}}};
    if(name==="./campus-content-client")return{loadPublicCampusActivities:()=>new Promise(resolve=>pending.push(resolve))};
    if(name.endsWith("/campus-directory")) return { CAMPUS_NAMES: ["模拟默认校区"] };
    throw new Error("Unexpected import");
  }},{filename:"actual-use-campus-activities.js"});
  function render(){cursor=0;const value=module.exports.usePublicCampusActivities();first=false;return value;}
  render();assert.equal(pending.length,1);
  events.hide();pending[0]([row]);await new Promise(resolve=>setImmediate(resolve));
  assert.equal(render().activities,null);
  events.show();assert.equal(pending.length,2);pending[1]([]);await new Promise(resolve=>setImmediate(resolve));
  assert.equal(render().activities.length,0);
  void render().reload();assert.equal(pending.length,3);cleanup();unmounted=true;pending[2]([row]);await new Promise(resolve=>setImmediate(resolve));
  assert.equal(lateWrites,0);
});

test("Mini campus introduction reads public-only campus cards and uses scoped photo paths", async () => {
  const campus = { id: row.id, name: "虚构校区", description: "虚构介绍。", hasPhoto: true };
  const api = client(async (options) => {
    const url = new URL(options.url);
    assert.equal(url.pathname, "/public/content/introductions");
    assert.equal(url.searchParams.get("public_ref"), "synthetic");
    assert.deepEqual({ ...options.header }, { "x-campus-service": "1" });
    return { statusCode: 200, data: { data: [campus] } };
  });
  assert.deepEqual(await api.loadPublicCampusIntroductions(), [campus]);
  assert.equal(new URL(api.publicCampusContentUrl("introductions/" + row.id + "/photo")).pathname, "/public/content/introductions/" + row.id + "/photo");
  assert.throws(() => api.publicCampusContentUrl("introductions/" + row.id + "/photo/extra"));
  await assert.rejects(client(async () => ({ statusCode: 200, data: { data: [{ ...campus, privateNotes: "private" }] } })).loadPublicCampusIntroductions());
});

test("校区服务按北京时间到期，缺失与格式不完整时不展示时段费用", async () => {
  const service = { grades:"模拟年级", schoolDays:"模拟上学日", holidays:"模拟假期", fees:"模拟费用", pickup:"模拟范围", validThrough:"2026-12-14" };
  const campus = { id: row.id, name:"模拟校区", description:"模拟介绍", hasPhoto:false, service };
  const api = client(async () => ({ statusCode:200, data:{data:[campus]} }));
  const [info] = await api.loadPublicCampusIntroductions();
  const text = api.campusServiceText(info, Date.parse("2026-12-14T15:59:59.000Z"));
  for (const value of Object.values(service)) assert.ok(text.includes(value));
  assert.equal(api.campusServiceText(info, Date.parse("2026-12-14T16:00:00.000Z")), "");
  assert.equal(api.campusServiceText({}), "");
  await assert.rejects(client(async () => ({ statusCode:200, data:{data:[{ ...campus, service:{ ...service, fees:"" } }]} })).loadPublicCampusIntroductions());
});

test("Mini public activities accept published MP4 and fall back for older API versions", async () => {
  const video = {...row,images:[{id:row.id,alt:"虚构视频",mime:"video/mp4"}]};
  assert.deepEqual(await client(async () => ({statusCode:200,data:{data:{activities:[video]}}})).loadPublicCampusActivities(),[video]);
  const paths = [];
  const legacy = client(async options => {
    const path = new URL(options.url).pathname;
    paths.push(path);
    return path.endsWith("-with-media") ? {statusCode:404} : {statusCode:200,data:{data:{activities:[row]}}};
  });
  assert.deepEqual(await legacy.loadPublicCampusActivities(),[row]);
  assert.deepEqual(paths,["/public/content/activities-with-media","/public/content/activities"]);
});

test("Mini introductions refresh every ten visible seconds without overlaps or late writes", async t => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { setInterval, clearInterval } = globalThis;
  const source = await readFile(new URL("../src/public/use-campus-activities.ts", import.meta.url), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } }).outputText;
  const module = { exports: {} }, states = [], requests = [], events = {};
  let cursor, cleanup, writes = 0, previousVisible;
  const publicEntry = { state: { loading: false } };
  vm.runInNewContext(code, { module, exports: module.exports, setInterval, clearInterval, require(name) {
    if (name === "react") return {
      useState(initial) {
        const i = cursor++;
        if (!(i in states)) states[i] = initial;
        return [states[i], value => { writes++; states[i] = value; }];
      },
      useRef: current => ({ current }),
      useEffect(fn, [visible]) {
        if (previousVisible === visible) return;
        previousVisible = visible;
        cleanup?.();
        cleanup = fn();
      },
    };
    if (name === "@tarojs/taro") return { useDidShow(fn) { events.show = fn; }, useDidHide(fn) { events.hide = fn; } };
    if (name.endsWith("/campus-directory")) return { CAMPUS_NAMES: ["模拟默认校区"] };
    if (name === "../auth/runtime-session") return { publicEntry };
    if (name === "./campus-content-client") return {
      loadPublicCampusIntroductions: () => new Promise((resolve, reject) => requests.push({ resolve, reject })),
    };
    throw Error("Unexpected import " + name);
  } });
  function show(visible) {
    cursor = 0;
    return module.exports.usePublicCampusIntroductions(visible);
  }
  const flush = () => new Promise(resolve => setImmediate(resolve));
  show(true);
  assert.equal(requests.length, 1);
  requests[0].reject(new Error("offline"));
  await flush();
  assert.match(states[1], /自动重试/);
  assert.deepEqual(Array.from(show(true).campusNames), []);
  t.mock.timers.tick(9999);
  assert.equal(requests.length, 1);
  t.mock.timers.tick(1);
  assert.equal(requests.length, 2);
  const campus = [{ name: "模拟校区" }];
  requests[1].resolve(campus);
  await flush();
  assert.deepEqual(states, [campus, "", true]);
  publicEntry.state.loading = true;
  t.mock.timers.tick(10000);
  assert.equal(requests.length, 2, "重验重叠时不发缺少机构范围的请求");
  assert.deepEqual(Array.from(show(true).campusNames), ["模拟校区"]);
  publicEntry.state.loading = false;
  t.mock.timers.tick(10000);
  assert.equal(requests.length, 3);
  assert.equal(states[0], campus);
  t.mock.timers.tick(10000);
  assert.equal(requests.length, 3, "skip a tick while the previous request is in flight");
  assert.deepEqual(Array.from(show(true).campusNames), ["模拟校区"]);
  assert.equal(show(false).introductions, undefined);
  t.mock.timers.tick(30000);
  assert.equal(requests.length, 3);
  assert.equal(show(true).introductions, undefined, "不得在复查完成前重新显示旧资料");
  assert.equal(requests.length, 4);
  requests[3].resolve([]);
  await flush();
  requests[2].resolve(campus);
  await flush();
  assert.deepEqual(states, [[], "", true], "ignore late data after withdrawal");
  assert.deepEqual(Array.from(show(true).campusNames), [], "无核准校区时不公开默认名单");
  t.mock.timers.tick(10000);
  assert.equal(requests.length, 5);
  events.hide();
  assert.equal(show(true).introductions, undefined, "咨询和服务页仅依赖微信原生隐藏事件也必须停止读取");
  t.mock.timers.tick(60000);
  assert.equal(requests.length,5);
  events.show();
  show(true);
  assert.equal(requests.length,6);
  requests[5].resolve(campus);
  await flush();
  assert.deepEqual(Array.from(show(true).campusNames), ["模拟校区"]);
  cleanup();
  const count = writes;
  requests[4].reject(new Error("late"));
  await flush();
  t.mock.timers.tick(30000);
  assert.equal(writes, count);
  assert.equal(requests.length, 6);
});
