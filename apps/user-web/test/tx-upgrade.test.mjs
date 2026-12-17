import { readFileSync } from "node:fs";
import { URL } from "node:url";
import assert from "node:assert/strict";
import test from "node:test";
const read=f=>readFileSync(new URL("../src/app/web/visitor/"+f,import.meta.url),"utf8");
test("homepage videos share one player and original service links remain readable",()=>{
  const publicRoute=read("route-view.tsx"), hero=read("school-day.tsx"), copy=read("visitor-editorial.tsx");
  assert.ok(hero.includes("dayClips.map("));
  assert.doesNotMatch(hero,/查看作息与动画/);
  assert.ok(publicRoute.includes('id="visitor-campus-activity"'));
  assert.ok(publicRoute.indexOf('id="visitor-campus-activity"') < publicRoute.indexOf('<HomeCampuses />'));
  assert.equal(publicRoute.includes("createSyntheticPublicVerticalResponse"),false);
  assert.equal(/\d{1,2}:\d{2}/u.test(copy),false);
  for(const [name,anchor] of [["放学接送","pickup"],["课后点心","snack"],["学习陪伴","study"],["安心离园","departure"]]){
    assert.ok(publicRoute.includes("id={id}"));
    assert.ok(copy.includes('id: "'+anchor+'", title: "'+name+'"'));
  }
});
test("visitor shell has no hero shortcuts and does not wait on the activity feed",()=>{
  const route=read("route-view.tsx");
  assert.ok(route.includes("<Suspense"));
  assert.equal(route.includes("Promise.all("),false);
  assert.doesNotMatch(read("school-day.tsx"),/hero-actions|选校区|预约咨询|走进同芯/u);
  assert.equal(route.includes("DEFAULT_CAMPUS_PHOTOS"),false);
});
