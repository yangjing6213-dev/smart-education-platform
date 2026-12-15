import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";

// Five distinct 16 × 10 synthetic colour swatches. No campus photos or public file reads.
const webp = [
  "UklGRh4AAABXRUJQVlA4TBEAAAAvD0ACAAfQ28Y3sP+BiOh/AAA=",
  "UklGRh4AAABXRUJQVlA4TBEAAAAvD0ACAAdQ2uLVtf+BiOh/AAA=",
  "UklGRh4AAABXRUJQVlA4TBEAAAAvD0ACAAdQ7BL3vf+BiOh/AAA=",
  "UklGRh4AAABXRUJQVlA4TBEAAAAvD0ACAAdQ2z7XvP+BiOh/AAA=",
  "UklGRh4AAABXRUJQVlA4TBEAAAAvD0ACAAfQ5I7XrP+BiOh/AAA=",
];

export function syntheticGalleryMedia() {
  return webp.map((base64, index) => ({
    photo: { source: "media", id: randomUUID(), alt: "模拟数据：公开相册·" + (index + 1) },
    bytes: Buffer.from(base64, "base64"),
  }));
}

export function syntheticPng() {
  return Buffer.from("iVBORw0KGgoAAAANSUhEUgAAABAAAAAKCAYAAAC9vt6cAAAAJUlEQVR4AeyQMQ0AAAyDSCVN1HTM+Sqib0l4OdDcfqIIaQD6AAwAAP//v+aJ6QAAAAZJREFUAwC4aCGFOS31zwAAAABJRU5ErkJggg==", "base64");
}
