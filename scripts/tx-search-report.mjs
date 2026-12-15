import process from "node:process";
import { pathToFileURL } from "node:url";

// One row per Beijing landing day and public entry. Only previously anonymized counts.
// visits_with_inquiry counts distinct visits with a verified subsequent inquiry in the same
// attribution window. A second inquiry on that visit must not increment this number.
const header = "date,entry,non_brand_clicks,non_brand_visits,visits_with_inquiry";
const entries = new Set(["/", "/home", "/web/visitor/day-flow", "/web/visitor/institution", "/web/visitor/contact"]);
const help = [
  "将 UTF-8 汇总 CSV 传入标准输入，按北京时间首次进入日期和入口各填一行。",
  header,
  "入口限 " + [...entries].join("、"),
  "后三列依次填非品牌搜索点击数、非品牌搜索进入的访问次数、其中可核实后续咨询的访问次数。",
  "同一次访问多次咨询只计一次。各行采用相同归因窗口，未核实或窗口尚未结束的数留空。",
  "仅汇总已报范围。缺归因或零访问时咨询率不可判断。请勿输入搜索词、个人资料或总咨询量。",
].join("\n");

function count(value) {
  if (value === "") return null;
  if (!/^(0|[1-9]\d{0,8})$/u.test(value)) throw new Error("计数须为九位以内非负整数或留空。");
  return Number(value);
}

function summarize(rows) {
  // Missing measurements cannot be treated as zero, even in a partially observed group.
  const total = (key) => rows.length && rows.every((row) => row[key] !== null)
    ? rows.reduce((sum, row) => sum + row[key], 0) : null;
  const visits = total("visits");
  const visitsWithInquiry = total("visitsWithInquiry");
  const known = visits > 0 && visitsWithInquiry !== null;
  return {
    clicks: total("clicks"),
    visits,
    visitsWithInquiry,
    inquiryRatePct: known ? Math.round(10000 * visitsWithInquiry / visits) / 100 : null,
    status: known ? "可核算" : "不可判断",
  };
}

export function searchReport(csv) {
  const lines = csv.replace(/^\uFEFF/u, "").split(/\r?\n/u);
  if (lines.shift() !== header) throw new Error("仅接受指定汇总表头。");
  const seen = new Set();
  const rows = [];
  for (const line of lines) {
    if (!line) continue;
    const fields = line.split(",");
    const [date, entry] = fields;
    if (fields.length !== 5 || !entries.has(entry) || !/^\d{4}-\d{2}-\d{2}$/u.test(date) ||
        !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)
      throw new Error("日期、入口或列数不正确。");
    const key = date + entry;
    if (seen.has(key)) throw new Error("同一日期和入口不能重复填报。");
    seen.add(key);
    const [clicks, visits, visitsWithInquiry] = fields.slice(2).map(count);
    if ((clicks === null && visits === null) ||
        (visitsWithInquiry !== null && (visits === null || visitsWithInquiry > visits)))
      throw new Error("缺少有效计数或归因数超出访问次数。");
    rows.push({ date, entry, clicks, visits, visitsWithInquiry });
  }
  const group = (key) => Object.fromEntries(
    Object.entries(Object.groupBy(rows, (row) => row[key])).map(([label, values]) => [label, summarize(values)]),
  );
  return { total: summarize(rows), byDate: group("date"), byEntry: group("entry") };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv[2] === "--help" || process.stdin.isTTY) {
    process.stdout.write(help + "\n");
  } else {
    try {
      let csv = "";
      process.stdin.setEncoding("utf8");
      for await (const chunk of process.stdin) {
        csv += chunk;
        if (csv.length > 1024 * 1024) throw new Error();
      }
      process.stdout.write(JSON.stringify(searchReport(csv), null, 2) + "\n");
    } catch {
      process.stderr.write("无法核对，请检查汇总格式、重复行及归因计数。用 --help 查看填写方法。\n");
      process.exitCode = 1;
    }
  }
}
