/* global window */
import assert from "node:assert/strict";
import { URL } from "node:url";
import { Buffer } from "node:buffer";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import process from "node:process";
import test from "node:test";
import { crc32, deflateRawSync } from "node:zlib";
import ts from "typescript";

const admin = createRequire(new URL("../../admin-web/package.json", import.meta.url));
const { chromium } = admin("playwright");
const app = new URL("../src/app/web/staff/office-preview.ts", import.meta.url);

// Tiny genuine ZIP fixtures exercise the same compressed input received from the file API.
function officeZip(parts) {
  const local = [], central = [];
  let cursor = 0;
  for (const [name, xml] of parts) {
    const key = Buffer.from(name), data = Buffer.from(xml), packed = deflateRawSync(data);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50); header.writeUInt16LE(20, 4); header.writeUInt16LE(8, 8);
    header.writeUInt32LE(crc32(data), 14); header.writeUInt32LE(packed.length, 18);
    header.writeUInt32LE(data.length, 22); header.writeUInt16LE(key.length, 26);
    const directory = Buffer.alloc(46);
    directory.writeUInt32LE(0x02014b50); directory.writeUInt16LE(20, 4); directory.writeUInt16LE(20, 6);
    directory.writeUInt16LE(8, 10); directory.writeUInt32LE(crc32(data), 16);
    directory.writeUInt32LE(packed.length, 20); directory.writeUInt32LE(data.length, 24);
    directory.writeUInt16LE(key.length, 28); directory.writeUInt32LE(cursor, 42);
    local.push(header, key, packed); central.push(directory, key);
    cursor += header.length + key.length + packed.length;
  }
  const directory = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(parts.length, 8); end.writeUInt16LE(parts.length, 10);
  end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(cursor, 16);
  return Buffer.concat([...local, directory, end]);
}

test("教师附件在浏览器内阅读 Word、Excel 和 PowerPoint 的正文", async t => {
  const edge = process.env["PROGRAMFILES(X86)"] && join(process.env["PROGRAMFILES(X86)"], "Microsoft/Edge/Application/msedge.exe");
  const executablePath = process.env.USER_WEB_BROWSER || (edge && existsSync(edge) ? edge : undefined);
  const browser = await chromium.launch({ headless: true, executablePath });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const source = ts.transpileModule(await readFile(app, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  await page.addScriptTag({ content: "(() => { const exports = {}; " + source + "; window.officeText = exports.previewOfficeText; })();" });
  const requests = [];
  page.on("request", req => requests.push(req.url()));
  const view = (name, zip) => page.evaluate(async ({ name, bytes }) =>
    window.officeText(Uint8Array.from(bytes), name), { name, bytes: Array.from(zip) });

  await t.test("Word 正文保留段落和文本，并忽略嵌入附件", async () => {
    const doc = officeZip([["word/document.xml", '<w:document xmlns:w="urn:w"><w:p><w:r><w:t>模拟</w:t></w:r><w:r><w:t>教案</w:t></w:r></w:p><w:p><w:r><w:t>第二段</w:t></w:r></w:p></w:document>'],
      ["word/_rels/document.xml.rels", "<rels/>"]]);
    assert.equal(await view("field.DOCX", doc), "模拟教案\n第二段");
  });
  await t.test("Excel 展示单元格的共享、内联与数值内容", async () => {
    const sheet = officeZip([["xl/sharedStrings.xml", "<sst><si><t>模拟值</t></si></sst>"],
      ["xl/worksheets/sheet1.xml", '<worksheet><row><c t="s"><v>0</v></c><c t="inlineStr"><is><t>内联</t></is></c><c><v>5</v></c></row></worksheet>']]);
    assert.equal(await view("sheet.xlsx", sheet), "工作表 1\n模拟值\t内联\t5");
  });
  await t.test("PowerPoint 按页序显示，转义正文保持纯文本", async () => {
    const deck = officeZip([["ppt/slides/slide2.xml", "<slide><p><t>&lt;标签&gt;</t></p></slide>"],
      ["ppt/slides/slide1.xml", "<slide><p><t>模拟投影片</t></p></slide>"]]);
    assert.equal(await view("deck.pptx", deck), "幻灯片 1\n模拟投影片\n幻灯片 2\n<标签>");
  });
  await t.test("损坏、超出解压上限、旧文档和不支持的 XML 提供明确结果", async () => {
    const part = "word/document.xml";
    await assert.rejects(view("bad.docx", Buffer.from("invalid")), /不受支持|已损坏/);
    await assert.rejects(view("old.doc", Buffer.from("old")), /下载/);
    await assert.rejects(view("large.docx", officeZip([[part, "x".repeat(4 * 1024 * 1024 + 1)]])), /文件较大/);
    await assert.rejects(view("bad.docx", officeZip([[part, "<!DOCTYPE document><document/>"]])), /不支持文本预览/);
    await assert.rejects(view("malformed.docx", officeZip([[part, "<document>"]])), /内容无法读取/);
  });
  assert.deepEqual(requests, [], "私有文件预览不会请求其他站点");
});
