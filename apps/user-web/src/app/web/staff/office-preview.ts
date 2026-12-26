// Only text from the document's own XML parts is read. Links, macros and embedded media are ignored.
export const maxOfficePreviewBytes = 12 * 1024 * 1024;
const maxXmlBytes = 4 * 1024 * 1024;
const maxDocumentChars = 100000;
const tooLarge = "文件较大，请下载原件查看。";
type Entry = { name: string; method: number; offset: number; size: number; packed: number };

export function officeFormat(filename: string) {
  const suffix = filename.toLowerCase().split(".").at(-1);
  return suffix === "docx" || suffix === "xlsx" || suffix === "pptx" ? suffix : null;
}

export async function readPreviewBytes(stream: ReadableStream<Uint8Array>, limit: number, signal?: AbortSignal) {
  const reader = stream.getReader();
  const abort = () => { void reader.cancel().catch(() => {}); };
  signal?.addEventListener("abort", abort, { once: true });
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      signal?.throwIfAborted();
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > limit) { await reader.cancel(); throw new Error(tooLarge); }
      chunks.push(next.value);
    }
    signal?.throwIfAborted();
    const result = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length; }
    return result;
  } finally {
    signal?.removeEventListener("abort", abort);
    reader.releaseLock();
  }
}

function officeParts(bytes: Uint8Array<ArrayBuffer>, format: string) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (offset: number) => view.getUint16(offset, true);
  const u32 = (offset: number) => view.getUint32(offset, true);
  const invalid = () => { throw new Error("文件格式不受支持或已损坏。"); };
  let end = bytes.length - 22;
  const minimum = Math.max(0, end - 65535);
  while (end >= minimum && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.length)) end--;
  if (end < minimum || u16(end + 4) || u16(end + 6) || u16(end + 8) !== u16(end + 10)) return invalid();
  const count = u16(end + 10);
  if (count > 2048) throw new Error(tooLarge);
  let cursor = u32(end + 16);
  if (cursor + u32(end + 12) !== end) return invalid();
  const directoryStart = cursor;
  const selected = new Map<string, Entry>();
  let size = 0;
  for (let i = 0; i < count; i++) {
    if (cursor + 46 > end || u32(cursor) !== 0x02014b50) return invalid();
    const nameEnd = cursor + 46 + u16(cursor + 28);
    const next = nameEnd + u16(cursor + 30) + u16(cursor + 32);
    if (next > end) return invalid();
    const name = new TextDecoder().decode(bytes.subarray(cursor + 46, nameEnd));
    const wanted = format === "docx" ? name === "word/document.xml" :
      format === "pptx" ? /^ppt\/slides\/slide\d{1,4}\.xml$/u.test(name) :
        name === "xl/sharedStrings.xml" || /^xl\/worksheets\/sheet\d{1,4}\.xml$/u.test(name);
    if (wanted) {
      const method = u16(cursor + 10);
      const local = u32(cursor + 42);
      if (selected.has(name) || (u16(cursor + 8) & 1) || ![0,8].includes(method) ||
        local + 30 > directoryStart || u32(local) !== 0x04034b50 || (u16(local + 6) & 1) || u16(local + 8) !== method) return invalid();
      const packed = u32(cursor + 20);
      const plain = u32(cursor + 24);
      const offset = local + 30 + u16(local + 26) + u16(local + 28);
      if (offset + packed > directoryStart || (method === 0 && plain !== packed)) return invalid();
      size += plain;
      if (size > maxXmlBytes || selected.size >= 128) throw new Error(tooLarge);
      selected.set(name, { name, method, offset, size: plain, packed });
    }
    cursor = next;
  }
  if (cursor !== end || !selected.size) return invalid();
  return selected;
}

async function readXml(bytes: Uint8Array<ArrayBuffer>, entry: Entry, signal?: AbortSignal) {
  const compressed = bytes.subarray(entry.offset, entry.offset + entry.packed);
  const data = entry.method === 0 ? compressed : await readPreviewBytes(
    new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate-raw")), entry.size, signal,
  );
  if (data.byteLength !== entry.size) throw new Error("文件内容不完整。");
  const encoding = data[0] === 255 && data[1] === 254 ? "utf-16le" :
    data[0] === 254 && data[1] === 255 ? "utf-16be" : "utf-8";
  const text = new TextDecoder(encoding, { fatal: true }).decode(data);
  if (/<!\s*(?:DOCTYPE|ENTITY)\b/iu.test(text)) throw new Error("此文档不支持文本预览。");
  const xml = new DOMParser().parseFromString(text, "application/xml");
  if (xml.getElementsByTagNameNS("*", "parsererror").length) throw new Error("文档内容无法读取。");
  return xml;
}

const elements = (root: Document | Element, name: string) => Array.from(root.getElementsByTagNameNS("*", name));
const runText = (node: Element) => elements(node, "t").map(run => run.textContent ?? "").join("");

export async function previewOfficeText(bytes: Uint8Array<ArrayBuffer>, filename: string, signal?: AbortSignal) {
  const format = officeFormat(filename);
  if (!format) throw new Error("请下载后使用对应应用打开。");
  if (bytes.byteLength > maxOfficePreviewBytes) throw new Error(tooLarge);
  const parts = officeParts(bytes, format);
  const strings = parts.get("xl/sharedStrings.xml");
  const shared = strings ? elements(await readXml(bytes, strings, signal), "si").map(runText) : [];
  const documents = [...parts.values()].filter(part => part !== strings)
    .sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
  if (!documents.length) throw new Error("文档中没有可预览的内容。");
  const lines: string[] = [];
  let total = 0;
  function append(text: string) {
    if (total >= maxDocumentChars) return;
    const line = text.slice(0, maxDocumentChars - total);
    lines.push(line);
    total += line.length + 1;
  }
  for (const [index, part] of documents.entries()) {
    signal?.throwIfAborted();
    if (total >= maxDocumentChars) break;
    const xml = await readXml(bytes, part, signal);
    if (format === "pptx") append("幻灯片 " + (index + 1));
    if (format === "xlsx") {
      append("工作表 " + (index + 1));
      for (const row of elements(xml, "row")) {
        if (total >= maxDocumentChars) break;
        append(elements(row, "c").map(cell => {
          const value = elements(cell, "v")[0]?.textContent ?? "";
          const type = cell.getAttribute("t");
          if (type === "s") return /^\d+$/u.test(value) ? shared[Number(value)] ?? "" : "";
          if (type === "inlineStr") return runText(cell);
          return value;
        }).join("\t"));
      }
    } else {
      for (const paragraph of elements(xml, "p")) {
        if (total >= maxDocumentChars) break;
        append(runText(paragraph));
      }
    }
  }
  if (total >= maxDocumentChars) lines.push("文本预览已截断，可下载查看完整原件。");
  return lines.join("\n").trim() || "文档中没有可预览的文本。";
}
