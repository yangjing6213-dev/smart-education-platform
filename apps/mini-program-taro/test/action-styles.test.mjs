import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { URL } from "node:url";
import postcss from "postcss";

const app = postcss.parse(readFileSync(new URL("../src/app.css", import.meta.url), "utf8"));
function value(selector, property, media) {
  let result;
  app.walkRules(rule => {
    if (rule.parent.params === media && rule.selectors.includes(selector)) rule.walkDecls(property, d => { result = d.value; });
  });
  return result;
}

test("Mini actions keep primary, danger, busy and compact states distinct", () => {
  assert.equal(value("page", "--action-fill"), "#106149");
  assert.equal(value("page", "--action-danger"), "#5d2420");
  assert.match(value("page button", "font-family"), /^"Microsoft YaHei"/);
  assert.equal(value("page", "--button-bg"), "#a3d43e");
  assert.equal(value("page", "--button-ink"), "#173b2d");
  assert.equal(value("page button", "background-color"), "var(--button-bg)");
  assert.equal(value("page button", "color"), "var(--button-ink)");
  assert.equal(value("page button.mini-primary", "font-weight"), "700");
  for (const state of ["att-selected", "att-calendar-selected", "staff-menu-active", "mini-tab-current", "dock-active", "flow-step-active", "is-checked", "parent-child-option-active"]) {
    assert.match(value("page button." + state, "box-shadow"), /^inset /);
  }
  assert.equal(value("page button.mini-danger", "color"), "var(--action-danger)");
  assert.equal(value('page button[size="mini"]', "min-height"), "88rpx");
  assert.equal(value('page button[size="mini"]', "min-height", "(max-width: 374PX)"), "44PX");
  assert.equal(value('page button:not([size="mini"])', "min-height"), "104rpx");
  assert.equal(value("page button[disabled]", "color"), "var(--action-muted)");
  assert.equal(value("page button[loading]", "color"), "var(--action-muted)");
  const home = readFileSync(new URL("../src/pages/visitor/home/index.css", import.meta.url), "utf8");
  assert.doesNotMatch(home, /\.mini-(?:logo-button|home-link)::after|\.mini-play-(?:toggle|mark)/);
  assert.match(home, /\.mini-home-login::after\s*\{[^}]*image\/svg\+xml/);
});

test("route styles cannot override the shared Mini button surface", () => {
  const src = new URL("../src/", import.meta.url);
  const props = ["background-color", "border-radius"];
  for (const prop of props) {
    const rule = app.nodes.find(node => node.selector === "page button" && node.nodes.some(d => d.prop === prop));
    assert(rule.nodes.find(d => d.prop === prop).important, prop);
  }
  for (const file of readdirSync(src, { recursive: true }).filter(file => file.endsWith(".css") && file !== "app.css")) {
    postcss.parse(readFileSync(new URL(file, src), "utf8")).walkDecls(d => {
      if (d.important && (props.includes(d.prop) || d.prop === "background") &&
          d.parent.selectors?.some(selector => /\bbutton\b/.test(selector) && !selector.includes("::"))) {
        assert.fail(file + " overrides the shared surface at " + d.parent.selector);
      }
      assert(!["--button-bg", "--button-radius"].includes(d.prop), file);
    });
  }
});

test("parent task navigation keeps outlines and decorative markers clear of the button text", () => {
  const home = postcss.parse(readFileSync(new URL("../src/pages/parent/home/index.css", import.meta.url), "utf8"));
  const rule = home.nodes.find(node => node.selector === '.parent-task-actions button::after');
  assert.equal(rule.nodes.find(node => node.prop === 'border').value, '0');
  for (const file of ["pages/parent/home/index", "community/dashboard", "pages/staff/workbench/index"]) {
    const css = readFileSync(new URL(`../src/${file}.css`, import.meta.url), "utf8");
    assert.doesNotMatch(css, /border-left(?:-color)?:[^;]*#ffcf58/i);
  }
});

const source = file => readFileSync(new URL("../src/" + file, import.meta.url), "utf8");

test("the family menu and pickup refresh action leave room for the next field", () => {
  assert.match(source("pages/parent/home/index.css"), /\.parent-learning-page \.mini-people-search\s*\{[^}]*margin-top:\s*20rpx/);
  assert.match(source("pages/staff/pickup/index.css"), /\.staff-pickup-incidents \.mini-refresh-button\s*\{[^}]*margin-bottom:\s*20rpx/);
});

test("the contact phone and remove action share a spaced column", () => {
  assert.match(source("directory/panel.tsx"), /v\.contacts\.map\(\(c, i\) => \(\s*<View key=\{i\} className="mini-class-group">/);
  assert.equal(value(".mini-class-group", "display"), "flex");
  assert.equal(value(".mini-class-group", "flex-direction"), "column");
  assert.ok(parseFloat(value(".mini-class-group", "gap")) >= 16);
});

test("editing a time or a campus form moves floating actions into normal flow", () => {
  assert.match(source("pages/staff/arrivals/index.tsx"), /draft \? "mini-primary" : "mini-primary arrivals-submit"/);
  const arrivals = source("pages/staff/arrivals/index.css");
  assert.match(arrivals, /@media\s*\(min-height:\s*540PX\)\s*\{\s*\.arrivals-submit\s*\{\s*position:\s*sticky/u);
  assert.equal(arrivals.match(/position:\s*sticky/g)?.length, 1);
  const community = source("community/panel.tsx");
  assert.match(community, /hasRoleAccess\(identity, "ADMIN"\)/u);
  assert.match(community, /className=\{mode !== "overview" \? "community-mini campus-form-open"/u);
  assert.match(source("community/dashboard.css"), /\.campus-form-open \.mini-dock\s*\{[^}]*position:\s*static/);
});

test("管理员搜索紧跟当前校区，避免与概览底部导航重叠", () => {
  const panel = source("community/panel.tsx");
  const campus = panel.indexOf("</Picker>");
  const search = panel.indexOf('<MiniPeopleSearch role="ADMIN"');
  const summary = panel.indexOf('className="campus-today"');
  assert.ok(campus > 0 && campus < search && search < summary);
  assert.equal(panel.match(/<MiniPeopleSearch role="ADMIN"/gu)?.length, 1);
});

test("account, directory search and daily date controls allow for native rounding", () => {
  for (const [file, selector] of [
    ["pages/account/index.css", ".account-form"],
    ["directory/people-search.css", ".mini-people-search-form"],
    ["pages/staff/daily-report/index.css", ".daily-date-row"],
  ]) {
    let gap;
    postcss.parse(source(file)).walkRules(selector, rule => {
      rule.walkDecls("gap", decl => { gap = decl.value; });
    });
    assert.equal(gap, "16rpx", selector);
  }
});

test("family profile has no editable phone card and still displays authorized contacts", () => {
  const directory = source("directory/panel.tsx");
  assert.doesNotMatch(directory, /guardian-contact|我的联系电话|保存联系电话/u);
  assert.match(directory, /绑定家长：[\s\S]+紧急联系人：/u);
});

test("小屏作业和班级笔记的工具按钮不会被二次缩放", () => {
  const sheet = postcss.parse(source("trail/index.css"));
  const heights = [];
  sheet.walkRules(rule => {
    if (rule.selectors.includes('.journal .journal-card button[size="mini"]')) {
      rule.walkDecls("min-height", decl => heights.push(decl.value));
    }
  });
  assert.ok(heights.length > 0);
  for (const rolePage of [".arrivals-page", ".notice-author"]) {
    const selector = "page .staff-surface" + rolePage + " button:not([hidden])";
    assert.equal(value(selector, "min-width"), "44PX");
    assert.equal(value(selector, "min-height"), "max(44PX, 96rpx)");
  }
  assert.match(source("trail/index.css"), /\.journal-back[^{]+\{[^}]+min-height:[^;]*44PX/);
  assert.match(source("trail/index.css"), /\.journal-secondary button[^{}]+\{[^}]*min-width:\s*44PX/);
  for (const height of heights) assert.match(height, /\b44PX\b/);
  assert.match(source("pages/visitor/day-flow/index.css"),
    /\.day-flow-page \.mini-home-header button\.mini-home-return\s*\{[^}]*min-height:[^;]*44PX/);
});

test("Parent home illustration and date use the full-width return button gutters", () => {
  const home = postcss.parse(readFileSync(new URL("../src/pages/parent/home/index.css", import.meta.url), "utf8"));
  let gutter;
  home.walkRules(".parent-learning-page", rule => {
    rule.walkDecls("padding", decl => { gutter = decl.value.split(/\s+/)[1]; });
  });
  assert.equal(gutter, "26rpx");
  assert.equal(value('page button.parent-return:not([size="mini"])', "width"), "calc(100vw - 52rpx)");
});
