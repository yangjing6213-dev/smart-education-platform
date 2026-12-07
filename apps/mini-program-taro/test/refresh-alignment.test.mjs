import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

const ts = createRequire(import.meta.url)("typescript");
const refreshLabel = /^(刷新|重新读取|重新加载|重新获取|重新查询|重试)/u;

function* pageSources(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const url = new URL(entry.name + (entry.isDirectory() ? "/" : ""), directory);
    if (entry.isDirectory()) yield* pageSources(url);
    else if (entry.name.endsWith(".tsx")) yield url;
  }
}

function buttonLabels(node) {
  if (ts.isJsxText(node)) return [node.getText().trim()];
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isJsxExpression(node) && node.expression) return buttonLabels(node.expression);
  if (ts.isConditionalExpression(node))
    return [...buttonLabels(node.whenTrue), ...buttonLabels(node.whenFalse)];
  return [];
}

test("refresh and reload buttons opt in to the shared right alignment across the Mini Program", () => {
  const source = new URL("../src/", import.meta.url);
  const missing = [];
  let checked = 0;
  for (const url of pageSources(source)) {
    const name = url.pathname.slice(source.pathname.length);
    const page = ts.createSourceFile(name, readFileSync(url, "utf8"), ts.ScriptTarget.Latest, true);
    function check(node) {
      if (ts.isJsxElement(node) && node.openingElement.tagName.getText() === "Button") {
        const label = node.children.flatMap(buttonLabels).find(text => refreshLabel.test(text));
        if (label) {
          checked++;
          const className = node.openingElement.attributes.properties.find(
            attr => ts.isJsxAttribute(attr) && attr.name.getText() === "className",
          );
          if (!/\bmini-refresh-button\b/.test(className?.getText() ?? ""))
            missing.push(name + " [" + label + "]");
        }
      }
      ts.forEachChild(node, check);
    }
    check(page);
  }
  assert.ok(checked > 0, "the scan must find rendered refresh controls");
  assert.deepEqual(missing, [], "each data-refresh control should use the common right alignment");
});
