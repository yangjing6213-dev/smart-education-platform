import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { setImmediate } from "node:timers";
import vm from "node:vm";
import test from "node:test";
import { InviteSession } from "../src/auth/invite-session.ts";
import * as roles from "../src/auth/role-gate.ts";
import * as community from "../../../packages/contracts/src/website-community.ts";

const ts = createRequire(import.meta.url)("typescript");
const source = await readFile(new URL("../src/community/panel.tsx", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.ReactJSX,
    target: ts.ScriptTarget.ES2022,
    esModuleInterop: true,
  },
}).outputText;
const campus = "00000000-0000-4000-8000-000000000101";
const teacher = {
  id: "00000000-0000-4000-8000-000000000201",
  campus_id: campus,
  name: "合成老师",
  education: "合成学历",
  position: "合成岗位",
  specialties: "合成专长",
  status: "DRAFT",
  version: 7,
  has_photo: false,
};
const projection = { campuses: [{ id: campus, name: "合成校区" }], teachers: [teacher], reviews: [] };
const pngBytes = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==", "base64");

// Only the React/Taro host and network boundary are simulated. The component,
// role gate, response contract and authenticated binary client execute unchanged.
async function mount({ unavailable = false, cancel = false, size = pngBytes.length, deferPicker = false, deferFileRead = false } = {}) {
  const slots = [], effects = [], cleanups = [], choices = [], fileReads = [], pendingFileReads = [], uploads = [], events = {};
  const bytes = vm.runInNewContext(`Uint8Array.from(${JSON.stringify([...pngBytes])}).buffer`);
  const pickerResult = Promise.withResolvers();
  let holdNextIdentity = false, heldIdentity, selected = campus;
  const ownerPage = { route: "pages/admin/community/index" };
  let currentPage = ownerPage;
  let cursor = 0, tree, stored = { accessToken: "q".repeat(43), expiresAt: "2099-12-31T00:00:00Z" };
  const session = new InviteSession({
    baseUrl: "http://127.0.0.1:4317",
    allowLocalHttp: true,
    sessionStore: { load: () => stored, save: value => { stored = value; }, clear: () => { stored = null; } },
    request: async (url, options) => {
      const path = new URL(url).pathname;
      if (path === "/me") {
        if (holdNextIdentity) {
          holdNextIdentity = false;
          heldIdentity = Promise.withResolvers();
          await heldIdentity.promise;
        }
        return { statusCode: 200, data: { data: {
        actor_id: "00000000-0000-4000-8000-000000000301",
        display_name: "合成管理员",
        memberships: [{ status: "ACTIVE", capabilities: ["memberships:manage", "content:publish"] }],
      } } };
      }
      if (path === "/admin/community") return unavailable ? { statusCode: 503, data: {} } : { statusCode: 200, data: { data: projection } };
      uploads.push({ path, ...options });
      return { statusCode: 201, data: { data: { saved: true } } };
    },
  });
  const hooks = {
    useState(value) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = typeof value === "function" ? value() : value;
      return [slots[i], next => { slots[i] = typeof next === "function" ? next(slots[i]) : next; }];
    },
    useRef(value) { return slots[cursor++] ??= { current: value }; },
    useEffect(effect, deps) {
      const i = cursor++;
      if (!slots[i] || deps.some((value, n) => !Object.is(value, slots[i].deps[n]))) {
        slots[i] = { deps };
        effects.push(() => cleanups.push(effect()));
      }
    },
  };
  const taro = {
    useDidShow(callback) { events.show = callback; },
    useDidHide(callback) { events.hide = callback; },
    useUnload(callback) { events.unload = callback; },
    getCurrentPages: () => [currentPage],
    chooseMessageFile: async options => {
      choices.push(options);
      if (deferPicker) { events.hide?.(); await pickerResult.promise; }
      if (cancel) throw new Error("chooseMessageFile:fail cancel");
      return { tempFiles: [{ path: "synthetic://chat/logo.png", name: "合成LOGO.png", type: "image", size }] };
    },
    getFileSystemManager: () => ({ readFile: options => {
      fileReads.push(options.filePath);
      if (deferFileRead) pendingFileReads.push(options);
      else options.success({ data: bytes });
    } }),
  };
  const jsx = (type, props) => ({ type, props });
  const modules = {
    react: hooks,
    "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "Fragment" },
    "@tarojs/taro": taro,
    "../assets/tongxin-reading.png": "tongxin-reading.png",
    "@tarojs/components": Object.fromEntries(["Button", "Input", "Picker", "Switch", "Text", "Textarea", "View"].map(type => [type, type])),
    "../components/operation-inbox": {OperationInbox:"OperationInbox"},
    "../directory/people-search": { MiniPeopleSearch: "MiniPeopleSearch" },
    "../auth/runtime-session": { useOrganizationPageSession: () => Object.assign(session, {brand:{name:"模拟机构",logo:""}}) },
    "../auth/role-gate": roles,
    "../campus/current-campus": { selectedCampus: () => selected },
    "./client": { communityId: () => assert.fail("Photo selection must not create a teacher") },
    "../../../../packages/contracts/src/website-community": community,
  };
  const module = { exports: {} };
  vm.runInNewContext(compiled, {
    module, exports: module.exports,
    require: name => { assert(Object.hasOwn(modules, name), name); return modules[name]; },
  });
  function render() {
    cursor = 0;
    tree = module.exports.CommunityPanel();
    for (const effect of effects.splice(0)) effect();
  }
  function nodes(node) {
    if (!node || typeof node !== "object") return [];
    if (Array.isArray(node)) return node.flatMap(nodes);
    return [node, ...nodes(node.props.children)];
  }
  function text(node) {
    if (node == null) return "";
    if (typeof node !== "object") return String(node);
    if (Array.isArray(node)) return node.map(text).join("");
    return text(node.props.children);
  }
  async function flush() { await new Promise(resolve => setImmediate(resolve)); render(); }
  render(); events.show?.(); await flush();
  return {
    choices, fileReads, uploads, bytes, text: () => text(tree),
    sessionStatus: () => session.snapshot.status,
    holdIdentity() { holdNextIdentity = true; },
    show() { events.show?.(); },
    leave() { currentPage = { route: "pages/account/index" }; events.hide?.(); },
    unload() { events.unload?.(); for (const cleanup of cleanups) cleanup?.(); },
    switchIdentity() { stored = { ...stored, accessToken: "z".repeat(43) }; },
    switchCampus() { selected = "00000000-0000-4000-8000-000000000102"; },
    completePicker() { pickerResult.resolve(); },
    completeFileRead(success) {
      const pending = pendingFileReads.shift(); assert(pending);
      if (success) pending.success({ data: bytes }); else pending.fail();
    },
    async releaseIdentity() { assert(heldIdentity); heldIdentity.resolve(); await flush(); },
    flush,
    async choose() {
      const teachers = nodes(tree).find(node => node.type === "Button" && text(node) === "教师团队");
      assert(teachers && !teachers.props.disabled);
      teachers.props.onClick(); await flush();
      const button = nodes(tree).find(node => node.type === "Button" && /PNG/u.test(text(node)));
      assert(button && !button.props.disabled, "The managed teacher must expose the photo picker");
      button.props.onClick(); await flush();
    },
  };
}

test("teacher photo picker includes chat images and files and uploads cross-realm PNG bytes with record version", async () => {
  const view = await mount();
  await view.choose();
  assert.equal(view.choices.length, 1);
  assert.equal(view.choices[0].type, "all", "type=file excludes the PNG images users sent in WeChat chats");
  assert.equal(view.choices[0].count, 1);
  assert.equal(Object.hasOwn(view.choices[0], "extension"), false, "extension filtering only applies to the excluded file-only mode");
  assert.equal(view.bytes instanceof ArrayBuffer, false);
  assert.equal(view.uploads.length, 1);
  assert.equal(view.uploads[0].path, "/admin/community/teachers/" + teacher.id + "/photo");
  assert.equal(view.uploads[0].headers["Content-Type"], "image/png");
  assert.equal(view.uploads[0].headers["X-Record-Version"], "7");
  assert.equal(view.uploads[0].data, view.bytes);
  assert.deepEqual(Buffer.from(view.uploads[0].data), pngBytes);
  assert.match(view.text(), /照片已保存/u);
  assert.match(view.text(), /从微信聊天选PNG/u);
});

test("cancelling the native chat picker does not read a file or upload", async () => {
  const view = await mount({ cancel: true });
  await view.choose();
  assert.equal(view.fileReads.length, 0);
  assert.equal(view.uploads.length, 0);
  assert.doesNotMatch(view.text(), /照片已保存/u);
});

test("an oversized selected chat image is refused before filesystem read or upload", async () => {
  const view = await mount({ size: 3145729 });
  await view.choose();
  assert.equal(view.fileReads.length, 0);
  assert.equal(view.uploads.length, 0);
  assert.match(view.text(), /不超过 3 MB 的 PNG/u);
});

test("both native picker/show orders upload once for the same visible owner and preserve the result", async t => {
  for (const order of ["show-first", "result-first"]) {
    const view = await mount({ deferPicker: true });
    await view.choose();
    view.holdIdentity();
    if (order === "show-first") view.show();
    const beforeResult = view.sessionStatus();
    view.completePicker();
    await view.flush();
    const duringRestore = { session: view.sessionStatus(), fileReads: view.fileReads.length, uploads: view.uploads.length, message: view.text() };
    if (order === "result-first") {
      assert.equal(view.uploads.length, 0, "A picker result cannot upload before its page is visible again");
      view.show();
    }
    if (view.sessionStatus() === "CHECKING") {
      assert.equal(view.uploads.length, 0, "An unfinished identity refresh must never authorize an upload");
      await view.releaseIdentity();
    }
    await view.flush();
    t.diagnostic(JSON.stringify({ order, beforeResult, duringRestore, afterRestore: { session: view.sessionStatus(), uploads: view.uploads.length, message: view.text() } }));
    assert.equal(view.uploads.length, 1, "The selected PNG must upload once after its original owner returns");
    assert.match(view.text(), /照片已保存/u);
  }
});

test("leaving or unloading the original page rejects a late native picker result", async () => {
  for (const resultFirst of [false, true]) for (const exit of ["leave", "unload"]) {
    const view = await mount({ deferPicker: true });
    await view.choose();
    if (resultFirst) { view.completePicker(); await view.flush(); }
    view[exit]();
    if (!resultFirst) view.completePicker();
    await view.flush();
    assert.equal(view.fileReads.length, 0, exit + " must discard the late path before file read");
    assert.equal(view.uploads.length, 0, exit + " must not upload");
  }
});

test("both native cancel/show orders release the picker without reading or uploading", async () => {
  for (const order of ["show-first", "result-first"]) {
    const view = await mount({ cancel: true, deferPicker: true });
    await view.choose();
    if (order === "show-first") view.show();
    view.completePicker(); await view.flush();
    if (order === "result-first") { view.show(); await view.flush(); }
    assert.equal(view.fileReads.length, 0);
    assert.equal(view.uploads.length, 0);
    assert.doesNotMatch(view.text(), /照片已保存/u);
    await view.choose(); view.show(); await view.flush();
    assert.equal(view.choices.length, 2, "Cancelling must release busy state and allow another selection");
    assert.equal(view.fileReads.length, 0);
    assert.equal(view.uploads.length, 0);
  }
});

test("changing the saved account or selected campus rejects a late native picker result", async () => {
  for (const change of ["switchIdentity", "switchCampus"]) {
    const view = await mount({ deferPicker: true });
    await view.choose();
    view[change]();
    view.show();
    view.completePicker();
    await view.flush();
    assert.equal(view.fileReads.length, 0, change + " must discard the late path before file read");
    assert.equal(view.uploads.length, 0, change + " must not upload");
  }
});

test("late filesystem success or failure cannot upload or overwrite a changed photo owner", async () => {
  for (const success of [true, false]) for (const change of ["leave", "unload", "switchIdentity", "switchCampus"]) {
    const view = await mount({ deferPicker: true, deferFileRead: true });
    await view.choose(); view.show(); view.completePicker(); await view.flush();
    assert.equal(view.fileReads.length, 1);
    assert.equal(view.uploads.length, 0);
    view[change]();
    const previous = view.text();
    view.completeFileRead(success); await view.flush();
    assert.equal(view.uploads.length, 0, change + " must refuse the late filesystem callback");
    assert.equal(view.text(), previous, change + " must not receive a stale success or error message");
  }
});

test("the administrator only sees a cleared review queue after a successful scoped read", async () => {
  const offline = await mount({ unavailable: true });
  assert.doesNotMatch(offline.text(), /暂无待审核|0 条待审核/u);
  assert.match(offline.text(), /待审核数量未能确认/u);
  const ready = await mount();
  assert.match(ready.text(), /本校区暂无待审核的家长评价/u);
  assert.doesNotMatch(ready.text(), /新增老师资料|审核说明/);
});
