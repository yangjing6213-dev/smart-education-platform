import { parseFeeView, parseFeeTotals, parseFeeRegistration } from "../src/fee-collections.js";
import assert from "node:assert/strict";
import test from "node:test";
import { sameDailyValues } from "../src/workbench-draft.js";
import { purchaseCents, sameSupplyDraft, supplyCostLabel, type SupplyDraft } from "../src/supply-workflow.js";

test("B05 saving a different custom note or attendance is not a receipt for this edit", () => {
  const daily = { arrival: "LATE", homework: "CUSTOM", activity: "OBSERVED", classroom: "ROUTINE", followUp: "NONE", reportNote: "模拟分组练习" };
  assert.ok(sameDailyValues(daily, { ...daily, reportNote: "  模拟分组练习  " }));
  assert.ok(!sameDailyValues(daily, { ...daily, reportNote: "模拟补充" }));
  assert.ok(!sameDailyValues(daily, { ...daily, arrival: "ARRIVED_AS_PLANNED" }));
});

test("B17 B18 optional price stays different from free through confirmation", () => {
  assert.equal(purchaseCents(""), undefined);
  assert.equal(purchaseCents("0"), 0);
  assert.equal(purchaseCents("15.67"), 1567);
  assert.equal(purchaseCents("21474836.47"), 2147483647);
  for (const wrong of ["-1", "0.999", "21474836.48", "1e2"]) assert.equal(purchaseCents(wrong), undefined);
  const draft: SupplyDraft = { classRef: "模拟班", catalog: "CUSTOM", customName: "彩纸", quantity: 3, purpose: "CLASS_ACTIVITY" };
  assert.ok(sameSupplyDraft(draft, { ...draft, purchaseAmountCents: null }));
  assert.equal(supplyCostLabel(null), "待核价");
  assert.equal(supplyCostLabel(0), "0.00 元（免费）");
  assert.equal(supplyCostLabel(1567), "15.67 元");
  for (const diff of [{ quantity: 1 }, { classRef: "模拟乙班" }, { purchaseAmountCents: 0 }, { customName: "画笔" }]) {
    assert.ok(!sameSupplyDraft(draft, { ...draft, ...diff }));
  }
});

import { schoolMonth, monthlyWriter, type MonthlyWriter } from "../src/monthly-feedback.js";
test("B08 B09 B16 Beijing month rollover and restricted class choice", () => {
  assert.equal(schoolMonth(Date.parse("2026-12-31T15:59:59Z")), "2026-12");
  assert.equal(schoolMonth(Date.parse("2026-12-31T16:00:00Z")), "2027-01");
  const writer: MonthlyWriter = { scope: "a".repeat(64), classes: ["模拟甲", "模拟乙"] };
  assert.deepEqual(monthlyWriter(writer), writer);
  assert.equal(monthlyWriter({ ...writer, classes: ["模拟乙", "模拟乙"] }), null);
  assert.equal(monthlyWriter({ ...writer, classes: [""] }), null);
  assert.equal(monthlyWriter({ ...writer, scope: "" }), null);
});

test("B02 B03 fee pages reject scope overrides and unsafe totals", () => {
  assert.deepEqual(parseFeeView("2.3", undefined, undefined), { documents: 2, rows: 3, name: "", classroom: "" });
  assert.equal(parseFeeView("1.0", undefined, undefined), null);
  assert.equal(parseFeeView("1.2.3", undefined, undefined), null);
  assert.equal(parseFeeView("1.1", "a%0d%0ab", undefined), null);
  const money = { currency: "CNY", chargeMinor: 500, refundMinor: 1, paymentMinor: 201, balanceDueMinor: 300 };
  assert.deepEqual(parseFeeTotals(money), money);
  assert.equal(parseFeeTotals({ ...money, balanceDueMinor: 301 }), null);
  assert.equal(parseFeeTotals({ ...money, refundMinor: Number.MAX_SAFE_INTEGER }), null);
});

test("B27 offline registration never accepts amounts or a blank correction", () => {
  const input = { expected_version: 1, action: "SETTLE" };
  assert.deepEqual(parseFeeRegistration(input), input);
  assert.equal(parseFeeRegistration({ ...input, amount: 50 }), null);
  assert.equal(parseFeeRegistration({ ...input, action: "CORRECT", reason: " " }), null);
  assert.equal(parseFeeRegistration({ ...input, action: "CORRECT", reason: " 模拟核对有误 " })?.reason, "模拟核对有误");
});

test("A renewed offline registration has a distinct action and a mandatory reason", () => {
  const input = { expected_version: 3, action: "RECHECK" };
  for (const reason of [undefined, "", " ", "a\nb", "字".repeat(121)]) {
    assert.equal(parseFeeRegistration({ ...input, reason }), null);
  }
  assert.equal(parseFeeRegistration(input), null);
  assert.equal(parseFeeRegistration({ ...input, reason: "核实", amount: 1 }), null);
  assert.deepEqual(parseFeeRegistration({ ...input, reason: " 复核已收齐 " }), { ...input, reason: "复核已收齐" });
});
