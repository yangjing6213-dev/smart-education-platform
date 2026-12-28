import assert from "node:assert/strict";
import { test } from "node:test";
import { createDraft, loadDrafts, submitDraft } from "../src/notices/staff-notices.ts";

const sample = {
  id:"00000000-0000-4000-8000-000000000047", classRef:"模拟班", templateCode:"CLASS_ACTIVITY",
  version:1, status:"DRAFT", published:false, target:"CLASS", title:"模拟活动", body:"模拟活动通知",
  createdAt:"2026-12-14T00:00:00.000Z", updatedAt:"2026-12-14T00:00:00.000Z", synthetic:true,
};
const classes = ["模拟班"];
const read = (notices, classRefs = classes) => loadDrafts(async path => {
  if (path === "/staff/notices/targets") return {classRefs};
  assert.equal(path, "/staff/notices");
  return notices;
});

test("仅授权班级的通知可见，旧版缺班级信息的记录不可送审", async () => {
  const { classRefs, rows } = await read([sample, {...sample, id:"00000000-0000-4000-8000-000000000048", classRef:"模拟其他班"}]);
  assert.deepEqual(classRefs, classes);
  assert.deepEqual(rows.map(row => row.classRef), classes);
  const old = {...sample}; delete old.classRef;
  assert.equal((await read([old])).rows.length,0);
  await assert.rejects(read([{...sample, guardianPhone: "模拟隐私字段"}]));
  await assert.rejects(read([sample], [...classes,...classes]));
  await assert.rejects(read([{...sample, status:"PUBLISHED"}]));
});

test("只起草当前班级固定活动模板，提交仅带版本，越权、过期和身份错配均不可确认", async () => {
  const posts = [];
  const post = async (url, data) => {
    posts.push({url,data});
    return url.endsWith("/submit") ? {...sample, version:2, status:"SUBMITTED"} : sample;
  };
  await assert.rejects(createDraft(post, classes, "模拟其他班"));
  await assert.rejects(submitDraft(post, [], sample));
  await assert.rejects(submitDraft(post, classes, {...sample,status:"SUBMITTED"}));
  assert.equal(posts.length,0);
  const draft = await createDraft(post, classes, classes[0]);
  const pending = await submitDraft(post, classes, draft);
  assert.equal(pending.status,"SUBMITTED");
  assert.deepEqual(posts, [
    {url:"/staff/notices",data:{templateCode:"CLASS_ACTIVITY",classRef:classes[0]}},
    {url:"/staff/notices/" + sample.id + "/submit",data:{version:1}},
  ]);
  await assert.rejects(submitDraft(async () => ({...pending,version:1}), classes, draft));
  await assert.rejects(submitDraft(async () => ({...sample,status:"SUBMITTED",version:2,classRef:"模拟乙班"}), classes, draft));
});
test("通知重试沿用原始编号，禁止用另一个草稿回执代替", async () => {
  const post = async (_, data) => { assert.equal(data.draftId, sample.id); return sample; };
  assert.equal((await createDraft(post, classes, classes[0], sample.id)).id, sample.id);
  await assert.rejects(createDraft(async () => sample, classes, classes[0], "00000000-0000-4000-8000-000000000099"));
});
