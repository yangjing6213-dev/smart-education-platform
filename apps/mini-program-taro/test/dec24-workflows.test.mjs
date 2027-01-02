import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import { setImmediate } from "node:timers/promises";
import test from "node:test";
import { purchaseCents, saveSupply } from "../src/supplies/supply-workflow.ts";
import * as blocks from "../src/trail/blocks.ts";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const uuid = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const src = (file) => readFileSync(new URL("../src/" + file, import.meta.url), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));

// Run the actual page with an isolated platform transport and native UI callbacks.
async function page(file, exportName, props, fixture) {
  let cursor = 0,
    tree;
  const slots = [],
    effects = [],
    life = {};
  const hooks = {
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = typeof initial === "function" ? initial() : initial;
      return [
        slots[i],
        (value) => {
          slots[i] = typeof value === "function" ? value(slots[i]) : value;
        },
      ];
    },
    useRef(initial) {
      const i = cursor++;
      return (slots[i] ??= { current: initial });
    },
    useEffect(fn, deps) {
      const i = cursor++;
      const prior = slots[i];
      if (!prior || !deps || deps.length !== prior.deps?.length ||
          deps.some((v, key) => !Object.is(v, prior.deps[key]))) {
        const next = { deps };
        slots[i] = next;
        effects.push(() => {
          prior?.dispose?.();
          next.dispose = fn();
        });
      }
    },
  };
  const tag = (type, props) => ({ type, props: props ?? {} });
  const exported = {};
  vm.runInNewContext(
    ts.transpileModule(src(file), {
      compilerOptions: {
        jsx: ts.JsxEmit.ReactJSX,
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText,
    {
      exports: exported,
      setInterval(fn) {
        fixture.poll = fn;
        return 1;
      },
      clearInterval() {
        fixture.poll = undefined;
      },
      require: (name) => {
        if (name === "react") return hooks;
        if (name === "./review") return { Deadline: "Deadline" };
        if (name === "./reader") return { JournalContent: "JournalContent" };
        if (name === "./blocks") return blocks;
        if (name === "./files") return fixture.files;
        if (name === "react/jsx-runtime") return { jsx: tag, jsxs: tag, Fragment: "fragment" };
        if (name === "@tarojs/components")
          return new Proxy({}, { get: (_, property) => String(property) });
        if (name === "@tarojs/taro")
          return {
            __esModule: true,
            default: fixture.native,
            useDidShow(fn) {
              life.show = fn;
            },
            useDidHide(fn) {
              life.hide = fn;
            },
            useRouter: () => ({ params: fixture.params ?? {} }),
          };
        if (name.endsWith("auth/runtime-session"))
          return { useOrganizationPageSession: () => fixture.session };
        if (name.endsWith("auth/role-gate"))
          return { hasRoleAccess: (s, r) => s.status === "READY" && s.roles.includes(r) };
        if (name.endsWith("campus/current-campus")) return { selectedCampus: () => fixture.campus };
        if (name.endsWith("community/client")) return { communityId: async () => uuid(910) };
        if (name.endsWith("components/staff-jobs")) return { StaffJobs: "StaffJobs" };
        if (name.includes("contracts/src/"))
          return require("../../../packages/contracts/src/" + name.split("/").pop() + ".ts");
        if (name.endsWith(".css")) return {};
        throw Error("Unmapped host: " + name);
      },
    },
  );
  const render = () => {
    cursor = 0;
    tree = exported[exportName](props);
    effects.splice(0).forEach((fn) => fn());
  };
  const flush = async () => {
    await setImmediate();
    await setImmediate();
    render();
  };
  function nodes(n) {
    return Array.isArray(n) ? n.flatMap(nodes) : n?.props ? [n, ...nodes(n.props.children)] : [];
  }
  function text(n) {
    return Array.isArray(n)
      ? n.map(text).join("")
      : n?.props
        ? text(n.props.children)
        : ["number", "string"].includes(typeof n)
          ? String(n)
          : "";
  }
  const find = (type, predicate = () => true) =>
    nodes(tree).find((n) => n.type === type && predicate(n));
  const click = async (label) => {
    const b = find("Button", (n) => text(n) === label);
    assert(b && !b.props.disabled, label + " · " + text(tree));
    await b.props.onClick();
    await flush();
  };
  const input = async (type, label, value) => {
    const field = find(type, (n) => n.props.ariaLabel === label);
    assert(field, label);
    field.props.onInput({ detail: { value } });
    await flush();
  };
  render();
  life.show?.();
  await flush();
  return { find, click, input, flush, life, text: () => text(tree) };
}

const article = {
  id: uuid(2),
  title: "模拟教师资料",
  summary: "模拟使用说明",
  body: "模拟培训正文",
};
const files = [{ id: uuid(3), fileName: "模拟说明.pdf", mime: "application/pdf", sizeBytes: 1024 }];
const identity = (role) => ({ status: "READY", roles: [role] });
function fixture(role) {
  const state = identity(role),
    calls = [];
  const session = { snapshot: state, restore: async () => state };
  const native = {
    setNavigationBarTitle: async () => {},
    showModal: async () => ({ confirm: true }),
    getSystemInfoSync: () => ({ platform: "ios" }),
    getFileSystemManager: () => ({ unlink() {} }),
    openDocument: async (args) => {
      calls.push(["document", plain(args)]);
    },
  };
  return { campus: uuid(1), session, native, calls };
}

test("three roles receive scoped operation messages and a switched campus drops delayed replies", async () => {
  for (const [role, kind] of [
    ["parent", "monthly"],
    ["staff", "attendance"],
    ["admin", "supply"],
  ]) {
    const f = fixture(role.toUpperCase()),
      pending = [];
    f.session.postAuthenticated = (path, body) =>
      new Promise((resolve, reject) => pending.push({ path, body: plain(body), resolve, reject }));
    const widget = await page("components/operation-inbox.tsx", "OperationInbox", { role }, f);
    assert.deepEqual(pending[0].body, { inbox: "operations", includeCampus: true, offset: 0 });
    assert.equal(pending[0].path, "/growth-trail/feed");
    const row = { id: "opaque-1", kind, title: "模拟专属操作消息", at: "2026-12-24T16:30:00.000Z" };
    const envelope = { role, campusId: f.campus, scope: "a".repeat(32) };
    pending[0].resolve({ ...envelope, messages: [row], more: true });
    await widget.flush();
    assert.match(widget.text(), /模拟专属操作消息.*2026-12-25 00:30/);
    await widget.click("下一页");
    assert.deepEqual(pending[1].body, { inbox: "operations", includeCampus: true, offset: 1 });
    f.campus = uuid(80);
    pending[1].resolve({
      ...envelope,
      messages: [{ ...row, title: "模拟旧校区回包" }],
      more: false,
    });
    await widget.flush();
    assert.doesNotMatch(widget.text(), /旧校区回包|专属操作/);
  }
});

test("background inbox refresh cannot associate a prior response with another campus, login or role", async () => {
  const f = fixture("STAFF"),
    pending = [];
  f.session.postAuthenticated = () =>
    new Promise((resolve, reject) => pending.push({ resolve, reject }));
  const widget = await page(
    "components/operation-inbox.tsx",
    "OperationInbox",
    { role: "staff" },
    f,
  );
  const first = f.campus,
    second = uuid(80);
  const envelope = (campusId, title, override = {}) => ({
    campusId,
    role: "staff",
    scope: (campusId === first ? "a" : "b").repeat(32),
    more: true,
    messages: [{ id: "opaque", kind: "supply", title, at: "2026-12-24T09:00:00.000Z" }],
    ...override,
  });
  pending.shift().resolve(envelope(first, "模拟甲校区"));
  await widget.flush();
  assert.match(widget.text(), /模拟甲校区/);
  f.campus = second;
  f.poll();
  await widget.flush();
  assert.doesNotMatch(widget.text(), /模拟甲校区|下一页|展开更多/);
  pending.shift().reject(new Error("模拟网络中断"));
  await widget.flush();
  assert.match(widget.text(), /暂时无法读取消息/);
  assert.doesNotMatch(widget.text(), /模拟甲校区|下一页/);

  for (const reply of [
    envelope(first, "错误校区"),
    envelope(second, "错误角色", { role: "parent" }),
    envelope(second, "错误范围", { scope: "" }),
  ]) {
    await widget.click("刷新消息");
    pending.shift().resolve(reply);
    await widget.flush();
    assert.doesNotMatch(widget.text(), /错误校区|错误角色|错误范围|下一页/);
    assert.match(widget.text(), /暂时无法读取消息/);
  }
  await widget.click("刷新消息");
  pending.shift().resolve(envelope(second, "模拟乙校区"));
  await widget.flush();
  assert.match(widget.text(), /模拟乙校区/);
  await widget.click("下一页");
  pending.shift().resolve(envelope(second, "错误分页", { scope: "c".repeat(32) }));
  await widget.flush();
  assert.doesNotMatch(widget.text(), /模拟乙校区|错误分页|上一页|下一页/);

  await widget.click("刷新消息");
  pending.shift().resolve(envelope(second, "乙区旧登录"));
  await widget.flush();
  assert.match(widget.text(), /乙区旧登录/);
  f.session.snapshot = identity("STAFF");
  f.poll();
  pending.shift().reject(new Error("模拟新登录请求失败"));
  await widget.flush();
  assert.doesNotMatch(widget.text(), /乙区旧登录|下一页/);
  f.campus = undefined;
  const denied = pending.length;
  f.session.snapshot = identity("PARENT");
  f.poll();
  await widget.flush();
  assert.equal(pending.length, denied);
  assert.doesNotMatch(widget.text(), /乙区旧登录|下一页/);
  f.session.snapshot = identity("STAFF");
  f.poll();
  pending.shift().resolve(envelope(second, "服务端指定的有效校区"));
  await widget.flush();
  assert.match(widget.text(), /服务端指定的有效校区/);
});

test("native custom picker appends and removes a named option without renaming built-ins", async () => {
  const f = fixture("STAFF"),
    props = {
      label: "物资",
      standard: ["内置物资"],
      custom: [],
      value: "内置物资",
      disabled: false,
      choose(n) {
        props.value = n;
      },
      add(n) {
        props.custom.push(n);
        props.value = n;
      },
      remove(n) {
        props.custom = props.custom.filter((x) => x !== n);
        props.value = "内置物资";
      },
    };
  const widget = await page("components/custom-choice-picker.tsx", "CustomChoicePicker", props, f);
  const change = async (i) => {
    widget.find("Picker").props.onChange({ detail: { value: i } });
    await widget.flush();
  };
  assert.deepEqual(plain(widget.find("Picker").props.range), ["内置物资", "自定义选项"]);
  await change(1);
  await widget.input("Input", "新增物资名称", "模拟绘图卡");
  await widget.click("添加并选用");
  assert.deepEqual(plain(widget.find("Picker").props.range), [
    "内置物资",
    "模拟绘图卡",
    "自定义选项",
  ]);
  await change(2);
  await widget.click("删除");
  await widget.click("关闭");
  assert.deepEqual(plain(widget.find("Picker").props.range), ["内置物资", "自定义选项"]);
});

test("an unavailable legacy attachment list cannot hide published files or bypass a role denial", async () => {
  for (const statusCode of [503, 403]) {
    const f = fixture("STAFF");
    f.params = { collection: "resources" };
    const prefix = "/staff/library/resources";
    f.session.getAuthenticated = async (path) => {
      if (path === prefix) return { items: [article] };
      if (path === prefix + "/" + article.id) return article;
      if (path === prefix + "/" + article.id + "/files") return { files };
      assert.equal(path, "/staff/content/library/" + article.id + "/attachments");
      throw Object.assign(new Error("模拟附件服务错误"), { statusCode });
    };
    const screen = await page("library/index.tsx", "default", {}, f);
    await screen.click("查看资料");
    if (statusCode === 503) {
      assert.match(screen.text(), /附件暂时无法读取/);
      assert.match(screen.text(), /模拟培训正文.*模拟说明\.pdf/);
    } else {
      assert.doesNotMatch(screen.text(), /模拟培训正文|模拟说明\.pdf/);
    }
  }
});

test("teacher reads and downloads the actual selected files for either publication, preserving legacy attachments", async () => {
  for (const collection of ["guides", "resources"]) {
    const f = fixture("STAFF");
    f.params = { collection };
    const prefix = "/staff/library/" + collection;
    f.session.getAuthenticated = async (path) => {
      if (path === prefix) return { items: [{ ...article, fileNames: [files[0].fileName] }] };
      if (path === prefix + "/" + article.id) return article;
      if (path === prefix + "/" + article.id + "/files") return { files };
      assert.equal(path, "/staff/content/library/" + article.id + "/attachments");
      return {
        attachments: [{ id: uuid(4), title: "模拟旧资料", mime: "image/png", sizeBytes: 600 }],
      };
    };
    f.session.downloadLibraryFile = async (...args) => {
      f.calls.push(["download", ...args]);
      return "/synthetic/file.pdf";
    };
    const screen = await page("library/index.tsx", "default", {}, f);
    assert.match(screen.text(), /模拟教师资料/);
    assert.match(screen.text(), /模拟说明\.pdf/);
    await screen.input("Input", "搜索资料", "说明.PDF");
    assert.match(screen.text(), /模拟教师资料/);
    await screen.click("查看资料");
    assert.match(screen.text(), /模拟培训正文.*模拟说明\.pdf.*模拟旧资料/);
    await screen.click("在线查看");
    await screen.click("下载文件");
    assert.deepEqual(
      f.calls.map((x) => x[0]),
      ["download", "document", "download", "document"],
    );
    assert.deepEqual(f.calls[0], ["download", collection, article.id, files[0].id, false]);
    assert.equal(f.calls[1][1].showMenu, false);
    assert.equal(f.calls[3][1].showMenu, true);
    f.campus = uuid(99);
    await screen.flush();
    assert.doesNotMatch(screen.text(), /模拟说明|模拟教师资料/);
  }
});

test("administrator confirms publication only for checked files, retaining one submission id on retry", async () => {
  for (const folder of ["resources", "guides"]) {
    const f = fixture("ADMIN");
    f.params = { folder };
    const posts = [];
    f.session.getAuthenticated = async (path) =>
      path === "/me"
        ? { actor_id: uuid(30) }
        : path === "/admin/library/items"
          ? { classIds: ["class-a", uuid(6)], classNames: ["模拟班", "模拟乙班"] }
          : {
              campusId: f.campus,
              files: files.map((x) => ({
                id: x.id,
                name: x.fileName,
                title: x.fileName,
                description: "",
                sizeBytes: x.sizeBytes,
                mime: x.mime,
                version: 1,
                updatedAt: "2026-12-24T00:00:00Z",
              })),
            };
    f.session.postAuthenticated = async (path, body) => {
      assert.equal(path, "/admin/library/items");
      posts.push(plain(body));
      if (posts.length === 1) throw Error("模拟回执丢失");
      return { id: article.id, version: 1 };
    };
    const screen = await page("pages/admin/campus-files/index.tsx", "default", {}, f);
    const label = folder === "resources" ? "校区资源发布" : "培训指南发布";
    await screen.click(label);
    assert(screen.find("Button", (n) => n.props.children === label).props.disabled);
    screen.find("CheckboxGroup").props.onChange({ detail: { value: [files[0].id] } });
    await screen.flush();
    await screen.input("Input", "发布标题", article.title);
    await screen.input("Input", "发布摘要", article.summary);
    await screen.input("Textarea", "发布正文", article.body);
    screen
      .find("Picker", (n) => n.props.mode === "selector")
      .props.onChange({ detail: { value: 1 } });
    await screen.flush();
    screen
      .find("Picker", (n) => n.props.mode === "date")
      .props.onChange({ detail: { value: "2029-12-30" } });
    await screen.flush();
    await screen.click(label);
    await screen.click(label);
    assert.deepEqual(posts[0], posts[1]);
    assert.deepEqual(posts[0].fileIds, [files[0].id]);
    assert.equal(posts[0].publicationId, uuid(910));
    assert.equal(posts[0].classId, "class-a");
    assert.equal(posts[0].kind, folder === "guides" ? "GUIDE" : "RESOURCE");
    assert.match(screen.text(), /已发布给所选范围/);
  }
});

test("purchase amounts use exact integer cents and can be removed on an edit", async () => {
  for (const [input, expected] of [
    ["0", 0],
    ["17.03", 1703],
    ["0.1", 10],
    ["21474836.47", 2147483647],
    ["21474836.48", undefined],
    ["1.001", undefined],
    ["-1", undefined],
  ])
    assert.equal(purchaseCents(input), expected);
  const draft = {
    classRef: "模拟一班",
    catalog: "STATIONERY_SET",
    quantity: 1,
    purpose: "CLASS_ACTIVITY",
    purchaseAmountCents: 1703,
  };
  const row = {
    ...draft,
    id: uuid(16),
    version: 1,
    status: "DRAFT",
    authorLabel: "模拟老师",
    reviewerLabel: null,
    claimerLabel: null,
    createdAt: "2026-12-24T08:00:00.000Z",
    updatedAt: "2026-12-24T08:00:00.000Z",
  };
  await saveSupply(async (path, body) => {
    assert.equal(path, "/staff/supply-requests?format=supply-v3");
    assert.equal(body.purchaseAmountCents, 1703);
    return row;
  }, draft);
  await assert.rejects(
    saveSupply(async () => ({ ...row, purchaseAmountCents: 703 }), draft),
    /回执/,
  );
  await saveSupply(
    async (path, body) => {
      assert.equal(body.purchaseAmountCents, null);
      const { purchaseAmountCents, ...clean } = row;
      return { ...clean, version: 2 };
    },
    { ...draft, purchaseAmountCents: null },
    { id: row.id, version: 1 },
  );
});

test("removed administrative services have neither routes nor selectable or query-driven tabs; valid operations remain", () => {
  assert.doesNotMatch(src("app.config.ts"), /pages\/admin\/learning\/index/);
  const dashboard = src("community/panel.tsx"),
    operations = src("pages/admin/operations/index.tsx");
  assert.doesNotMatch(
    dashboard,
    /pages\/admin\/learning\/index|老师工作管理|数据授权复核|隐私申请审核|健康异常审核/,
  );
  assert.doesNotMatch(
    operations,
    /loadLearningSafety|loadGovernance|loadStaffOperations|useRouter|隐私申请审核|授权复核/,
  );
  assert.match(operations, /TeacherLeaves mode="admin"/);
  assert.match(operations, /loadPlatformOperations/);
  assert.match(src("app.config.ts"), /pages\/parent\/privacy\/index/);
});

test("pasted images use the final native editor order, text and removals in preview and publication", async () => {
  const images = ["wxfile://tmp/first.png", "wxfile://tmp/second.png"];
  const one = { insert: { image: images[0] } };
  const two = { insert: { image: images[1] } };
  const intro = { insert: "首页文字" };
  let delta = { ops: [intro, one, two, { insert: "\n" }] };
  let submitted;
  const uploads = [];
  const finish = [];
  const native = {
    createSelectorQuery: () => ({
      select(id) { assert.equal(id, "#journal-editor"); return this; },
      context(callback) {
        callback({ context: { getContents: ({ success }) => success({ delta }) } });
        return this;
      },
      exec() {},
    }),
    pageScrollTo() {},
    showToast({ title }) { assert.equal(title, "已发布"); },
  };
  const files = {
    pastedAttachment: async (path) => ({ path }),
    attach: ({ path }) => new Promise((resolve) => {
      uploads.push(path);
      finish.push(() => resolve({ type: "image", id: uuid(801 + images.indexOf(path)) }));
    }),
  };
  const board = {
    countRecipients: async () => 2,
    publish: async (data) => { submitted = plain(data); return true; },
  };
  const view = await page("trail/editor.tsx", "JournalEditor", {
    board, session: {}, busy: false, item: "作业", dirty: { current: false },
    feed: { scope: uuid(604), classes: [{ name: "模拟班", ref: "模拟班" }] },
  }, { native, files });
  const editor = () => view.find("Editor").props;
  editor().onReady();
  await view.flush();
  editor().onInput({ detail: { delta } });
  await view.click("发布");
  assert.deepEqual(uploads, [images[0]]);
  assert.equal(editor().readOnly, false);
  delta = { ops: [two, intro, { insert: "上传时补充\n" }] };
  editor().onInput({ detail: { delta } });
  finish.shift()();
  await view.flush();
  assert.deepEqual(uploads, images);
  finish.shift()();
  await view.flush();
  await view.flush();
  const preview = plain(view.find("JournalContent").props.content);
  assert.deepEqual(preview.map((part) => part.id ?? part.text), [uuid(802), intro.insert, "上传时补充"]);
  assert.equal(submitted, undefined);
  view.find("CheckboxGroup", n => n.props.children?.props.value === "granted").props.onChange({ detail: { value: ["granted"] } });
  await view.flush();
  await view.click("确认发布");
  assert.deepEqual(submitted.content, preview);
  assert.equal(submitted.expectedRecipients, 2);
  assert.equal(submitted.confirmed, true);
  assert.deepEqual(uploads, images);
});
