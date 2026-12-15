import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import process from "node:process";
import test from "node:test";
import { URL, fileURLToPath } from "node:url";
import { searchReport } from "./tx-search-report.mjs";

const header = "date,entry,non_brand_clicks,non_brand_visits,visits_with_inquiry";
const sample = [
  header,
  "2026-12-12,/web/visitor/day-flow,35,30,3",
  "2026-12-11,/home,20,10,2",
  "2026-12-12,/home,70,60,1",
].join("\r\n");

test("模拟数据按日、入口与全部已报范围统计，分母为非品牌访问，按访问量加权", () => {
  const report = searchReport("\uFEFF" + sample + "\r\n");
  assert.deepEqual(report.total, {
    clicks: 125, visits: 100, visitsWithInquiry: 6, inquiryRatePct: 6, status: "可核算",
  });
  assert.equal(report.byDate["2026-12-12"].inquiryRatePct, 4.44);
  assert.equal(report.byEntry["/home"].inquiryRatePct, 4.29);
  assert.equal(report.byEntry["/web/visitor/day-flow"].visitsWithInquiry, 3);
});

test("部分入口缺归因时保留访问，不能按零咨询补齐或拿点击当访问", () => {
  const report = searchReport(sample + "\n2026-12-12,/,3,2,");
  assert.equal(report.total.visits, 102);
  assert.equal(report.total.visitsWithInquiry, null);
  assert.equal(report.total.inquiryRatePct, null);
  assert.equal(report.total.status, "不可判断");
  assert.equal(report.byDate["2026-12-12"].status, "不可判断");
  assert.equal(report.byDate["2026-12-11"].inquiryRatePct, 20);
  const clicksOnly = searchReport(header + "\n2026-12-12,/home,100,,");
  assert.equal(clicksOnly.total.clicks, 100);
  assert.equal(clicksOnly.total.visits, null);
  assert.equal(clicksOnly.total.status, "不可判断");
});

test("区分没有数据、零访问与零咨询，缺点击不影响已有归因", () => {
  for (const csv of [header, header + "\n2026-12-12,/web/visitor/institution,0,0,0"]) {
    assert.equal(searchReport(csv).total.inquiryRatePct, null);
    assert.equal(searchReport(csv).total.status, "不可判断");
  }
  const report = searchReport(header + "\n2026-12-12,/web/visitor/contact,,15,0");
  assert.equal(report.total.inquiryRatePct, 0);
  assert.equal(report.total.clicks, null);
});

test("拒绝重复、无效日期、非法数字与不可信归因", () => {
  for (const row of [
    "2026-12-12,/home,2,1,1", "2026-02-29,/,2,1,1", "2026-12-14,/,2,1,2",
    "2026-12-14,/,2,,1", "2026-12-14,/,2,1,-1", "2026-12-14,/,2,1.1,1",
    "2026-12-14,/,1e5,1,1", "2026-12-14,/,12345678901,1,1", "2026-12-14,/,,,",
  ]) assert.throws(() => searchReport(sample + "\n" + row));
});

test("不接受搜索词、账号、内部页面、查询参数、总咨询或额外字段", () => {
  for (const csv of [
    header + ",query", header.replace("visits_with_inquiry", "total_inquiries"),
    sample + ",extra", header + "\n2026-12-14,/home?q=synthetic,2,1,1",
    header + "\n2026-12-14,/web/parent,2,1,1", header + "\n2026-12-14,/,account,1,1",
  ]) assert.throws(() => searchReport(csv));
});

test("离线命令从标准输入读取，拒绝时不回显原始数据", () => {
  const script = fileURLToPath(new URL("./tx-search-report.mjs", import.meta.url));
  const run = (input) => spawnSync(process.execPath, [script], { input, encoding: "utf8" });
  const ok = run(sample);
  assert.equal(ok.status, 0);
  assert.equal(JSON.parse(ok.stdout).total.inquiryRatePct, 6);
  const failed = run(sample + "\n2026-12-13,/home?synthetic_marker,2,1,1");
  assert.notEqual(failed.status, 0);
  assert.equal(failed.stdout, "");
  assert.doesNotMatch(failed.stderr, /synthetic_marker|2026-12-13/);
});
