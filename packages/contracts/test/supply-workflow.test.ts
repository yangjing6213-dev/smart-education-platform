import assert from "node:assert/strict";
import test from "node:test";
import {
  parseSupplyDraft,
  parseSupplyEdit,
  parseSupplyCommand,
  parseSupplyProjection,
} from "../src/supply-workflow.js";

test("supply inputs accept only assigned-class fields and bounded fixed choices", () => {
  const draft = {
    classRef: "虚构一班",
    catalog: "STATIONERY_SET",
    quantity: 2,
    purpose: "CLASS_ACTIVITY",
  };
  assert.deepEqual(parseSupplyDraft(draft), draft);
  for (const bad of [
    { ...draft, tenantId: "foreign" },
    { ...draft, classRef: "" },
    { ...draft, quantity: 0 },
    { ...draft, quantity: 21 },
    { ...draft, quantity: 1.5 },
    { ...draft, catalog: "__proto__" },
    { ...draft, purpose: "other" },
  ])
    assert.equal(parseSupplyDraft(bad), null);
  assert.deepEqual(
    parseSupplyEdit({ version: 2, catalog: draft.catalog, quantity: 3, purpose: draft.purpose }),
    { version: 2, catalog: draft.catalog, quantity: 3, purpose: draft.purpose },
  );
  assert.equal(parseSupplyEdit({ ...draft, version: 2 }), null);
  for (const action of ["SUBMIT", "CANCEL", "CLAIM", "CONFIRM", "RETURN", "OUT_OF_STOCK"])
    assert.deepEqual(parseSupplyCommand({ version: 1, action }), { version: 1, action });
  for (const input of [
    { version: 0, action: "CLAIM" },
    { version: 1, action: "DELETE" },
    { version: 1, action: "CLAIM", actorId: "foreign" },
  ])
    assert.equal(parseSupplyCommand(input), null);
});

test("supply projections reject private fields, duplicate records and invalid states", () => {
  const row = {
    id: "a1652000-0000-4000-8000-000000000001",
    version: 1,
    classRef: "虚构一班",
    catalog: "STATIONERY_SET",
    quantity: 2,
    purpose: "CLASS_ACTIVITY",
    status: "DRAFT",
    authorLabel: "虚构老师",
    reviewerLabel: null,
    claimerLabel: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  };
  const data = { records: [row], classes: ["虚构一班"], canCreate: true, canReview: false };
  assert.deepEqual(parseSupplyProjection(data), data);
  for (const bad of [
    { ...data, records: [row, row] },
    { ...data, classes: ["虚构一班", "虚构一班"] },
    { ...data, canReview: true },
    { ...data, records: [{ ...row, password: "hidden" }] },
    { ...data, records: [{ ...row, quantity: 99 }] },
    { ...data, records: [{ ...row, status: "PAID" }] },
    { ...data, records: [{ ...row, status: "CLAIMED", claimerLabel: null }] },
  ])
    assert.equal(parseSupplyProjection(bad), null);
  assert.deepEqual(
    parseSupplyProjection({ records: [], classes: [], canCreate: false, canReview: true }),
    { records: [], classes: [], canCreate: false, canReview: true },
  );
});

test("custom supply names are independent bounded fields and fixed choices keep their exact shape", () => {
  const draft = { classRef: "虚构一班", catalog: "CUSTOM", customName: "合成拼图", quantity: 2, purpose: "CLASS_ACTIVITY" };
  assert.deepEqual(parseSupplyDraft(draft), draft);
  const edit = { version: 2, catalog: "CUSTOM", customName: "合成拼图补充件", quantity: 3, purpose: "DAILY_OPERATION" };
  assert.deepEqual(parseSupplyEdit(edit), edit);
  for (const customName of ["", " ", " 合成拼图", "合成拼图 ", "合成\n拼图", "合成\u007f拼图", "合成\u0085拼图", "物".repeat(81)])
    assert.equal(parseSupplyDraft({ ...draft, customName }), null);
  assert.equal(parseSupplyDraft({ ...draft, customName: undefined }), null);
  assert.equal(parseSupplyDraft({ ...draft, catalog: "STATIONERY_SET" }), null);
  assert.equal(parseSupplyDraft({ ...draft, tenantId: "foreign" }), null);
  assert.equal(parseSupplyEdit({ ...edit, classRef: draft.classRef }), null);
  const row = { ...draft, id: "a1652000-0000-4000-8000-000000000001", version: 1, status: "DRAFT", authorLabel: "虚构老师",
    reviewerLabel: null, claimerLabel: null, createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z" };
  const data = { records: [row], classes: [draft.classRef], canCreate: true, canReview: false };
  assert.deepEqual(parseSupplyProjection(data), data);
  assert.equal(parseSupplyProjection({ ...data, records: [{ ...row, customName: "" }] }), null);
  assert.equal(parseSupplyProjection({ ...data, records: [{ ...row, catalog: "STATIONERY_SET" }] }), null);
});

test("shared supplies and custom purpose details must survive validation without relaxing the base category", () => {
  const draft = { classRef: "校区共用", campusShared: true, catalog: "CUSTOM", customName: "模拟画纸",
    quantity: 1, purpose: "DAILY_OPERATION", customPurpose: "模拟读书角布置" };
  assert.deepEqual(parseSupplyDraft(draft), draft);
  const { classRef, campusShared, ...fields } = draft;
  assert.deepEqual(parseSupplyEdit({ ...fields, version: 1 }), { ...fields, version: 1 });
  assert.equal(parseSupplyEdit({ ...fields, version: 1, campusShared }), null);
  assert.equal(parseSupplyEdit({ ...fields, version: 1, classRef }), null);
  for (const change of [{ classRef: "模拟其他班" }, { campusShared: false }, { purpose: "ANY" },
    { customPurpose: " " }, { customPurpose: "含\n换行" }, { customPurpose: "长".repeat(41) },
    { customName: "日常文具包" }, { customName: "模拟\u202e" },
    { customPurpose: "日常运营" }, { customPurpose: " 其他" }, { customPurpose: null }]) {
    assert.equal(parseSupplyDraft({ ...draft, ...change }), null);
  }
  const row = { ...draft, id: "a1652000-0000-4000-8000-000000000012", version: 1, status: "DRAFT", authorLabel: "模拟老师",
    reviewerLabel: null, claimerLabel: null, createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z" };
  const projection = { records: [row], classes: [], canCreate: false, canReview: true };
  assert.deepEqual(parseSupplyProjection(projection), projection);
  assert.equal(parseSupplyProjection({ ...projection, records: [{ ...row, classRef: "模拟其他班" }] }), null);
});

test("purchase amounts are cents; legacy drafts may omit the amount", () => {
  const draft = { classRef: "模拟班", catalog: "CLEANING_SET", quantity: 1, purpose: "DAILY_OPERATION" };
  for (const purchaseAmountCents of [0, 1234, 2147483647, null]) {
    const data = { ...draft, purchaseAmountCents };
    assert.deepEqual(parseSupplyDraft(data), data);
  }
  for (const purchaseAmountCents of [-1, 1.01, 2147483648, "100", undefined])
    assert.equal(parseSupplyDraft({ ...draft, purchaseAmountCents }), null);
});
