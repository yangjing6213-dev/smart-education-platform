import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("visitor privacy note matches displayed institution photos and demo feedback behavior", async () => {
  const routeView = await readFile(
    new URL("../src/app/web/visitor/route-view.tsx", import.meta.url),
    "utf8",
  );

  assert.match(routeView, /教师团队和校园活动照片由机构提供并确认可公开展示/u);
  assert.match(routeView, /反馈入口仅为本机演示，反馈内容不会送达机构/u);
  assert.doesNotMatch(routeView, /当前暂无可展示的活动或团队照片/u);
});
