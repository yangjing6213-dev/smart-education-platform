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

test("parent task links use a compact triangle separate from loading and disabled states", () => {
  const home = postcss.parse(readFileSync(new URL("../src/pages/parent/home/index.css", import.meta.url), "utf8"));
  const rule = home.nodes.find(node => node.selector === '.parent-task-actions button:not([loading]):not([disabled])::after');
  const style = Object.fromEntries(rule.nodes.map(d => [d.prop, d.value]));
  assert.equal(style.width, "0");
  assert.equal(style.height, "0");
  assert.equal(style["border-left"], "15rpx solid currentColor");
  assert.equal(style["border-right"], "0");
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

test("focusing the family phone reveals its card above the bottom navigation", () => {
  const directory = source("directory/panel.tsx");
  assert.match(directory, /<View id="guardian-contact" className="mini-community-row">\s*<Text className="mini-section-title">我的联系电话/);
  assert.match(directory, /ariaLabel="我的联系电话"[^>]*onFocus=\{\(\) => void Taro\.pageScrollTo\(\{ selector: "#guardian-contact", duration: 0 \}\)\}/);
});
