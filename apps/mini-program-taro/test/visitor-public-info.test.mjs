import { URL } from "node:url";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createRequire } from "node:module";
import vm from "node:vm";
import { setImmediate as tick } from "node:timers/promises";
import * as content from "../../../packages/contracts/src/campus-content.ts";

const read = async (path) => {
  try {
    return await readFile(new URL(path, import.meta.url), "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") return "";
    throw error;
  }
};

test("Taro visitor home exposes institution and home-school public pages", async () => {
  const [appConfig, home, homeStyle] = await Promise.all([
    read("../src/app.config.ts"),
    read("../src/pages/visitor/home/index.tsx"),
    read("../src/pages/visitor/home/index.css"),
  ]);

  assert.match(appConfig, /pages\/visitor\/institution\/index/u);
  assert.match(appConfig, /pages\/visitor\/home-school\/index/u);
  assert.match(appConfig, /pages\/visitor\/meals\/index/u);
  assert.match(home, /了解同芯学园/u);
  assert.match(home, /go\("\/pages\/visitor\/institution\/index"\)/u);
  const institution = await read("../src/pages/visitor/institution/index.tsx");
  assert.match(institution, /家校共育/u);
  assert.match(institution, /pages\/visitor\/home-school\/index/u);
  const flow = await read("../src/pages/visitor/day-flow/index.tsx");
  assert.match(flow, /pages\/visitor\/meals\/index/u);
  assert.match(institution, /usePublicCampusIntroductions/);
  assert.match(institution, /pages\/visitor\/contact\/index/);
  assert.match(institution, /查看餐食安排/u);
  assert.match(institution, /pages\/visitor\/meals\/index/u);
  assert.match(home, /className="mini-home-footer"/u);
  assert.match(homeStyle, /\.mini-home-footer\s*\{[^}]*flex-direction:\s*column/u);

});

test("both visitor pages show the institution's approved introduction and culture", async () => {
  const home = await read("../src/pages/visitor/home/index.tsx");
  const institution = await read("../src/pages/visitor/institution/index.tsx");
  for (const page of [home, institution]) {
    assert.match(page, /INSTITUTION_INTRODUCTION\}/u);
    assert.doesNotMatch(page, /机构介绍示例|课后托管、兴趣探索与温暖陪伴/u);
  }
  const { INSTITUTION_INTRODUCTION, INSTITUTION_CULTURE } =
    await import("../src/public/institution-profile.ts");
  assert.equal(
    INSTITUTION_INTRODUCTION,
    "一家和别的学习机构不一样、崇尚个性化的学习中心。我们注重培养孩子的学习能力、学习习惯与学习兴趣，做有温度的教育，温暖孩子成长之路。",
  );
  assert.deepEqual(INSTITUTION_CULTURE, [
    { title: "愿景", description: "做家长最信任的托育平台，成为最有爱最具影响力的教育企业。" },
    { title: "理念", description: "做有温度的教育，温暖孩子成长路。" },
    {
      title: "使命",
      description:
        "成就每一个同芯学园人精神和物质双向幸福的同时，为更多学子成长赋能，让每一个家庭因为我们的存在变得更加幸福和快乐！",
    },
    {
      title: "价值观",
      description: "向善向上，学生至上。至诚守信，谦虚感恩。创新协作，修己达人。",
    },
  ]);
  assert.match(institution, /INSTITUTION_CULTURE\.map\(/u);
});

test("public detail pages keep local navigation and mark the home-school example", async () => {
  const files = await Promise.all([
    read("../src/pages/visitor/institution/index.tsx"),
    read("../src/pages/visitor/institution/index.css"),
    read("../src/pages/visitor/institution/index.config.ts"),
    read("../src/pages/visitor/home-school/index.tsx"),
    read("../src/pages/visitor/home-school/index.css"),
    read("../src/pages/visitor/home-school/index.config.ts"),
    read("../src/pages/visitor/public-info.css"),
  ]);
  const [
    institution,
    institutionStyle,
    institutionConfig,
    homeSchool,
    homeSchoolStyle,
    homeSchoolConfig,
    sharedStyle,
  ] = files;
  const pages = `${institution}${homeSchool}`;
  const styles = `${institutionStyle}${homeSchoolStyle}${sharedStyle}`;

  assert.match(institution, /学园介绍/u);
  assert.match(institution, /企业文化/u);
  assert.doesNotMatch(institution, /模拟数据|访客介绍示例/u);
  assert.match(institutionConfig, /navigationBarTitleText:\s*["']学园介绍/u);
  assert.match(homeSchool, /家校共育/u);
  assert.match(homeSchool, /沟通方式/u);
  assert.match(homeSchool, /模拟数据/u);
  assert.match(homeSchoolConfig, /navigationBarTitleText:\s*["']家校共育/u);
  assert.equal((pages.match(/返回首页/gu) ?? []).length, 2);
  assert.equal(
    (pages.match(/Taro\.redirectTo\(\{\s*url:\s*["']\/pages\/visitor\/home\/index/gu) ?? []).length,
    2,
  );
  assert.match(pages, /pages\/visitor\/day-flow\/index/u);
  assert.match(pages, /pages\/visitor\/institution\/index/u);
  assert.equal((pages.match(/className="mini-home-header"/gu) ?? []).length, 2);
  assert.match(await read("../src/app.config.ts"), /pages\/visitor\/teachers\/index/u);
  assert.match(styles, /\.public-info-actions[\s\S]*?flex-direction:\s*row/u);
  assert.match(styles, /flex-wrap:\s*wrap/u);
  assert.doesNotMatch(`${pages}${styles}`, /fetch\(|Taro\.request|request\(|wx\.request/iu);
});

test("institution story uses the approved paper cover, caption and three reading scenes", async () => {
  const page = await read("../src/pages/visitor/institution/index.tsx");
  const css = await read("../src/pages/visitor/institution/index.css");
  const config = await read("../src/pages/visitor/institution/index.config.ts");
  assert.match(page, /https:\/\/www\.enhe-tongxin\.com\/assets\/reader\//);
  for (const name of ["title.png", "subtitle.png", "cover.jpg", "welcome.jpg", "read.jpg", "walk.jpg"]) {
    assert.ok(page.includes('"' + name + '"'), name);
  }
  assert.match(page, /一起读书，一起长大/);
  assert.match(page, /mode="widthFix"/);
  assert.match(page, /onLoad=[\s\S]*?Number\(detail\.width\) > 0 && Number\(detail\.height\) > 0/);
  assert.match(page, /story-loaded/);
  assert.match(page, /onError=/);
  assert.doesNotMatch(page, /banner-institution\.png|\.webp|认识教师团队|还不确定，先咨询/);
  assert.match(css, /\.institution-story\s*\{[^}]*background:\s*#fbfaf4/i);
  assert.match(config, /navigationBarBackgroundColor:\s*"#fbfaf4"/i);
});

test("仅预约页加载当前机构意向校区，合并去重，旧网关仅保留已公开名称", async () => {
  const ts = createRequire(import.meta.url)("typescript");
  const published = {id:"a1652000-0000-4000-8000-000000000001",name:"模拟乙校区",description:"模拟介绍",hasPhoto:false};
  const calls = [], directory = ["模拟甲校区", "模拟乙校区", "模拟未启用校区"];
  let reply = {statusCode:200,data:{data:[published],contactNames:["模拟乙校区","模拟甲校区","模拟甲校区","未知校区"]}};
  const taro = {
    useDidShow() {}, useDidHide() {},
    async request({url,method}) {
      calls.push([method, url]);
      return url.includes("/contact-campuses?") ? reply : {statusCode:200,data:{data:[published]}};
    }
  };
  const slots = [];
  let cursor, mounted = false, poll;
  const modules = {
    "@tarojs/taro": taro,
    "../../../../packages/contracts/src/campus-content": content,
    "../../../../packages/contracts/src/campus-gallery": {},
    "../../../../packages/contracts/src/campus-directory": {CAMPUS_NAMES:directory},
    "../community/client": {publicCommunityUrl: () => "https://mock.example/public/community?public_ref=synthetic"},
    "../auth/runtime-session": {publicEntry:{state:{loading:false}}},
    react:{
      useState(initial) {
        const i = cursor++;
        if (!(i in slots)) slots[i] = initial;
        return [slots[i], value => { slots[i] = value; }];
      },
      useEffect(fn) { if (!mounted) fn(); },
    },
  };
  async function load(name) {
    const source = await read("../src/public/" + name + ".ts"), exports = {};
    const code = ts.transpileModule(source,{compilerOptions:{
      module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true,
    }}).outputText;
    vm.runInNewContext(code, {exports, URL, require:path => modules[path],
      setInterval(callback, delay) { assert.equal(delay, 10000); poll = callback; }, clearInterval() {},
    });
    return exports;
  }
  const client = modules["./campus-content-client"] = await load("campus-content-client");
  const {usePublicCampusIntroductions} = await load("use-campus-activities");
  const render = () => { cursor = 0; return usePublicCampusIntroductions(true, "contact"); };
  render();
  mounted = true;
  await tick();
  assert.deepEqual(calls,[["GET","https://mock.example/public/content/contact-campuses?public_ref=synthetic"]]);
  assert.deepEqual([...render().campusNames], ["模拟甲校区", "模拟乙校区"]);
  assert.deepEqual(render().introductions,[published]);
  reply = {statusCode:200,data:{data:[],contactNames:["模拟甲校区"]}};
  await poll();
  assert.deepEqual([...render().campusNames], ["模拟甲校区"]);
  assert.deepEqual([...render().introductions], []);
  reply = {statusCode:404};
  await poll();
  assert.deepEqual([...render().campusNames], ["模拟乙校区"]);
  assert.deepEqual(calls.at(-1), ["GET","https://mock.example/public/content/introductions?public_ref=synthetic"]);
  for (reply of [{statusCode:403},{statusCode:200,data:{data:[],contactNames:directory,privateNotes:"模拟私有信息"}}]) {
    const before = calls.length;
    await poll();
    assert.equal(calls.length, before + 1);
    assert.deepEqual([...render().campusNames], []);
    assert.ok(render().error);
  }
  assert.throws(() => client.publicCampusContentUrl("contact-campuses?public_ref=other"));
  assert.ok((await read("../src/pages/visitor/contact/index.tsx")).includes('usePublicCampusIntroductions(true, "contact")'));
});
