import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadSupplies, saveSupply, actSupply } from "../src/supplies/supply-workflow.ts";
const id = "a1652000-0000-4000-8000-000000000001",
  draft = {
    classRef: "虚构一班",
    catalog: "STATIONERY_SET",
    quantity: 2,
    purpose: "CLASS_ACTIVITY",
  };
const row = {
  ...draft,
  id,
  version: 1,
  status: "DRAFT",
  authorLabel: "虚构老师",
  reviewerLabel: null,
  claimerLabel: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
};
test("Mini administrator reviews use only the administrator route and allowed decisions",async()=>{
 assert.deepEqual(await loadSupplies(async path=>{assert.equal(path,"/admin/supply-requests?format=supply-v3");return {records:[],classes:[],canCreate:false,canReview:true};},true),{records:[],classes:[],canCreate:false,canReview:true});
 const ready={...row,status:"READY",version:3,reviewerLabel:"虚构管理员"};
 assert.deepEqual(await actSupply(async(path,body)=>{assert.equal(path,"/admin/supply-requests/"+id+"/review?format=supply-v3");assert.deepEqual(body,{version:2,action:"CONFIRM"});return ready;},id,{version:2,action:"CONFIRM"},true),ready);
 let sent=false;await assert.rejects(actSupply(async()=>{sent=true;},id,{version:2,action:"CLAIM"},true));assert.equal(sent,false);
});
test("Mini supply client refuses an admin projection and forged fields", async () => {
  assert.deepEqual(
    await loadSupplies(async (path) => {
      assert.equal(path, "/staff/supply-requests?format=supply-v3");
      return { records: [row], classes: [draft.classRef], canCreate: true, canReview: false };
    }),
    { records: [row], classes: [draft.classRef], canCreate: true, canReview: false },
  );
  await assert.rejects(
    loadSupplies(async () => ({ records: [], classes: [], canCreate: false, canReview: true })),
  );
  let sent = false;
  await assert.rejects(
    saveSupply(
      async () => {
        sent = true;
      },
      { ...draft, tenantId: id },
    ),
  );
  assert.equal(sent, false);
});
test("Mini supply writes verify exact version, identity and resulting state", async () => {
  assert.deepEqual(
    await saveSupply(async (path, body) => {
      assert.equal(path, "/staff/supply-requests?format=supply-v3");
      assert.deepEqual(body, draft);
      return row;
    }, draft),
    row,
  );
  await assert.rejects(saveSupply(async () => ({ ...row, quantity: 19 }), draft));
  const submitted = { ...row, status: "SUBMITTED", version: 2 };
  assert.deepEqual(
    await actSupply(
      async (path, body) => {
        assert.equal(path, "/staff/supply-requests/" + id + "/command?format=supply-v3");
        assert.deepEqual(body, { version: 1, action: "SUBMIT" });
        return submitted;
      },
      id,
      { version: 1, action: "SUBMIT" },
    ),
    submitted,
  );
  await assert.rejects(
    actSupply(async () => ({ ...submitted, id: "a1652000-0000-4000-8000-000000000002" }), id, {
      version: 1,
      action: "SUBMIT",
    }),
  );
  let sent = false;
  await assert.rejects(
    actSupply(
      async () => {
        sent = true;
      },
      id,
      { version: 1, action: "CONFIRM" },
    ),
  );
  assert.equal(sent, false);
});

test("Mini custom supply creation and editing preserve and verify the actual item name", async () => {
  const custom = { ...draft, catalog: "CUSTOM", customName: "合成拼图" }, customRow = { ...row, ...custom };
  assert.deepEqual(await saveSupply(async (path, body) => {
    assert.equal(path, "/staff/supply-requests?format=supply-v3"); assert.deepEqual(body, custom); return customRow;
  }, custom), customRow);
  const changed = { ...custom, customName: "合成拼图补充件" };
  assert.deepEqual(await saveSupply(async (path, body) => {
    assert.equal(path, "/staff/supply-requests/" + id + "/edit?format=supply-v3");
    assert.deepEqual(body, { catalog: "CUSTOM", customName: changed.customName, quantity: 2, purpose: "CLASS_ACTIVITY", version: 1 });
    return { ...customRow, customName: changed.customName, version: 2 };
  }, changed, { id, version: 1 }), { ...customRow, customName: changed.customName, version: 2 });
  await assert.rejects(saveSupply(async () => ({ ...customRow, customName: "错误物资" }), custom));
  assert.deepEqual(await loadSupplies(async () => ({ records: [customRow], classes: [draft.classRef], canCreate: true, canReview: false })),
    { records: [customRow], classes: [draft.classRef], canCreate: true, canReview: false });
  let sent = false;
  await assert.rejects(saveSupply(async () => { sent = true; }, { ...draft, customName: "不可混入固定物资" }));
  assert.equal(sent, false);
});

test("Mini custom supply choices open an add and remove dialog from the native picker", async () => {
  const source = await readFile(new URL("../src/components/custom-choice-picker.tsx", import.meta.url), "utf8");
  assert.match(source, /<Picker\s+mode="selector"/);
  assert.match(source, /range=\{\[\.\.\.options, "自定义选项"\]/);
  assert.match(source, /ariaRole="dialog"/);
  assert.match(source, /placeholder=\{"输入新的" \+ label \+ "名称"\}/);
  assert.match(source, /value=\{name\}/);
  assert.match(source, /添加并选用/);
  assert.match(source, /remove\(item\)/);
});

test("校区共用和自定义用途保存、编辑及回读校验",async()=>{
 const shared={...draft,classRef:"校区共用",campusShared:true,customPurpose:"模拟素材"};
 const saved={...row,...shared};
 assert.deepEqual(await saveSupply(async(path,body)=>{assert.equal(path,"/staff/supply-requests?format=supply-v3");assert.deepEqual(body,shared);return saved;},shared),saved);
 const edited=await saveSupply(async(path,body)=>{assert.equal(body.customPurpose,shared.customPurpose);assert.equal("classRef" in body,false);return {...saved,version:2};},shared,{id,version:1});
 assert.equal(edited.customPurpose,shared.customPurpose);
 await assert.rejects(saveSupply(async()=>({...saved,campusShared:undefined}),shared));
 await assert.rejects(saveSupply(async()=>({...saved,customPurpose:"其他模拟用途"}),shared));
});
