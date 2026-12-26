import { URL } from "node:url";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (source) => readFileSync(new URL("../src/" + source, import.meta.url), "utf8");

test("parent routes keep native choices without preset editors or personal shortcuts", () => {
  const routes = Array.from(
    read("app.config.ts").matchAll(/"(pages\/parent\/[^"]+\/index)"/gu),
    ([, route]) => route + ".tsx",
  );
  assert.ok(routes.includes("pages/parent/home/index.tsx"));
  assert.doesNotMatch(read("pages/parent/home/index.tsx"), /<Picker\b/u);
  assert.ok(!routes.includes("pages/parent/learning/index.tsx"));
  const shared = [
    "pages/account/index.tsx",
    "pages/organization/index.tsx",
    "community/panel.tsx",
    "trail/index.tsx",
  ];
  for (const path of [...routes, ...shared]) {
    assert.doesNotMatch(
      read(path),
      /自定义|choice-tools|CustomOption|SupplyPanel|编辑选项|添加常用项/u,
      path,
    );
  }
  for (const form of [
    "binding",
    "child-monthly",
    "leave",
    "pickup",
    "privacy",
  ]) {
    const path = "pages/parent/" + form + "/index.tsx";
    assert.ok(routes.includes(path));
    assert.match(read(path), /<Picker\b/u);
  }
});

test("free relation fields stay in the staff and administrator parts of the shared directory", () => {
  const file = read("directory/panel.tsx");
  const main = file.slice(0, file.indexOf("function StudentForm("));
  assert.ok(main.includes('role === "parent" && data.guardian_contact'));
  assert.doesNotMatch(main, /自定义/u);
  assert.match(main, /role === "admin" \? \([\s\S]{0,1900}<NewAccount\b/u);
  assert.match(main, /role !== "parent" \? \([\s\S]{0,420}<StudentForm\b/u);
  const supplies = read("components/supply-panel.tsx");
  assert.match(supplies, /<CustomChoicePicker label="物资"/u);
  assert.match(read("components/custom-choice-picker.tsx"), /range=\{\[\.\.\.options, "自定义选项"\]/u);
});
