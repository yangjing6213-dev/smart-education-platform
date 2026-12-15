import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { URL } from "node:url";
import postcss from "postcss";

function value(file, selector, property = "border-radius") {
  const css = readFileSync(new URL(`../src/${file}.css`, import.meta.url), "utf8");
  let result;
  postcss.parse(css).walkRules((rule) => {
    if (rule.selectors.includes(selector)) rule.walkDecls(property, (decl) => { result = decl.value; });
  });
  return result;
}

test("Mini content cards share small corners with separate action radii and square nested dividers", () => {
  assert.equal(value("app", "page", "--mini-card-radius"), "12rpx");
  for (const [file, selector] of [
    ["app", ".mini-workspace .mini-community-row"],
    ["organization/organization", ".org-card"],
    ["pages/auth/login/index", ".auth-card"],
    ["pages/visitor/activities/index", ".activities-page .activity-card"],
    ["pages/admin/campus-files/index", ".campus-files-card"],
    ["pages/parent/home/index", ".parent-summary-card"],
    ["pages/staff/workbench/index", ".staff-application-card"],
  ]) {
    assert.equal(value(file, selector), "var(--mini-card-radius)", selector);
  }
  assert.equal(value("pages/admin/campus-files/index", ".campus-files-card", "overflow"), "hidden");
  assert.equal(value("pages/usage-guide/index", ".usage-guide-chapter", "overflow"), "hidden");
  assert.equal(value("app", "page", "--button-radius"), "11PX");
  assert.equal(value("app", "page button"), "var(--button-radius)");
  assert.equal(value("app", 'page button[size="mini"]'), "calc(var(--button-radius) * 0.88)");
  assert.equal(value("app", "page button::after"), "0");
  assert.equal(value("pages/auth/login/index", ".auth-page .auth-submit"), "var(--button-radius)");
  assert.equal(value("app", ".mini-workspace .mini-community-row .mini-community-row"), "0");
  assert.equal(value("pages/visitor/public-info", ".public-info-section .public-info-card"), "0");
});
