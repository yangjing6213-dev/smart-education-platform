import assert from "node:assert/strict";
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
 assert.deepEqual(await loadSupplies(async path=>{assert.equal(path,"/admin/supply-requests");return {records:[],classes:[],canCreate:false,canReview:true};},true),{records:[],classes:[],canCreate:false,canReview:true});
 const ready={...row,status:"READY",version:3,reviewerLabel:"虚构管理员"};
 assert.deepEqual(await actSupply(async(path,body)=>{assert.equal(path,"/admin/supply-requests/"+id+"/review");assert.deepEqual(body,{version:2,action:"CONFIRM"});return ready;},id,{version:2,action:"CONFIRM"},true),ready);
 let sent=false;await assert.rejects(actSupply(async()=>{sent=true;},id,{version:2,action:"CLAIM"},true));assert.equal(sent,false);
});
test("Mini supply client refuses an admin projection and forged fields", async () => {
  assert.deepEqual(
    await loadSupplies(async (path) => {
      assert.equal(path, "/staff/supply-requests");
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
      assert.equal(path, "/staff/supply-requests");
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
        assert.equal(path, "/staff/supply-requests/" + id + "/command");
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
