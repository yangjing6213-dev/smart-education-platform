import { URL } from "node:url";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const repo = new URL("../../../", import.meta.url);
const source = (path) => readFileSync(new URL(path, repo), "utf8");

test("each authenticated workbench can reach its usage guide", () => {
  assert.match(source("apps/user-web/src/app/web/parent/home/page.page.tsx"), /<ParentHomePanel\s*\/>/u);
  assert.match(source("apps/user-web/src/app/web/parent/home/parent-home-panel.tsx"), /<FamilyServices>/u);
  const links = [
    ["apps/user-web/src/app/web/account/account-panel.tsx", "/web/usage-guide"],
    ["apps/user-web/src/app/web/staff/staff-navigation.tsx", "/web/usage-guide"],
    ["apps/admin-web/src/app/admin-routes.ts", "/admin/usage-guide"],
    ["apps/mini-program-taro/src/pages/parent/home/index.tsx", "/pages/usage-guide/index"],
    ["apps/mini-program-taro/src/components/staff-menu.ts", "/pages/usage-guide/index"],
    ["apps/mini-program-taro/src/community/panel.tsx", "/pages/usage-guide/index"],
  ];
  const config = source("apps/mini-program-taro/src/app.config.ts");
  assert.match(config, /root: "pages\/usage-guide", pages: \["index"\]/u);
  assert.match(source("apps/mini-program-taro/config/index.ts"), /"pages\/usage-guide\/assets"/u);
  assert.match(source("apps/mini-program-taro/src/pages/usage-guide/index.tsx"), /"\/pages\/usage-guide\/assets\/"/u);
  for (const [path, target] of links) {
    assert(source(path).includes(target), path + " should link to " + target);
  }
});

test("usage guide routes use their existing authentication boundary", () => {
  const routes = [
    ["apps/user-web/src/app/web/usage-guide/page.page.tsx", /await requireWebsiteIdentity\(\)/u],
    ["apps/admin-web/src/app/admin/usage-guide/page.page.tsx", /<AdminShell currentPath="\/admin\/usage-guide">/u],
    ["apps/mini-program-taro/src/pages/usage-guide/index.tsx", /await inviteSession\.restore\(\)/u],
  ];
  for (const [path, guard] of routes) {
    assert(existsSync(new URL(path, repo)), path + " should exist");
    assert.match(source(path), guard);
  }
});

test("both operating guides have the complete role contents used by the pages", async () => {
  const { renderUsageGuideMarkdown } = await import(
    new URL("packages/contracts/src/usage-guide.ts", repo)
  );
  const { WEBSITE_USAGE_GUIDES } = await import(
    new URL("packages/contracts/src/website-usage-guide.ts", repo)
  );
  const { MINI_USAGE_GUIDES } = await import(
    new URL("packages/contracts/src/mini-usage-guide.ts", repo)
  );
  for (const [surface, document, guide] of [
    ["网站", "website", WEBSITE_USAGE_GUIDES],
    ["微信小程序", "mini-program", MINI_USAGE_GUIDES],
  ]) {
    assert.deepEqual(Object.keys(guide).sort(), ["admin", "parent", "staff"]);
    for (const sections of Object.values(guide)) {
      assert(sections.length >= 8, surface + " should cover the common work for every role");
      assert.equal(new Set(sections.map(section => section.title)).size, sections.length);
      for (const section of sections) {
        assert(section.steps.length >= 2 && section.result.trim());
      }
    }
    assert.equal(source("docs/user-guides/" + document + ".md").replaceAll("\r\n", "\n"),
      renderUsageGuideMarkdown(surface, guide));
  }
});

test("each role has actual operating screenshots in the published guide and its matching manual", async () => {
  for (const [document, file, constant] of [
    ["website", "website-usage-guide", "WEBSITE_USAGE_GUIDES"],
    ["mini-program", "mini-usage-guide", "MINI_USAGE_GUIDES"],
  ]) {
    const { [constant]: guide } = await import(new URL("packages/contracts/src/" + file + ".ts", repo));
    const markdown = source("docs/user-guides/" + document + ".md");
    for (const [role, sections] of Object.entries(guide)) {
      const pictures = sections.flatMap(section => section.screenshot ? [section.screenshot] : []);
      assert(pictures.length >= 2, document + " should show the workbench and a task for " + role);
      for (const { file: image, alt } of pictures) {
        const png = document === "mini-program";
        assert.match(image, png ? /^[a-z]+(?:-[a-z]+)+\.png$/u : /^[a-z]+(?:-[a-z]+)+\.webp$/u);
        assert(alt.trim());
        const relative = "screenshots/" + document + "/" + image;
        assert(markdown.includes("![" + alt + "](./" + relative + ")"));
        const bytes = readFileSync(new URL("docs/user-guides/" + relative, repo));
        if (png) {
          assert(bytes.readUInt32BE(16) >= 640, image + " must stay legible on a high-density display");
          assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
        } else {
          assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
          assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
        }
      }
    }
  }
});
