import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseTeacherInput,
  parseParentReviewInput,
  parseReviewDecision,
  publicReview,
  publicTeacher,
} from "../src/website-community.js";

test("teacher fields accept text only, reject forged scope and preserve authorized publication", () => {
  const input = {
    name: "示例老师",
    education: "大学本科",
    position: "老师",
    specialties: "英语、数学",
    status: "PUBLISHED",
    version: 0,
  };
  assert.deepEqual(parseTeacherInput(input), input);
  assert.equal(parseTeacherInput({ ...input, tenant_id: "forged" }), undefined);
  assert.equal(parseTeacherInput({ ...input, name: "<script>x</script>" }), undefined);
  assert.equal(parseTeacherInput({ ...input, version: -1 }), undefined);
});
test("parents explicitly consent and cannot choose approval, public identity or feature placement", () => {
  const input = { body: "老师沟通认真，服务安排清楚。", rating: 5, consent: true, version: 0 };
  assert.deepEqual(parseParentReviewInput(input), input);
  for (const extra of [{ status: "APPROVED" }, { featured: true }, { author_id: "x" }])
    assert.equal(parseParentReviewInput({ ...input, ...extra }), undefined);
  assert.equal(parseParentReviewInput({ ...input, consent: false }), undefined);
  assert.equal(parseParentReviewInput({ ...input, body: "请联系13800138000" }), undefined);
  assert.equal(parseParentReviewInput({ ...input, body: "<b>文字</b>" }), undefined);
});
test("admin decision requires a known version and cannot feature rejected reviews", () => {
  assert.deepEqual(
    parseReviewDecision({ status: "APPROVED", featured: false, note: "", version: 1 }),
    { status: "APPROVED", featured: false, note: "", version: 1 },
  );
  assert.equal(
    parseReviewDecision({ status: "REJECTED", featured: true, note: "", version: 1 }),
    undefined,
  );
  assert.equal(
    parseReviewDecision({ status: "APPROVED", featured: true, note: "", version: 0 }),
    undefined,
  );
});
test("public projections do not contain author, tenant, private notes or unapproved records", () => {
  const row = {
    id: "id",
    body: "服务安排清楚。",
    rating: 5,
    consent: true,
    status: "APPROVED",
    featured: true,
    author_id: "private",
    tenant_id: "private",
    review_note: "private",
  };
  assert.deepEqual(publicReview(row), { id: "id", body: row.body, rating: 5, alias: "家长" });
  for (const change of [{ status: "SUBMITTED" }, { featured: false }, { consent: false }])
    assert.equal(publicReview({ ...row, ...change }), undefined);
  assert.equal(publicTeacher({ id: "id", status: "DRAFT" }), undefined);
});
