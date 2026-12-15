import assert from "node:assert/strict";
import test from "node:test";
import { StudentCreation, fresh, saveDirectory, validateStudent } from "./directory-save.ts";

test("student forms reject incomplete contacts and invalid names before saving", () => {
  const input = { ...fresh("模拟班级"), name: "模拟甲" };
  assert.equal(validateStudent(input), "");
  assert.ok(validateStudent({ ...input, name: " " }));
  assert.ok(validateStudent({ ...input, emergency_contact: { name: "模拟联系人", phone: "" } }));
});

test("a confirmed write with a failed read is saved, and retrying the read never posts", async () => {
  let writes = 0;
  let reads = 0;
  const read = async () => {
    if (++reads === 1) throw new Error("模拟断网");
  };
  const outcome = await saveDirectory(async () => {
    writes++;
    return { saved: true };
  }, read);
  assert.equal(outcome, "STALE");
  await read();
  assert.deepEqual([writes, reads], [1, 2]);
  await assert.rejects(saveDirectory(async () => ({}), read));
  assert.equal(reads, 2);
});

test("an uncertain create retains just one opaque operation per role and campus until resolved", async () => {
  const session = new Map<string, string>();
  const storage = {
    getItem: (key: string) => session.get(key) ?? null,
    setItem: (key: string, value: string) => { session.set(key, value); },
    removeItem: (key: string) => { session.delete(key); },
  };
  const scope = "admin/tenant/campus";
  const first = new StudentCreation(scope, storage);
  const id = first.begin();
  await assert.rejects(saveDirectory(async () => { throw new Error("模拟超时"); }, async () => {
    assert.fail("未确认写入不能标记成功");
  }));
  assert.equal(first.begin(), id);
  assert.deepEqual([...session.values()], [id]);
  assert.notEqual(new StudentCreation("staff/tenant/campus", storage).id, id);
  assert.notEqual(new StudentCreation("admin/tenant/other", storage).id, id);
  const reopened = new StudentCreation(scope, storage);
  assert.equal(reopened.begin(), id);
  assert.equal(reopened.reconcile([{ id: "different" }]), false);
  assert.equal(reopened.reconcile([{ id }]), true);
  assert.equal(session.size, 0);
  assert.notEqual(reopened.begin(), id, "同名学生的新草稿使用新操作编号");
});
