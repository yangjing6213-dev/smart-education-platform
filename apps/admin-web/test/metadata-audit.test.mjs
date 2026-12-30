import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { URL } from "node:url";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("admin pages stay out of search indexes and use the production workspace title", async () => {
  const [layout, shell] = await Promise.all([
    read("../src/app/layout.page.tsx"),
    read("../src/app/admin-shell.tsx"),
  ]);

  assert.match(layout, /robots:\s*\{\s*index:\s*false,\s*follow:\s*false\s*\}/u);
  assert.match(layout, /default:\s*["']同芯学园机构管理工作台["']/u);
  assert.doesNotMatch(layout, /迁移预览/u);
  assert.doesNotMatch(shell, /迁移预览/u);
});
