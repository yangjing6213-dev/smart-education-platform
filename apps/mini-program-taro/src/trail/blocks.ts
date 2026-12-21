import {
  trailRecord,
  trailSizes,
  type TrailBlock,
  type TrailText,
  type TrailMedia,
} from "../../../../packages/contracts/src/growth-trail.ts";

type Op = {
  insert: string | { image: string } | { divider: true };
  attributes?: Record<string, unknown>;
};
const videoTag = /【🎬 视频 \d+】/gu;
export const videoMarker = (n: number) => "【🎬 视频 " + n + "】";
export function blocksToDelta(blocks: TrailBlock[], sources: Map<string, string>) {
  const ops: Op[] = [];
  for (const b of blocks) {
    if (b.type === "text") {
      const attributes: Record<string, unknown> = {};
      if (b.bold) attributes.bold = true;
      if (b.size) attributes.fontSize = b.size + "px";
      if (b.color) attributes.color = b.color;
      if (b.background) attributes.backgroundColor = b.background;
      ops.push({ insert: b.text, attributes });
    } else if (b.type === "divider") ops.push({ insert: { divider: true } });
    else {
      const src = sources.get(b.id);
      if (!src) throw new Error("附件未读取完成");
      ops.push(
        b.type === "video" && src.startsWith("【🎬")
          ? { insert: src }
          : { insert: { image: src }, attributes: { width: "100%" } },
      );
    }
  }
  ops.push({ insert: "\n" });
  return { ops };
}
function color(v: unknown) {
  if (typeof v !== "string") return;
  if (/^#[0-9a-f]{6}$/iu.test(v)) return v;
  const rgb = /^rgb\(\s*(\d+),\s*(\d+),\s*(\d+)\s*\)$/u.exec(v);
  if (rgb && rgb.slice(1).every((value) => Number(value) <= 255))
    return (
      "#" +
      rgb
        .slice(1)
        .map((value) => Number(value).toString(16).padStart(2, "0"))
        .join("")
    );
}
function styled(text: string, attr: Record<string, unknown>) {
  const block: TrailText = { type: "text", text };
  if (attr.bold || attr.fontWeight === "bold" || Number(attr.fontWeight) >= 600) block.bold = true;
  const size = Number.parseInt(String(attr.fontSize ?? attr.size), 10);
  if (trailSizes.some((n) => n === size)) block.size = size;
  const ink = color(attr.color),
    bg = color(attr.backgroundColor ?? attr.background);
  if (ink) block.color = ink;
  if (bg) block.background = bg;
  return block;
}
export function clipboardPhoto(src: string) {
  return (
    (/^(?:wxfile:\/\/(?:tmp|temp)|https?:\/\/tmp\/)[a-z0-9/_\-.]*$/iu.test(src) &&
      !src.includes("..")) ||
    /^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/iu.test(src)
  );
}
export function deltaToBlocks(delta: unknown, known: ReadonlyMap<string, TrailMedia>) {
  const blocks: TrailBlock[] = [],
    pending: string[] = [];
  let unsupported = false;
  if (!trailRecord(delta) || !Array.isArray(delta.ops))
    return { blocks, pending, unsupported: true };
  for (const [i, op] of delta.ops.entries()) {
    if (!trailRecord(op)) {
      unsupported = true;
      continue;
    }
    const insert = op.insert,
      attr = trailRecord(op.attributes) ? op.attributes : {};
    if (typeof insert === "string") {
      const text = i === delta.ops.length - 1 ? insert.replace(/\n$/u, "") : insert;
      let from = 0;
      for (const m of text.matchAll(videoTag)) {
        const media = known.get(m[0]);
        if (!media || media.type !== "video") continue;
        if (m.index > from) blocks.push(styled(text.slice(from, m.index), attr));
        blocks.push(media);
        from = m.index + m[0].length;
      }
      if (from < text.length) blocks.push(styled(text.slice(from), attr));
    } else if (trailRecord(insert) && (insert.divider || insert["divider-block"]))
      blocks.push({ type: "divider" });
    else if (trailRecord(insert) && typeof insert.image === "string") {
      const file = known.get(insert.image);
      if (file) blocks.push(file);
      else if (clipboardPhoto(insert.image)) pending.push(insert.image);
      else unsupported = true;
    } else unsupported = true;
  }
  return { blocks, pending, unsupported };
}
