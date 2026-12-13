import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import postcss from "postcss";

const app = postcss.parse(readFileSync(new URL("../src/app.css", import.meta.url), "utf8"));
function value(selector, property) {
  let result;
  app.walkRules(rule => {
    if (rule.selectors.includes(selector)) rule.walkDecls(property, d => { result = d.value; });
  });
  return result;
}

test("Mini actions keep primary, danger, busy and compact states distinct", () => {
  assert.equal(value("page", "--action-fill"), "#106149");
  assert.equal(value("page", "--action-danger"), "#9e2e27");
  assert.match(value("page button", "font-family"), /^"Microsoft YaHei"/);
  assert.equal(value("page button.mini-primary", "background-color"), "var(--action-fill)");
  assert.equal(value("page button.mini-danger", "color"), "var(--action-danger)");
  assert.equal(value('page button[size="mini"]', "min-height"), "88rpx");
  assert.equal(value('page button:not([size="mini"])', "min-height"), "104rpx");
  assert.equal(value("page button[disabled]", "background-color"), "var(--action-muted)");
  assert.equal(value("page button[loading]", "background-color"), "var(--action-muted)");
  const home = readFileSync(new URL("../src/pages/visitor/home/index.css", import.meta.url), "utf8");
  assert.match(home, /\.mini-logo-button::after\s*\{[^}]*image\/svg\+xml/);
});

test("parent task links use a compact triangle separate from loading and disabled states", () => {
  const home = postcss.parse(readFileSync(new URL("../src/pages/parent/home/index.css", import.meta.url), "utf8"));
  const rule = home.nodes.find(node => node.selector === '.parent-task-actions button:not([loading]):not([disabled])::after');
  const style = Object.fromEntries(rule.nodes.map(d => [d.prop, d.value]));
  assert.equal(style.width, "0");
  assert.equal(style.height, "0");
  assert.equal(style["border-left"], "15rpx solid currentColor");
  assert.equal(style["border-right"], "0");
});
