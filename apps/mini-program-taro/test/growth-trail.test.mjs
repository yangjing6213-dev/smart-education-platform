import { URL } from "node:url";
import { setImmediate } from "node:timers";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { staffEntries } from "../src/components/staff-menu.ts";
import { blocksToDelta, deltaToBlocks } from "../src/trail/blocks.ts";

const src = (name) => readFileSync(new URL("../src/" + name, import.meta.url), "utf8");
const photo = "462721ad-3be9-4025-84b3-3bd410bf96ad";
const video = "462721ad-3be9-4025-84b3-3bd410bf96ae";

test("教师按服务进入分包，家长有独立的阅读入口", () => {
  const entry = (services) =>
    staffEntries(services, false, false, true).filter(([, title]) => title === "今日成长轨迹");
  assert.deepEqual(entry([]), []);
  assert.deepEqual(entry(["/web/staff/growth-trail"]), [["/trail/index", "今日成长轨迹"]]);
  assert.match(src("pages/parent/home/index.tsx"), /\/trail\/index/);
  assert.match(src("pages/parent/home/index.tsx"), /<TrailInboxCard role="parent"/);
  assert.match(src("app.config.ts"), /root:\s*"trail"/);
});

test("消息入口复用成长轨迹分包，直接定位有效笔记且不向主包引入编辑器", () => {
  const inbox = src("components/trail-inbox.tsx");
  assert.doesNotMatch(inbox, /growth-trail-client|\/trail\/(?:editor|reader)|[gs]etStorage/u);
  const page = src("trail/index.tsx");
  assert.match(page, /params\.id/u);
  assert.match(page, /board\.start\(trailId\(id\) \? id : ""\)/u);
});
test("原生编辑器的字体、底色、分隔线、表情和私有附件与网页正文双向兼容", () => {
  const blocks = [
    {
      type: "text",
      text: "今日成长轨迹 🌱\n",
      size: 22,
      bold: true,
      color: "#226611",
      background: "#ffeebb",
    },
    { type: "divider" },
    { type: "image", id: photo },
    { type: "text", text: "一起读书" },
    { type: "video", id: video },
  ];
  const paths = new Map([
    [photo, "wxfile://sample1"],
    [video, "wxfile://sample2"],
  ]);
  const delta = blocksToDelta(blocks, paths);
  const parsed = deltaToBlocks(
    delta,
    new Map([
      ["wxfile://sample1", blocks[2]],
      ["wxfile://sample2", blocks[4]],
    ]),
  );
  assert.deepEqual(parsed.blocks, blocks);
  assert.deepEqual(parsed.pending, []);
});
test("剪贴板外部链接不会自动下载或持久化，未上传的本地图片可识别", () => {
  const result = deltaToBlocks(
    {
      ops: [
        {
          insert: "题目",
          attributes: { link: "https://invalid.example", color: "red", bold: true },
        },
        { insert: { image: "wxfile://temp" } },
        { insert: { image: "https://invalid.example/image.jpg" } },
        { insert: "\n" },
      ],
    },
    new Map(),
  );
  assert.deepEqual(result.blocks, [{ type: "text", text: "题目", bold: true }]);
  assert.deepEqual(result.pending, ["wxfile://temp"]);
  assert.equal(result.unsupported, true);
});

test("a native video label survives a photo, a styled paragraph, and reopening the note", () => {
  const id = video,
    marker = "【🎬 视频 1】";
  const blocks = [
    { type: "image", id: photo },
    { type: "text", text: "看一看", bold: true },
    { type: "video", id },
  ];
  const urls = new Map([
    [photo, "http://tmp/class.png"],
    [video, marker],
  ]);
  const delta = blocksToDelta(blocks, urls);
  assert.deepEqual(delta.ops[2], { insert: marker });
  assert.deepEqual(
    deltaToBlocks(
      delta,
      new Map([
        [urls.get(photo), blocks[0]],
        [marker, blocks[2]],
      ]),
    ).blocks,
    blocks,
  );
  assert.deepEqual(deltaToBlocks({ ops: [{ insert: marker }] }, new Map()).blocks, [
    { type: "text", text: marker },
  ]);
});

test("本地预览失效后，照片和视频的重新加载会读取授权副本，并在卸载时释放", async () => {
  const { createRequire } = await import("node:module");
  const { runInNewContext } = await import("node:vm");
  const ts = createRequire(import.meta.url)("typescript");
  const { outputText } = ts.transpileModule(src("trail/reader.tsx"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  for (const type of ["image", "video"]) {
    let cursor = 0,
      effect;
    const state = [],
      calls = [],
      released = [];
    const jsx = (tag, props) => ({ tag, ...props });
    const modules = {
      "react/jsx-runtime": { jsx, jsxs: jsx },
      "@tarojs/components": { Image: "image", Video: "video", Button: "button" },
      react: {
        useEffect: (fn) => {
          effect = fn;
        },
        useState: (initial) => {
          const i = cursor++;
          if (i === state.length) state.push(initial);
          return [
            state[i],
            (next) => {
              state[i] = typeof next === "function" ? next(state[i]) : next;
            },
          ];
        },
      },
      "./files": { releaseDownload: (path) => released.push(path) },
    };
    const exports = {};
    runInNewContext(outputText, { exports, require: (key) => modules[key] ?? {} });
    const session = {
      async downloadTrailMedia(id) {
        calls.push(id);
        if (calls.length === 1) throw new Error("offline");
        return "authorized-copy";
      },
    };
    const [child] = exports.JournalContent({
      session,
      content: [{ type, id: "attachment" }],
      paths: new Map([["attachment", "local-preview"]]),
    }).children;
    const render = () => {
      cursor = 0;
      return child.tag(child);
    };
    const preview = render();
    effect();
    assert.equal(preview.src, "local-preview");
    assert.deepEqual(calls, []);
    preview.onError();
    for (let n = 1; n <= 2; n++) {
      const retry = render();
      assert.equal(retry.tag, "button");
      retry.onClick();
      render();
      const cleanup = effect();
      await new Promise((resolve) => setImmediate(resolve));
      assert.equal(calls.length, n);
      if (n === 2) assert.equal(render().src, "authorized-copy");
      cleanup();
    }
    assert.deepEqual(calls, ["attachment", "attachment"]);
    assert.deepEqual(released, ["authorized-copy"]);
  }
});
