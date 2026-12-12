import assert from "node:assert/strict";
import test from "node:test";
import {
  parseDailyReportFields,
  parseMonthlyReportFields,
  validReportNote,
} from "@student-care/contracts";

const daily = {
  arrival: "ARRIVED_AS_PLANNED",
  homework: "COMPLETED",
  activity: "PARTICIPATED",
  classroom: "ROUTINE",
  followUp: "NONE",
};
const monthly = {
  learningParticipation: "KEEP_WATCHING",
  dailyHabits: "PROGRESSING",
  activityParticipation: "FOLLOW_UP",
  familySchoolCollaboration: "KEEP_WATCHING",
};
test("current reports accept historical fields, none and every excellent option", () => {
  assert.deepEqual(parseDailyReportFields(daily), daily);
  assert.equal(parseDailyReportFields({ ...daily, activity: "NONE" })?.activity, "NONE");
  assert.deepEqual(parseMonthlyReportFields(monthly), monthly);
  for (const field of Object.keys(monthly)) {
    const input = { ...monthly, [field]: "EXCELLENT" };
    assert.deepEqual(parseMonthlyReportFields(input), input);
  }
});

test("custom selections must refer to a nonblank scoped note", () => {
  for (const [base, parse] of [
    [monthly, parseMonthlyReportFields],
    [daily, parseDailyReportFields],
  ] as const) {
    assert.equal(parse({ ...base, internalComment: "不能提交" }), undefined);
    for (const field of Object.keys(base)) {
      const custom = { ...base, [field]: "CUSTOM" };
      assert.equal(parse(custom), undefined);
      assert.equal(parse({ ...custom, reportNote: " \n" }), undefined);
      assert.deepEqual(parse({ ...custom, reportNote: " 模拟数据\n补充 " }), {
        ...custom,
        reportNote: "模拟数据\n补充",
      });
    }
  }
  assert.equal(parseDailyReportFields({ ...daily, followUp: "SEE_NOTE" }), undefined);
  assert.equal(
    parseDailyReportFields({ ...daily, followUp: "SEE_NOTE", reportNote: "补充" })?.reportNote,
    "补充",
  );
  assert.deepEqual(
    parseMonthlyReportFields({ ...monthly, internalComment: "内部" }, true),
    monthly,
  );
});
test("report notes are bounded text, without links, long numbers or control characters", () => {
  assert.equal(validReportNote("文".repeat(500)), true);
  for (const invalid of [
    null,
    {},
    ["text"],
    0,
    "文".repeat(501),
    "www.invalid.test",
    "0000-0000-000",
    "\u0000",
  ]) {
    assert.equal(validReportNote(invalid), false);
  }
});
