import {
  trailId,
  trailSizes,
  type TrailBlock,
  type TrailText,
} from "../../../../../../packages/contracts/src/growth-trail";
import { trailClient } from "../../../../../../packages/contracts/src/growth-trail-client";

const proxy = (admin: boolean) => (admin ? "/api/admin" : "/api-local");
export const mediaPath = (id: string, admin = false) => proxy(admin) + "/growth-trail/media/" + id;
export async function post(path: string, data: object, admin = false) {
  const binary = data instanceof ArrayBuffer;
  const res = await fetch(proxy(admin) + path, {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    headers: { "Content-Type": binary ? "application/octet-stream" : "application/json" },
    body: binary ? data : JSON.stringify(data),
  });
  const result = await res.json().catch(() => null);
  if (!res.ok)
    throw Object.assign(new Error("请求未完成"), {
      statusCode: res.status,
      code: result?.error?.code,
    });
  return result?.data as unknown;
}
export const request = trailClient(post);
export const homeworkRequest = trailClient(post, "homework");
const adminPost = (path: string, data: object) => post(path, data, true);
export const adminRequest = trailClient(adminPost);
export const adminHomeworkRequest = trailClient(adminPost, "homework");
type Format = Omit<TrailText, "type" | "text">;

export function textStyle(block: TrailText) {
  return {
    fontWeight: block.bold ? "700" : undefined,
    fontSize: block.size ? block.size + "px" : undefined,
    color: block.color,
    backgroundColor: block.background,
  };
}
function hex(color: string) {
  if (/^#[0-9a-f]{6}$/iu.test(color)) return color;
  const rgb = /^rgb\(\s*(\d+),\s*(\d+),\s*(\d+)\s*\)$/u.exec(color);
  if (rgb)
    return (
      "#" +
      rgb
        .slice(1)
        .map((n) => Number(n).toString(16).padStart(2, "0"))
        .join("")
    );
}
function readFormat(node: HTMLElement, base: Format) {
  const fmt = { ...base },
    style = node.style;
  if (
    node.matches("strong,b,h1,h2,h3") ||
    style.fontWeight === "bold" ||
    Number(style.fontWeight) >= 600
  )
    fmt.bold = true;
  else if (["normal", "400"].includes(style.fontWeight)) delete fmt.bold;
  const color = hex(style.color || node.getAttribute("color") || ""),
    bg = hex(style.backgroundColor);
  if (color) fmt.color = color;
  if (bg) fmt.background = bg;
  const size = Number.parseFloat(style.fontSize);
  if (Number.isFinite(size)) {
    const px = style.fontSize.endsWith("pt") ? (size * 4) / 3 : size;
    fmt.size = trailSizes.reduce((a, b) => (Math.abs(px - a) <= Math.abs(px - b) ? a : b));
  }
  return fmt;
}
export function blockNode(block: TrailBlock) {
  if (block.type === "divider") return document.createElement("hr");
  if (block.type === "text") {
    const el = document.createElement("span");
    Object.assign(el.style, textStyle(block));
    el.textContent = block.text;
    return el;
  }
  const el =
    block.type === "image" ? document.createElement("img") : document.createElement("video");
  el.src = mediaPath(block.id);
  el.dataset.trailId = block.id;
  if (el instanceof HTMLImageElement) el.alt = "班级照片";
  else {
    el.controls = true;
    el.playsInline = true;
    el.preload = "metadata";
  }
  return el;
}

// Only project known fields. Pasted markup stays in an inert template; no remote HTML or URLs enter the note.
export function readBlocks(
  root: Node,
  known: ReadonlySet<string>,
  onImage?: (url: string) => TrailBlock | undefined,
) {
  const blocks: TrailBlock[] = [];
  function append(text: string, format: Format) {
    text = text
      .replaceAll("\u200b", "")
      .replace(/\r\n?/gu, "\n")
      .replace(/[^\t\n\u0020-\u007e\u0080-\u{10ffff}]/gu, "");
    if (!text) return;
    const last = blocks.at(-1);
    if (
      last?.type === "text" &&
      last.bold === format.bold &&
      last.size === format.size &&
      last.color === format.color &&
      last.background === format.background
    )
      last.text += text;
    else blocks.push({ type: "text", text, ...format });
  }
  function newline() {
    const last = blocks.at(-1);
    if (last?.type === "text" && !last.text.endsWith("\n")) append("\n", {});
  }
  function visit(node: Node, fmt: Format) {
    if (node.nodeType === Node.TEXT_NODE) {
      append(node.textContent ?? "", fmt);
      return;
    }
    if (
      !(node instanceof HTMLElement) ||
      node.matches("script,style,object,iframe,noscript,template,head")
    )
      return;
    if (node.tagName === "BR") {
      append("\n", {});
      return;
    }
    if (node.tagName === "HR") {
      blocks.push({ type: "divider" });
      return;
    }
    if (node.matches("img,video")) {
      const id = node.dataset.trailId;
      if (trailId(id) && known.has(id))
        blocks.push({ type: node.tagName === "IMG" ? "image" : "video", id });
      else {
        const pending = onImage?.(node.getAttribute("src") ?? "");
        if (pending) blocks.push(pending);
      }
      return;
    }
    const line = node.matches("p,div,li,h1,h2,h3,h4,blockquote,tr,section");
    if (line) newline();
    const format = readFormat(node, fmt);
    for (const child of node.childNodes) visit(child, format);
    if (line && node.nextSibling) newline();
  }
  for (const node of root.childNodes) visit(node, {});
  return blocks;
}

export function clipboardBlocks(html: string, known: ReadonlySet<string>, clipboard: File[]) {
  const doc = document.createElement("template");
  doc.innerHTML = html;
  const files = new Map<string, File>();
  let hasExternal = false;
  // Use the position of each image in the clipboard HTML. Never contact an external image host.
  const blocks = readBlocks(doc.content, known, (url) => {
    let file = clipboard[files.size];
    if (!file) {
      const match = /^data:(image\/(?:jpeg|png|webp));base64,([a-z0-9+/=\s]+)$/iu.exec(url);
      if (match) {
        try {
          const bytes = Uint8Array.from(atob(match[2]!), (s) => s.charCodeAt(0));
          file = new File([bytes], "剪贴板照片", { type: match[1]! });
        } catch {
          /* Broken clipboard image, keep any readable text. */
        }
      }
    }
    if (!file) {
      hasExternal = true;
      return;
    }
    const id = "clipboard-" + files.size;
    files.set(id, file);
    return { type: "image", id };
  });
  const items = blocks.map((b) => ("id" in b ? (files.get(b.id) ?? b) : b));
  if (!blocks.some((b) => "id" in b && known.has(b.id))) items.push(...clipboard.slice(files.size));
  return { items, hasExternal };
}
