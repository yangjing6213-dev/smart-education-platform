import { URL } from "node:url";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("public visitor routes declare unique, canonical index metadata", async () => {
  const [layout, visitor, legacy, institution, visitorHome, dayFlow, content] = await Promise.all([
    read("../src/app/layout.page.tsx"),
    read("../src/app/page.page.tsx"),
    read("../src/app/visitor/page.page.tsx"),
    read("../src/app/web/visitor/institution/page.page.tsx"),
    read("../src/app/web/visitor/home/page.page.tsx"),
    read("../src/app/web/visitor/day-flow/page.page.tsx"),
    read("../src/app/visitor/content/[slug]/page.page.tsx"),
  ]);

  assert.match(layout, /metadataBase:\s*new URL\("https:\/\/www\.enhe-tongxin\.com"\)/u);
  assert.match(layout, /robots:\s*\{\s*index:\s*false,\s*follow:\s*false\s*\}/u);
  assert.match(visitor, /title:/u);
  assert.match(visitor, /description:/u);
  assert.match(visitor, /canonical:\s*["']\/["']/u);
  assert.match(legacy, /permanentRedirect\("\/home"\)/u);
  assert.match(visitor, /index:\s*true/u);
  assert.match(visitor, /openGraph:/u);
  assert.match(visitor, /twitter:/u);
  assert.match(visitor, /application\/ld\+json/u);
  assert.match(institution, /title:/u);
  assert.match(institution, /description:/u);
  assert.match(institution, /canonical:\s*["']\/web\/visitor\/institution["']/u);
  assert.match(institution, /index:\s*true/u);
  assert.match(institution, /openGraph:/u);
  assert.match(institution, /twitter:/u);
  assert.doesNotMatch(institution, /pageTitle\s*=\s*["']机构介绍\s*\|\s*同芯学园["']/u);
  assert.match(visitorHome, /permanentRedirect\("\/home"\)/u);
  assert.match(dayFlow, /index:\s*true/u);
  assert.ok(dayFlow.includes('canonical: "/web/visitor/day-flow"'));
  assert.match(await read("../src/app/home/page.page.tsx"), /课后托管与校区服务/u);
  assert.match(content, /index:\s*false/u);
});

test("robots and sitemap expose only indexable public pages", async () => {
  const [robots, sitemap] = await Promise.all([
    read("../public/robots.txt"),
    read("../public/sitemap.xml"),
  ]);

  assert.match(robots, /User-agent:\s*\*/u);
  assert.match(robots, /Allow:\s*\//u);
  assert.match(robots, /Sitemap:\s*https:\/\/www\.enhe-tongxin\.com\/sitemap\.xml/u);

  const locations = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/gu)].map((match) => match[1]);
  assert.deepEqual(locations, [
    "https://www.enhe-tongxin.com/",
    "https://www.enhe-tongxin.com/home",
    "https://www.enhe-tongxin.com/web/visitor/institution",
    "https://www.enhe-tongxin.com/web/visitor/contact",
    "https://www.enhe-tongxin.com/web/visitor/day-flow",
  ]);
  assert.doesNotMatch(sitemap, /\/admin|\/web\/parent|\/web\/staff|\/web\/login|content\//u);
});

test("the opening and the visitor homepage have separate canonical documents", async () => {
  const opening = await read("../src/app/page.page.tsx");
  assert.doesNotMatch(opening, /VisitorRouteView/u);
  const home = await read("../src/app/home/page.page.tsx");
  assert.match(home, /canonical:\s*"\/home"/u);
  assert.match(home, /section="home"/u);
  assert.doesNotMatch(home, /WelcomeFilm/u);
});
