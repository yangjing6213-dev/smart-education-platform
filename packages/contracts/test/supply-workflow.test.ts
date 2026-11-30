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
