import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { URL } from "node:url";
import test from "node:test";

const read = async (path) => {
  try {
    return await readFile(new URL(path, import.meta.url), "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") return "";
    throw error;
  }
};

test("Taro registers pickup pages and both role entry points link to the flow", async () => {
  const [appConfig, parentHome, staffHome] = await Promise.all([
    read("../src/app.config.ts"),
    read("../src/pages/parent/home/index.tsx"),
    read("../src/components/staff-menu.ts"),
  ]);
  assert.match(appConfig, /pages\/parent\/pickup\/index/u);
  assert.match(appConfig, /pages\/staff\/pickup\/index/u);
  assert.match(parentHome, /pages\/parent\/pickup\/index/u);
  assert.match(parentHome, /接送授权/u);
  assert.match(staffHome, /pages\/staff\/pickup\/index/u);
  assert.match(staffHome, /接送核验/u);
});

test("parent pickup page manages approved-child authorizations and displays an expiring QR in memory", async () => {
  const page = await read("../src/pages/parent/pickup/index.tsx");
  assert.match(page, /hasRoleAccess\(session, "PARENT"\)/u);
  assert.match(page, /loadParentPickup/u);
  assert.match(page, /createParentPickupAuthorization/u);
  assert.match(page, /activateParentPickupAuthorization/u);
  assert.match(page, /revokeParentPickupAuthorization/u);
  assert.match(page, /issueParentPickupCredential/u);
  assert.match(page, /<Canvas\b/u);
  assert.match(page, /expiresAt/u);
  assert.match(page, /Taro\.showModal/u);
  assert.doesNotMatch(
    page,
    /setStorageSync|setStorage\s*\(|setClipboardData|credential=.*url|console\.(?:log|error)/u,
  );
});

test("staff pickup page scans or accepts a credential, previews minimal labels and blocks incomplete confirmation", async () => {
  const page = await read("../src/pages/staff/pickup/index.tsx");
  assert.match(page, /hasRoleAccess\(session, "STAFF"\)/u);
  assert.match(page, /Taro\.scanCode/u);
  assert.match(page, /previewStaffPickupCredential/u);
  assert.match(page, /studentLabel/u);
  assert.match(page, /classLabel/u);
  assert.match(page, /recipientLabel/u);
  assert.match(page, /confirmStaffPickupCredential/u);
  assert.match(
    page,
    /const allChecksComplete = checks\.student\s*&&\s*checks\.recipient;/u,
  );
  assert.match(page, /核对学生本人/u);
  assert.match(page, /核对接送人/u);
  assert.doesNotMatch(page, /确认有效授权/u);
  assert.doesNotMatch(
    page,
    /setStorageSync|setStorage\s*\(|credential=.*url|console\.(?:log|error)/u,
  );
});

import { createRequire } from "node:module";
import { setImmediate } from "node:timers";
import vm from "node:vm";
import { InviteSession } from "../src/auth/invite-session.ts";
import * as roles from "../src/auth/role-gate.ts";
import * as navigation from "../src/navigation.ts";
import * as pickup from "../src/pickup/parent-pickup.ts";
import * as qr from "../src/pickup/credential-qr.ts";
const ts = createRequire(import.meta.url)("typescript");
function compilePage(source) {
  return ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
}
const compiledPage = compilePage(await read("../src/pages/parent/pickup/index.tsx"));
const staffPage = compilePage(await read("../src/pages/staff/pickup/index.tsx"));
const settle = () => new Promise((resolve) => setImmediate(resolve));
const uuid = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const credential = () => ({
  authorizationId: uuid(102),
  authorizationVersion: 3,
  credential: "S".repeat(43),
  expiresAt: new Date(Date.now() + 120000).toISOString(),
});
function projection(account, status) {
  const n = account === "A" ? 100 : 200;
  const binding = {
    id: uuid(n),
    version: 1,
    studentId: uuid(n + 1),
    studentLabel: "合成接送孩子" + account,
    recipientLabel: "合成监护人" + account,
    classLabel: "合成班级",
    status: "APPROVED",
  };
  return {
    bindings: [binding],
    records: [],
    authorizations: [
      {
        id: uuid(n + 2),
        version: 3,
        bindingId: binding.id,
        studentId: binding.studentId,
        studentLabel: binding.studentLabel,
        classLabel: binding.classLabel,
        status,
        currentlyValid: status === "ACTIVE",
        recipient: "guardian-self",
        recipientLabel: binding.recipientLabel,
        type: "TEMPORARY",
        startDate: "2026-11-01",
        endDate: "2026-11-01",
        startTime: "15:00",
        endTime: "19:00",
      },
    ],
  };
}

// Execute the real page, session, role gate, pickup client and QR encoder with an in-memory UI host.
function mountPickup({
  holdFirstIdentity = false,
  staff = false,
  role = staff ? "STAFF" : "PARENT",
} = {}) {
  const slots = [],
    effects = [],
    events = {},
    identities = [],
    redirects = [],
    reads = [],
    writes = [],
    modals = [],
    scans = [],
    ticks = new Set(),
    timers = new Map();
  const tokenFor = (c) => ({
    accessToken: c.repeat(48),
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
  });
  let stored = tokenFor("A"),
    campus = uuid(901),
    cursor,
    tree,
    draws = 0,
    nextTimer = 0;
  const session = new InviteSession({
    baseUrl: "http://127.0.0.1:4317",
    allowLocalHttp: true,
    sessionStore: {
      load: () => stored,
      save: (v) => {
        stored = v;
      },
      clear: () => {
        stored = null;
      },
    },
    request: async (url, options) => {
      const account = options.headers.Authorization.endsWith("A") ? "A" : "B",
        path = new URL(url).pathname;
      if (path === "/me") {
        const pending = Promise.withResolvers();
        identities.push({ account, reply: pending.resolve });
        const statusCode =
          holdFirstIdentity && identities.length === 1 ? await pending.promise : 200;
        return {
          statusCode,
          data: {
            data: {
              actor_id: uuid(account === "A" ? 301 : 302),
              display_name: "同名合成家长",
              memberships: [
                { status: "ACTIVE", capabilities: [role === "STAFF" ? "daily:read" : "care:read"] },
              ],
            },
          },
        };
      }
      const queued = Promise.withResolvers();
      (options.method === "GET" ? reads : writes).push({
        account,
        path,
        body: options.data,
        contract: options.headers["x-pickup-contract"],
        reply: (value, statusCode = 200, errorCode) => queued.resolve({ statusCode, data: errorCode ? {error:{code:errorCode}} : { data: value } }),
      });
      return queued.promise;
    },
  });
  const hooks = {
    useState(value) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = typeof value === "function" ? value() : value;
      return [
        slots[i],
        (next) => {
          slots[i] = typeof next === "function" ? next(slots[i]) : next;
        },
      ];
    },
    useRef(value) {
      return (slots[cursor++] ??= { current: value });
    },
    useEffect(effect, deps) {
      const i = cursor++,
        old = slots[i];
      if (!old || deps.some((v, n) => !Object.is(v, old.deps[n]))) {
        slots[i] = { deps };
        effects.push(() => {
          old?.cleanup?.();
          slots[i].cleanup = effect();
        });
      }
    },
  };
  const taro = {
    useDidHide: (fn) => {
      events.hide = fn;
    },
    useDidShow: (fn) => {
      events.show = fn;
    },
    useUnload: (fn) => {
      events.unload = fn;
    },
    reLaunch: ({ url }) => redirects.push(url),
    redirectTo: ({ url }) => redirects.push(url),
    navigateBack: () => redirects.push("back"),
    getCurrentPages: () => staff
      ? [{ route: "pages/staff/workbench/index" }, { route: "pages/staff/pickup/index" }]
      : [{ route: "pages/parent/home/index" }, { route: "pages/parent/pickup/index" }],
    scanCode: () => {
      const scan = Promise.withResolvers();
      scans.push(scan);
      return scan.promise;
    },
    showModal: () => {
      const modal = Promise.withResolvers();
      modals.push(modal);
      return modal.promise;
    },
    createCanvasContext: () => ({
      setFillStyle() {},
      fillRect() {},
      draw() {
        draws++;
      },
    }),
  };
  const jsx = (type, props) => ({ type, props });
  const modules = {
    react: hooks,
    "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "Fragment" },
    "@tarojs/components": Object.fromEntries(
      ["Button", "Canvas", "Picker", "Text", "View", "Input", "Checkbox", "CheckboxGroup"].map(
        (type) => [type, type],
      ),
    ),
    "@tarojs/taro": taro,
    "../../../auth/runtime-session": { useOrganizationPageSession: () => Object.assign(session, {brand:{name:"模拟机构",logo:""}}) },
    "../../../campus/current-campus": { selectedCampus: () => campus },
    "../../../components/staff-jobs": { StaffJobs: "StaffJobs" },
    "../../../auth/role-gate": roles,
    "../../../navigation": navigation,
    "../../../pickup/parent-pickup": pickup,
    "../../../pickup/credential-qr": qr,
    "./index.css": {},
    // Isolate this parent credential form; incident behavior is checked separately.
    "./pickup-exception-panel": { PickupExceptionPanel: "PickupExceptionPanel" },
  };
  const module = { exports: {} };
  vm.runInNewContext(staff ? staffPage : compiledPage, {
    module,
    exports: module.exports,
    require: (name) => {
      assert.ok(Object.hasOwn(modules, name), name);
      return modules[name];
    },
    setInterval(fn) { ticks.add(fn); return fn; },
    clearInterval(fn) { ticks.delete(fn); },
    setTimeout(fn) {
      const key = ++nextTimer;
      timers.set(key, fn);
      return key;
    },
    clearTimeout(key) {
      timers.delete(key);
    },
  });
  function render() {
    cursor = 0;
    tree = module.exports.default();
    for (const fn of effects.splice(0)) fn();
  }
  function nodes(n) {
    if (!n || typeof n !== "object") return [];
    if (Array.isArray(n)) return n.flatMap(nodes);
    return [n, ...nodes(n.props.children)];
  }
  function text(n) {
    if (n == null) return "";
    if (typeof n !== "object") return String(n);
    if (Array.isArray(n)) return n.map(text).join("");
    return text(n.props.children);
  }
  function button(label) {
    return nodes(tree).find((n) => n.type === "Button" && text(n) === label);
  }
  render();
  events.show?.();
  return {
    identities,
    redirects,
    reads,
    writes,
    modals,
    scans,
    ticks,
    control: (type, index = 0) => nodes(tree).filter((n) => n.type === type)[index],
    async flush() {
      await settle();
      render();
    },
    timers,
    events,
    render,
    text: () => text(tree),
    draws: () => draws,
    canvas: () => nodes(tree).some((n) => n.type === "Canvas"),
    button,
    click(label) {
      const node = button(label);
      assert.ok(node && !node.props.disabled, label);
      node.props.onClick();
    },
    setStoredAccount(account) {
      stored = tokenFor(account);
    },
    setCampus(value) {
      campus = value;
    },
    async switchAccount() {
      stored = tokenFor("B");
      await session.restore();
      assert.equal(session.snapshot.status, "READY");
    },
    async finishRead(account = "A", status = "ACTIVE") {
      await settle();
      reads.at(-1).reply(projection(account, status));
      await settle();
      render();
    },
  };
}

test("a late pickup read cannot put one parent's child on another same-named parent's page", async () => {
  const p = mountPickup();
  await settle();
  assert.equal(p.reads[0].account, "A");
  await p.switchAccount();
  await p.finishRead();
  assert.doesNotMatch(p.text(), /合成接送孩子A/u);
});
test("show waits for an obsolete identity check and verifies the newly stored account before reading", async () => {
  const p = mountPickup({ holdFirstIdentity: true });
  await settle();
  assert.deepEqual(
    p.identities.map((i) => i.account),
    ["A"],
  );
  p.events.hide();
  p.render();
  p.setStoredAccount("B");
  p.events.show();
  await settle();
  assert.equal(p.identities.length, 1);
  p.identities[0].reply(200);
  await settle();
  assert.deepEqual(
    p.identities.map((i) => i.account),
    ["A", "B"],
  );
  assert.deepEqual(
    p.reads.map((r) => r.account),
    ["B"],
  );
  await p.finishRead("B");
  assert.match(p.text(), /合成接送孩子B/u);
  assert.equal(p.redirects.length, 0);
});
test("a late business 401 from the previous parent cannot require the new parent to log in", async () => {
  const p = mountPickup();
  await settle();
  assert.equal(p.reads[0].account, "A");
  await p.switchAccount();
  p.reads[0].reply({}, 401);
  await settle();
  p.render();
  assert.equal(p.button("重新登录"), undefined);
  assert.doesNotMatch(p.text(), /登录已过期|合成接送孩子A/u);
  assert.equal(p.redirects.length, 0);
  p.events.hide();
  p.events.show();
  await p.finishRead("B");
  assert.match(p.text(), /合成接送孩子B/u);
});
test("a late credential cannot draw the previous parent's QR after identity changes", async () => {
  const p = mountPickup();
  await p.finishRead();
  p.click("生成接送二维码");
  assert.equal(p.writes[0].account, "A");
  await p.switchAccount();
  p.writes[0].reply(credential());
  await settle();
  p.render();
  assert.equal(p.canvas(), false);
  assert.equal(p.draws(), 0);
  assert.doesNotMatch(p.text(), /合成接送孩子A/u);
});
for (const [label, status] of [
  ["撤销授权", "ACTIVE"],
  ["启用授权", "DRAFT"],
]) {
  test(label + " cannot be sent under a new identity after an older confirmation", async () => {
    const p = mountPickup();
    await p.finishRead("A", status);
    p.click(label);
    await p.switchAccount();
    p.modals[0].resolve({ confirm: true });
    await settle();
    p.render();
    assert.equal(p.writes.length, 0);
    assert.doesNotMatch(p.text(), /合成接送孩子A/u);
  });
}
test("hide clears an issued QR, reentry loads the new parent, and unload discards a late read", async () => {
  const p = mountPickup();
  await p.finishRead();
  const old = p.button("生成接送二维码");
  old.props.onClick();
  old.props.onClick();
  assert.equal(p.writes.length, 1);
  assert.equal(p.writes[0].path, "/parent/pickup/authorizations/" + uuid(102) + "/credential");
  assert.equal(p.writes[0].body.version, 3);
  p.writes[0].reply(credential());
  await settle();
  p.render();
  assert.ok(p.canvas());
  assert.equal(p.draws(), 1);
  assert.equal(p.timers.size, 1);
  p.click("查看手输码");
  p.render();
  assert.ok(p.text().includes(credential().credential));
  p.events.hide?.();
  p.render();
  assert.ok(!p.text().includes(credential().credential));
  assert.equal(p.canvas(), false);
  assert.equal(p.timers.size, 0);
  await p.switchAccount();
  p.events.show();
  await p.finishRead("B");
  assert.match(p.text(), /合成接送孩子B/u);
  old.props.onClick();
  assert.equal(p.writes.length, 1);
  p.events.hide();
  p.events.show();
  await settle();
  p.events.unload();
  p.reads.at(-1).reply(projection("B", "ACTIVE"));
  await settle();
  p.render();
  assert.doesNotMatch(p.text(), /合成接送孩子[AB]/u);
});
test("expiry clears the QR and a denied refresh cannot leave the previous code active", async () => {
  const p = mountPickup();
  await p.finishRead();
  p.click("生成接送二维码");
  p.writes[0].reply(credential());
  await settle();
  p.render();
  assert.ok(p.canvas());
  [...p.timers.values()][0]();
  p.render();
  assert.equal(p.canvas(), false);
  p.click("生成接送二维码");
  p.writes[1].reply(credential());
  await settle();
  p.render();
  assert.ok(p.canvas());
  p.events.hide();
  p.events.show();
  await settle();
  p.reads.at(-1).reply({}, 403);
  await settle();
  p.render();
  assert.equal(p.canvas(), false);
  assert.equal(p.timers.size, 0);
  assert.doesNotMatch(p.text(), /合成接送孩子A/u);
});

test("本人一键生成动态码，切换孩子清除旧码，离开时忽略迟到的回执", async () => {
  const p = mountPickup();
  await settle();
  const data = projection("A", "ACTIVE");
  data.bindings.push(projection("B", "ACTIVE").bindings[0]);
  assert.equal(p.reads[0].contract, "3");
  p.reads[0].reply(data);
  await p.flush();
  const issue = "本人接送，生成二维码";
  p.click(issue);
  p.click(issue);
  assert.equal(p.writes.length, 1);
  assert.equal(p.writes[0].path, "/parent/pickup/self-credential");
  assert.deepEqual({ ...p.writes[0].body }, { bindingId: uuid(100) });
  p.writes[0].reply(credential());
  await p.flush();
  assert.ok(p.canvas());
  assert.equal(p.draws(), 1);
  assert.equal(p.ticks.size, 1);
  assert.match(p.text(), /剩余\s*\d+\s*秒/u);
  assert.ok(!p.text().includes(credential().credential));
  p.click("查看手输码");
  p.render();
  assert.ok(p.text().includes(credential().credential));
  const oldChildButton = p.button("重新生成本人二维码");
  p.control("Picker").props.onChange({ detail: { value: 1 } });
  p.render();
  assert.equal(p.canvas(), false);
  assert.equal(p.ticks.size, 0);
  assert.equal(p.timers.size, 0);
  assert.ok(!p.text().includes(credential().credential));
  oldChildButton.props.onClick();
  assert.equal(p.writes.length, 1);
  p.click(issue);
  assert.equal(p.writes[1].body.bindingId, uuid(200));
  p.events.hide();
  p.writes[1].reply(credential());
  await p.flush();
  assert.equal(p.canvas(), false);
  assert.equal(p.draws(), 1);
});

test("手输码按需展示，收起不重画，重新签发后默认隐藏，过期同步清除", async () => {
  const p = mountPickup();
  await p.finishRead();
  p.click("本人接送，生成二维码");
  const first = credential();
  p.writes[0].reply(first);
  await p.flush();
  assert.ok(!p.text().includes(first.credential));
  const old = p.button("查看手输码");
  p.click("查看手输码");
  p.render();
  assert.ok(p.text().includes(first.credential));
  p.click("收起手输码");
  p.render();
  assert.ok(!p.text().includes(first.credential));
  assert.equal(p.draws(), 1);
  p.click("查看手输码");
  p.render();
  p.click("重新生成本人二维码");
  p.render();
  assert.ok(!p.text().includes(first.credential));
  const next = { ...credential(), credential: "Y".repeat(43) };
  p.writes[1].reply(next);
  await p.flush();
  assert.ok(p.canvas());
  assert.ok(!p.text().includes(next.credential));
  old.props.onClick();
  p.render();
  assert.ok(!p.text().includes(next.credential));
  p.click("查看手输码");
  p.render();
  assert.ok(p.text().includes(next.credential));
  assert.equal(p.draws(), 2);
  [...p.timers.values()][0]();
  p.render();
  assert.equal(p.canvas(), false);
  assert.ok(!p.text().includes(next.credential));
  assert.ok(!p.button("查看手输码"));
});

test("重新出码时立即移除旧码，过期回执不能重新显示二维码", async () => {
  const p = mountPickup();
  await p.finishRead();
  p.click("本人接送，生成二维码");
  p.writes[0].reply(credential());
  await p.flush();
  assert.ok(p.canvas());
  p.click("重新生成本人二维码");
  p.render();
  assert.equal(p.canvas(), false);
  assert.equal(p.ticks.size, 0);
  p.writes[1].reply({ ...credential(), expiresAt: "2001-01-01T00:00:00Z" });
  await p.flush();
  assert.equal(p.canvas(), false);
  assert.match(p.text(), /已过期/u);
});

test("临时代接核对姓名、关系后保存，当日授权启用才出码，撤销清除", async () => {
  const p = mountPickup();
  await p.finishRead();
  p.click("委托他人接送");
  p.render();
  assert.ok(!p.button("保存接送安排"));
  assert.equal(p.control("Picker", 1).props.mode, "date");
  p.click("保存临时授权");
  await p.flush();
  assert.equal(p.writes.length, 0);
  assert.match(p.text(), /请填写代接人姓名/u);
  p.control("Input").props.onInput({ detail: { value: "合成代接人" } });
  p.control("Input", 1).props.onInput({ detail: { value: "亲属" } });
  p.control("Picker", 1).props.onChange({ detail: { value: new Date(Date.now() + 32 * 3600000).toISOString().slice(0, 10) } });
  p.render();
  p.click("保存临时授权");
  const input = p.writes[0].body;
  assert.equal(input.recipient, "delegate");
  assert.equal(input.delegateName, "合成代接人");
  assert.equal(input.delegateRelation, "亲属");
  assert.equal(input.type, "TEMPORARY");
  assert.equal(input.startDate, input.endDate);
  assert.equal(input.bindingId, uuid(100));
  async function finish(status) {
    const data = projection("A", status);
    Object.assign(data.authorizations[0], {recipient: "delegate", recipientLabel: "临时代接 · 合成代接人（亲属）"});
    p.writes.at(-1).reply(data.authorizations[0]);
    await settle();
    p.reads.at(-1).reply(data);
    await p.flush();
  }
  await finish("DRAFT");
  assert.ok(!p.button("生成接送二维码"));
  p.click("启用授权");
  p.modals.at(-1).resolve({confirm: true});
  await settle();
  await finish("ACTIVE");
  p.click("生成接送二维码");
  assert.equal(p.writes.at(-1).path, "/parent/pickup/authorizations/" + uuid(102) + "/credential");
  p.writes.at(-1).reply(credential());
  await p.flush();
  assert.ok(p.canvas());
  assert.match(p.text(), /私聊.*指定代接人/u);
  assert.ok(!p.text().includes(credential().credential));
  p.click("查看手输码");
  p.render();
  assert.ok(p.text().includes(credential().credential));
  p.click("撤销授权");
  p.modals.at(-1).resolve({confirm: true});
  await settle();
  await finish("REVOKED");
  assert.ok(!p.text().includes(credential().credential));
  assert.equal(p.canvas(), false);
  assert.ok(!p.button("生成接送二维码"));
});

test("current parent creates, enables and revokes a draft through the page, with one write per confirmation", async () => {
  const p = mountPickup();
  await p.finishRead("A", "DRAFT");
  p.click("保存接送安排");
  assert.equal(p.writes[0].path, "/parent/pickup/authorizations");
  assert.equal(p.writes[0].body.bindingId, uuid(100));
  assert.equal(p.writes[0].body.recipient, "guardian-self");
  p.writes[0].reply(projection("A", "DRAFT").authorizations[0]);
  await p.finishRead("A", "DRAFT");
  for (const [button, action, next] of [
    ["启用授权", "activate", "ACTIVE"],
    ["撤销授权", "revoke", "REVOKED"],
  ]) {
    const previous = p.writes.length;
    p.click(button);
    p.modals.at(-1).resolve({ confirm: true });
    await settle();
    assert.equal(p.writes.length, previous + 1);
    const write = p.writes.at(-1);
    assert.equal(write.account, "A");
    assert.equal(write.path, "/parent/pickup/authorizations/" + uuid(102) + "/" + action);
    assert.equal(write.body.version, 3);
    write.reply(projection("A", next).authorizations[0]);
    await p.finishRead("A", next);
  }
  assert.match(p.text(), /已撤销/u);
});
test("a signed-out pickup read offers login, and no fee or QR data survives", async () => {
  const p = mountPickup();
  await p.finishRead();
  p.events.hide();
  p.events.show();
  await settle();
  p.reads.at(-1).reply({}, 401);
  await settle();
  p.render();
  assert.ok(p.button("重新登录"));
  assert.equal(p.canvas(), false);
  assert.doesNotMatch(p.text(), /合成接送孩子A/u);
});

const staffLabels = (child) => ({
  studentLabel: "合成学生" + child,
  classLabel: "合成班级",
  recipientLabel: "合成接送人" + child,
  expiresAt: new Date(Date.now() + 120000).toISOString(),
});
const syntheticCode = (n) => n.repeat(43);
const checkLabels = {
  student: "核对学生本人",
  recipient: "核对接送人",
};
const allChecked = Object.keys(checkLabels);
async function staffReady(options) {
  const p = mountPickup({ staff: true, ...options });
  await p.flush();
  return p;
}
function enterCode(p, code) {
  p.control("Input").props.onInput({ detail: { value: code } });
  p.render();
}
test("老师核验临时代接时可见姓名、关系，必须逐项核对", async () => {
  const p = await staffReady();
  enterCode(p, syntheticCode("D"));
  p.click("查询接送信息");
  assert.equal(p.writes[0].contract, "2");
  p.writes[0].reply({ ...staffLabels("甲"), recipientLabel: "临时代接 · 合成代接人（亲属）" });
  await p.flush();
  assert.match(p.text(), /合成代接人（亲属）/u);
  assert.match(p.text(), /姓名和关系/u);
  for (const key of allChecked) checkRow(p, key, false);
});
function checkRow(p, key, checked) {
  const label = checkLabels[key];
  const state = checked ? "已核对" : "待核对";
  const row = p.button(label + state);
  assert.ok(row, label + "应整行可点击且显示" + state);
  assert.equal(row.props.ariaRole, "checkbox");
  assert.ok(row.props.ariaLabel.includes(label));
  assert.equal(row.props.ariaChecked, checked);
  return row;
}
function check(p, values = allChecked) {
  for (const key of allChecked) {
    const checked = !!p.button(checkLabels[key] + "已核对");
    const row = checkRow(p, key, checked);
    if (checked !== values.includes(key)) row.props.onClick();
  }
  p.render();
}
async function preview(p, child = "甲", code = syntheticCode("X")) {
  enterCode(p, code);
  p.click("查询接送信息");
  p.writes.at(-1).reply(staffLabels(child));
  await p.flush();
}

test("native camera hide/show roundtrip retains this employee's scan in either callback order", async () => {
  for (const callbackBeforeShow of [false, true]) {
    const p = await staffReady();
    p.click("扫描接送二维码");
    p.events.hide();
    p.render();
    if (callbackBeforeShow) {
      p.scans[0].resolve({ result: syntheticCode("X") });
      await p.flush();
      assert.equal(p.control("Input")?.props.value ?? "", "", "hidden page cannot expose a scan");
    }
    p.events.show();
    await p.flush();
    if (!callbackBeforeShow) {
      p.scans[0].resolve({ result: syntheticCode("X") });
      await p.flush();
    }
    assert.equal(p.control("Input")?.props.value, syntheticCode("X"));
    assert.equal(p.writes.length, 0, "scanning never previews or confirms automatically");
    p.click("查询接送信息");
    assert.equal(p.writes.length, 1);
    assert.equal(p.writes[0].body.credential, syntheticCode("X"));
  }
});

test("duplicate show on a visible staff page retains only the scan awaiting explicit lookup", async () => {
  const p = await staffReady();
  p.click("扫描接送二维码");
  p.scans[0].resolve({ result: syntheticCode("X") });
  await p.flush();
  assert.ok(p.control("Input").props.value === syntheticCode("X"));

  for (let i = 0; i < 2; i++) {
    p.events.show();
    await p.flush();
    assert.ok(p.control("Input").props.value === syntheticCode("X"), "visible page lost its scan");
    assert.equal(p.button("查询接送信息").props.disabled, false);
    assert.equal(p.writes.length, 0);
  }
  p.click("查询接送信息");
  assert.equal(p.writes.length, 1);
  assert.match(p.writes[0].path, /\/preview$/u);
  assert.ok(p.writes[0].body.credential === syntheticCode("X"));
  p.writes[0].reply(staffLabels("甲"));
  await p.flush();
  assert.match(p.text(), /合成学生甲/u);
  p.events.show();
  await p.flush();
  assert.doesNotMatch(p.text(), /合成学生甲|合成接送人甲/u);
  assert.equal(p.control("Input").props.value, "");
  assert.equal(p.writes.length, 1);
});

test("staff scan retention ends on hide, unload, identity or campus change, and manual edit", async () => {
  for (const [name, change] of [
    ["hide", (p) => p.events.hide()],
    ["unload", (p) => p.events.unload()],
    ["account", (p) => p.setStoredAccount("B")],
    ["campus", (p) => p.setCampus(uuid(902))],
    ["edit", (p) => enterCode(p, syntheticCode("Y"))],
  ]) {
    const p = await staffReady();
    p.click("扫描接送二维码");
    p.scans[0].resolve({ result: syntheticCode("X") });
    await p.flush();
    assert.ok(p.control("Input").props.value === syntheticCode("X"), name);
    change(p);
    p.events.show();
    await p.flush();
    assert.equal(p.control("Input").props.value, "", name);
    assert.equal(p.button("查询接送信息").props.disabled, true, name);
    assert.equal(p.writes.length, 0, name);
  }
});

test("duplicate show discards unrecognized QR content and restores after cancellation", async () => {
  for (const result of ["unrecognized synthetic QR", null]) {
    const p = await staffReady();
    p.click("扫描接送二维码");
    if (result === null) p.scans[0].reject(Error("cancel"));
    else p.scans[0].resolve({ result });
    await p.flush();
    p.events.show();
    await p.flush();
    assert.equal(p.control("Input").props.value, "");
    assert.equal(p.button("查询接送信息").props.disabled, true);
    assert.equal(p.button("扫描接送二维码").props.disabled, false);
    assert.equal(p.writes.length, 0);
  }
});

test("native camera cancellation recovers the form and campus changes discard its result", async () => {
  const cancelled = await staffReady();
  cancelled.click("扫描接送二维码");
  cancelled.events.hide();
  cancelled.scans[0].reject(Error("cancel"));
  await cancelled.flush();
  cancelled.events.show();
  await cancelled.flush();
  assert.match(cancelled.text(), /扫码已取消/u);
  assert.equal(cancelled.control("Input")?.props.value, "");
  cancelled.click("扫描接送二维码");
  assert.equal(cancelled.scans.length, 2);

  const moved = await staffReady();
  moved.click("扫描接送二维码");
  moved.events.hide();
  moved.setCampus(uuid(902));
  moved.events.show();
  await moved.flush();
  moved.scans[0].resolve({ result: syntheticCode("X") });
  await moved.flush();
  assert.equal(moved.control("Input")?.props.value ?? "", "");
  assert.equal(moved.writes.length, 0);
});

test("staff credential input retains the last native edit before a render", async () => {
  const p = await staffReady();
  const input = p.control("Input");
  for (const letter of ["X", "Y"]) {
    input.props.onInput({ detail: { value: syntheticCode(letter) } });
  }
  p.render();
  p.click("查询接送信息");
  assert.equal(p.writes.length, 1);
  assert.ok(p.writes[0].body.credential === syntheticCode("Y"));
});

test("unchecking a required item before the next render prevents staff confirmation", async () => {
  const p = await staffReady();
  await preview(p);
  const [student, recipient] = allChecked.map((key) => checkRow(p, key, false));
  for (const row of [student, recipient, recipient]) row.props.onClick();
  p.render();
  checkRow(p, "student", true);
  checkRow(p, "recipient", false);
  assert.doesNotMatch(p.text(), /确认有效授权/);
  const button = p.button("确认离校");
  assert.equal(button.props.disabled, true);
  button.props.onClick();
  await p.flush();
  assert.equal(p.modals.length, 0);
  assert.equal(p.writes.length, 1);
});

test("taps from an old staff preview cannot check a new entry or a replaced employee's form", async () => {
  const p = await staffReady();
  await preview(p);
  const oldRows = allChecked.map((key) => checkRow(p, key, false));
  p.click("取消并重新扫码");
  p.render();
  await preview(p, "乙", syntheticCode("Y"));
  for (const row of oldRows) row.props.onClick();
  p.render();
  for (const key of allChecked) checkRow(p, key, false);
  assert.match(p.text(), /合成学生乙/u);
  const currentRow = checkRow(p, "student", false);
  await p.switchAccount();
  currentRow.props.onClick();
  p.render();
  assert.doesNotMatch(p.text(), /合成学生乙|已核对/u);
  assert.ok(p.button("重新确认账号"));
  assert.equal(p.modals.length, 0);
  assert.equal(p.writes.length, 2);
});

test("staff scans and previews without checking out, then explicitly checks both people before one confirmation", async () => {
  const p = await staffReady();
  p.click("扫描接送二维码");
  p.scans[0].resolve({ result: syntheticCode("X") });
  await p.flush();
  assert.equal(p.writes.length, 0);
  p.click("查询接送信息");
  assert.match(p.writes[0].path, /\/preview$/u);
  p.writes[0].reply(staffLabels("甲"));
  await p.flush();
  assert.match(p.text(), /合成学生甲/u);
  assert.equal(p.button("确认离校").props.disabled, true);
  check(p, ["student"]);
  const confirm = p.button("确认离校");
  assert.equal(confirm.props.disabled, true);
  confirm.props.onClick();
  await p.flush();
  assert.equal(p.modals.length, 0);
  assert.equal(p.writes.length, 1);
  check(p);
  p.click("确认离校");
  p.modals[0].resolve({ confirm: false });
  await p.flush();
  assert.equal(p.writes.length, 1);
  assert.match(p.text(), /合成学生甲/u);
  const checked = p.button("确认离校");
  checked.props.onClick();
  checked.props.onClick();
  await p.flush();
  assert.equal(p.modals.length, 2, "one confirmation dialog per action");
  p.modals[1].resolve({ confirm: true });
  await p.flush();
  assert.equal(p.writes.length, 2);
  assert.match(p.writes[1].path, /\/confirm$/u);
  assert.equal(p.writes[1].body.credential === syntheticCode("X"), true);
  assert.deepEqual(Object.values(p.writes[1].body.checks), [true, true, "server"]);
  p.writes[1].reply({ id: uuid(408), status: "COMPLETED" });
  await p.flush();
  checked.props.onClick();
  await p.flush();
  assert.equal(p.modals.length, 2);
  assert.equal(p.writes.length, 2);
  assert.match(p.text(), /离校状态已更新/u);
  assert.equal(p.reads.length, 2);
  assert.equal(p.reads[1].path, "/staff/pickup/records");
  p.reads[1].reply([{ studentLabel: "合成记录乙", classLabel: "合成班", occurredAt: "2026-12-18T09:30:00.000Z", kind: "delegate" }]);
  await p.flush();
  assert.match(p.text(), /合成记录乙/);
  assert.match(p.text(), /17:30/);
  p.reads[0].reply([]);
  await p.flush();
  assert.match(p.text(), /合成记录乙/);
  await p.switchAccount();
  p.render();
  assert.doesNotMatch(p.text(), /合成记录乙/);
  assert.doesNotMatch(p.text(), /合成学生甲|合成接送人甲/u);
});

test("a staff preview is bound to the entered credential, not a later edit or older response", async () => {
  const p = await staffReady();
  enterCode(p, syntheticCode("X"));
  p.click("查询接送信息");
  enterCode(p, syntheticCode("Y"));
  p.click("查询接送信息");
  assert.equal(p.writes[1].body.credential === syntheticCode("Y"), true);
  p.writes[1].reply(staffLabels("乙"));
  await p.flush();
  p.writes[0].reply(staffLabels("甲"));
  await p.flush();
  assert.doesNotMatch(p.text(), /合成学生甲|合成接送人甲/u);
  assert.match(p.text(), /合成学生乙/u);
  check(p);
  p.click("确认离校");
  p.modals.at(-1).resolve({ confirm: true });
  await p.flush();
  assert.equal(p.writes.at(-1).body.credential === syntheticCode("Y"), true);
});

test("old staff modals cannot complete a handoff after reauthentication, hiding, unloading or returning", async () => {
  for (const exit of ["switch", "hide", "unload", "back"]) {
    const p = await staffReady();
    await preview(p);
    check(p);
    p.click("确认离校");
    if (exit === "switch") await p.switchAccount();
    else if (exit === "back") p.click("返回工作台");
    else p.events[exit]?.();
    p.render();
    p.modals[0].resolve({ confirm: true });
    await p.flush();
    assert.equal(p.writes.length, 1, exit);
    assert.doesNotMatch(p.text(), /合成学生甲|合成接送人甲/u);
    if (exit === "switch" || exit === "hide") {
      if (exit === "switch") p.click("重新确认账号");
      else {
        await p.switchAccount();
        p.events.show();
      }
      await p.flush();
      await preview(p, "乙", syntheticCode("Y"));
      assert.equal(p.writes.at(-1).account, "B");
      assert.match(p.text(), /合成学生乙/u);
    }
  }
});

test("a cancelled or late camera cannot apply a credential to a replacement staff account", async () => {
  const p = await staffReady();
  const scan = p.button("扫描接送二维码");
  scan.props.onClick();
  scan.props.onClick();
  await p.flush();
  assert.equal(p.scans.length, 1);
  p.scans[0].reject(Error("cancel"));
  await p.flush();
  assert.equal(p.writes.length, 0);
  p.click("扫描接送二维码");
  await p.switchAccount();
  p.scans[1].resolve({ result: syntheticCode("X") });
  await p.flush();
  assert.equal(p.writes.length, 0);
  assert.equal(!!p.control("Input")?.props.value, false);
  assert.ok(!p.button("查询接送信息") || p.button("查询接送信息").props.disabled);
  const fresh = await staffReady({ role: "PARENT" });
  assert.equal(fresh.writes.length, 0);
  assert.ok(!fresh.button("扫描接送二维码") || fresh.button("扫描接送二维码").props.disabled);
});

test("denied or stale handoffs clear labels and require fresh checks without replay", async () => {
  for (const code of [401, 403, 404, 409, 503]) {
    const p = await staffReady();
    await preview(p);
    check(p);
    p.click("确认离校");
    p.modals[0].resolve({ confirm: true });
    await p.flush();
    p.writes[1].reply({}, code);
    await p.flush();
    assert.doesNotMatch(p.text(), /合成学生甲|合成接送人甲|离校状态已更新/u);
    assert.equal(p.button("确认离校"), undefined);
    assert.equal(p.writes.length, 2);
    if (code === 401) {
      p.click("重新登录");
      assert.deepEqual(p.redirects, ["/pages/auth/login/index"]);
    } else assert.equal(p.button("重新登录"), undefined);
  }
});

test("a hidden staff lookup, scan or completion cannot replace a later employee's preview", async () => {
  for (const action of ["preview", "scan", "confirm"]) {
    for (const code of action === "scan" ? [200] : [200, 401, 403]) {
      const p = await staffReady();
      if (action === "scan") p.click("扫描接送二维码");
      else if (action === "preview") {
        enterCode(p, syntheticCode("X"));
        p.click("查询接送信息");
      } else {
        await preview(p);
        check(p);
        p.click("确认离校");
        p.modals[0].resolve({ confirm: true });
        await p.flush();
      }
      const old = p.writes.at(-1);
      p.events.hide();
      await p.switchAccount();
      p.events.show();
      await p.flush();
      await preview(p, "乙", syntheticCode("Y"));
      if (action === "scan") p.scans[0].resolve({ result: syntheticCode("X") });
      else
        old.reply(
          action === "preview" ? staffLabels("甲") : { id: uuid(411), status: "COMPLETED" },
          code,
        );
      await p.flush();
      assert.match(p.text(), /合成学生乙/u);
      assert.doesNotMatch(p.text(), /合成学生甲|已过期|离校状态已更新/u);
      assert.equal(p.button("重新登录"), undefined);
    }
  }
});

test("missing recipient and legacy records never permit creating, activating or issuing", async () => {
  for (const status of ["ACTIVE", "DRAFT"]) {
    const p = mountPickup();
    await settle();
    const source = projection("A", status);
    delete source.bindings[0].recipientLabel;
    source.authorizations[0].recipient = "pickup-alpha";
    p.reads.at(-1).reply(source);
    await p.flush();
    assert.match(p.text(), /联系校区/u);
    for (const label of ["本人接送，生成二维码", "委托他人接送", "保存接送安排", "启用授权", "生成接送二维码"]) {
      const btn = p.button(label);
      assert.ok(!btn || btn.props.disabled);
    }
    if (status === "ACTIVE") assert.ok(p.button("撤销授权"));
    assert.equal(p.writes.length, 0);
  }
});
test("expired handoffs never acquire fresh checks or show a success receipt", async () => {
  const p = await staffReady();
  enterCode(p, syntheticCode("G"));
  p.click("查询接送信息");
  p.writes[0].reply({...staffLabels("甲"), expiresAt:"2024-01-01T16:00:00.000Z"});
  await p.flush();
  assert.match(p.text(), /已过期/u);
  assert.equal(p.button("确认离校"), undefined);
  assert.doesNotMatch(p.text(), /合成学生甲/u);
});
test("a preview expiring while the confirmation dialog is open cannot be sent", async () => {
  const p = await staffReady();
  await preview(p);
  check(p);
  p.click("确认离校");
  await p.flush();
  assert.equal(p.timers.size, 1);
  for (const fn of p.timers.values()) fn();
  p.modals[0].resolve({ confirm: true });
  await p.flush();
  assert.equal(p.writes.length, 1);
  assert.match(p.text(), /已过期/u);
  assert.doesNotMatch(p.text(), /已核对|合成学生甲/u);
});

test("首次扫码的具体考勤条件直接显示，补录后可用同一个未使用的凭证继续核验", async () => {
  for (const [code, label] of [
    ["PICKUP_NOT_ARRIVED","尚无今日到校记录"],["PICKUP_ALREADY_DEPARTED","已登记离校"],
    ["PICKUP_ATTENDANCE_PENDING","考勤正在纠错"],["PICKUP_ARRIVAL_TIME","到校时间尚未到"],
    ["PICKUP_CREDENTIAL_USED","已完成核验"],["PICKUP_CREDENTIAL_EXPIRED","已过期"],["PICKUP_CREDENTIAL_REPLACED","已更新或撤销"],
  ]) {
    const p=await staffReady(), credential=syntheticCode("F");
    p.click("扫描接送二维码");p.scans[0].resolve({result:credential});await p.flush();
    p.click("查询接送信息");
    p.writes[0].reply({},409,code);await p.flush();
    assert.ok(p.text().includes(label),code);
    assert.equal(p.button("确认离校"),undefined);
    if(code==="PICKUP_NOT_ARRIVED"){
      await preview(p,"甲",credential);check(p);
      assert.equal(p.button("确认离校").props.disabled,false);
      assert.equal(p.writes.filter(w=>w.path.endsWith("/confirm")).length,0);
    }
  }
});
