import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { URL } from "node:url";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("parent summary selects an approved child and renders only that child's summary", async () => {
  const page = await read("../src/pages/parent/learning-summary/index.tsx");
  assert.match(page, /selectParentLearningStudent\(projection, studentId\)/u);
  assert.match(page, /projection\.approvedStudents\.length > 1/u);
  assert.match(page, /setStudentId\(child\.studentId\)/u);
  assert.match(page, /parentSummary\.find\(row => row\.studentId === student\?\.studentId\)/u);
  assert.match(page, /hasRoleAccess\(auth, "PARENT"\)/u);
  assert.match(page, /loadParentLearningSummary/u);
  assert.match(page, /requestParentLearningContact/u);
  assert.doesNotMatch(page, /saveParentLearningControls|学习辅助设置|固定题目练习/u);
});

test("parent learning requests cannot repopulate a hidden page or an old account", async () => {
  const page = await read("../src/pages/parent/learning-summary/index.tsx");
  assert.match(page, /useDidHide\(\(\) => \{\s*generation\.current \+= 1;\s*setProjection\(null\)/u);
  assert.match(page, /if \(request === generation\.current && session\.snapshot === auth\) setProjection\(result\)/u);
  assert.match(page, /useDidShow\(\(\) => void load\(\)\)/u);
});

test("home navigation uses two shrinkable, evenly spaced columns", async () => {
  const styles = await read("../src/pages/parent/home/index.css");
  assert.match(styles, /\.parent-task-actions\s*\{[^}]*display: grid;[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/u);
  assert.match(styles, /\.parent-task-actions button:not\(\[size="mini"\]\)\s*\{[^}]*align-items: center;[^}]*justify-content: center;[^}]*min-height: 96rpx;/u);
});
