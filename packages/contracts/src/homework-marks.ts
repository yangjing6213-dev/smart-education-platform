import type { PictureMark, Pen, Point, WorkMark } from "./growth-trail.ts";

type Label = Extract<PictureMark, { kind: "text" }>;
type Stroke = Extract<PictureMark, { kind: "ink" }>;
export type Tool = "ink" | "erase" | "text" | "move";
const clamp = (n: number) => Math.max(0, Math.min(1000, Math.round(n)));
export const unitPoint = (x: number, y: number, w: number, h: number): Point => [
  clamp((1000 * x) / Math.max(w, 1)),
  clamp((1000 * y) / Math.max(h, 1)),
];
export function inkStroke(file: string, pen: Pen, path: Point[]): Stroke {
  // Keep the whole line, including its endpoint, on slow and fast input devices.
  const count = Math.max(2, Math.min(path.length, 512));
  const points = Array.from(
    { length: count },
    (_, i) => path[Math.round((i * (path.length - 1)) / (count - 1))]!,
  );
  return { file, kind: "ink", color: pen.color, width: pen.width, points };
}
export function moveLabel(mark: Label, p: Point): Label {
  return {
    kind: "text",
    file: mark.file,
    width: mark.width,
    color: mark.color,
    text: mark.text,
    x: clamp(p[0]),
    y: clamp(p[1]),
  };
}
function nearLine([x, y]: Point, [ax, ay]: Point, [bx, by]: Point) {
  const dx = bx - ax,
    dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(ax + t * dx - x, ay + t * dy - y) < 30;
}
// Hit testing uses the clipped and wrapped text that the current viewer actually drew.
export type LabelBoxes = Map<
  WorkMark,
  { origin: Point; lines: { left: number; top: number; right: number; bottom: number }[] }
>;
export function markAt(marks: WorkMark[], file: string, p: Point, textOnly = false, boxes?: LabelBoxes) {
  for (let i = marks.length - 1; i >= 0; i--) {
    const m = marks[i]!;
    if (m.file !== file || m.kind === "time") continue;
    if (m.kind === "text") {
      const box = boxes?.get(m);
      if (box) {
        if (
          box.lines.some(
            (r) => p[0] >= r.left - 12 && p[0] <= r.right + 12 && p[1] >= r.top - 12 && p[1] <= r.bottom + 12,
          )
        )
          return i;
        continue;
      }
      if (
        p[0] >= m.x - 30 &&
        p[0] <= m.x + Math.min(800, Math.max(36, m.text.length * 44)) &&
        Math.abs(m.y - p[1]) <= 45
      )
        return i;
    } else if (!textOnly && m.points.some((v, j) => j > 0 && nearLine(p, m.points[j - 1]!, v))) return i;
  }
  return -1;
}
export function eraseMark(marks: WorkMark[], file: string, p: Point, boxes?: LabelBoxes) {
  const i = markAt(marks, file, p, false, boxes);
  return i < 0 ? marks : marks.filter((_, j) => i !== j);
}
export function changeMark(marks: WorkMark[], i: number, value: WorkMark) {
  return i === -1 ? [...marks, value] : marks.map((m, j) => (i === j ? value : m));
}
type PenContext = {
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  stroke(): void;
  clearRect(x: number, y: number, w: number, h: number): void;
  fillText(s: string, x: number, y: number): void;
  strokeText(s: string, x: number, y: number): void;
  measureText(s: string): { width: number };
  lineWidth: number;
  lineCap: string;
  lineJoin: string;
  strokeStyle: unknown;
  fillStyle: unknown;
  font: string;
  textBaseline: string;
};
// Match the drawing surface to the image itself, never the padded viewer.
export function paintMarks(ctx: PenContext, w: number, h: number, file: string, marks: WorkMark[]) {
  const boxes: LabelBoxes = new Map();
  ctx.clearRect(0, 0, w, h);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const unit = Math.min(w, h) / 1000;
  for (const m of marks) {
    if (m.file !== file || m.kind === "time") continue;
    if (m.kind === "ink") {
      ctx.beginPath();
      ctx.lineWidth = m.width * unit * 1.8;
      ctx.strokeStyle = m.color;
      m.points.forEach(([x, y], i) =>
        i ? ctx.lineTo((x * w) / 1000, (y * h) / 1000) : ctx.moveTo((x * w) / 1000, (y * h) / 1000),
      );
      ctx.stroke();
    } else {
      const size = (34 + m.width * 2) * unit;
      ctx.font = "bold " + size + "px sans-serif";
      ctx.textBaseline = "top";
      ctx.lineWidth = Math.max(1, size / 6);
      ctx.strokeStyle = "rgba(255,255,255,.95)";
      ctx.fillStyle = m.color;
      const lines: string[] = [];
      let line = "";
      for (const ch of m.text) {
        if (line && ctx.measureText(line + ch).width > w * 0.86) {
          lines.push(line);
          line = "";
        }
        line += ch;
      }
      lines.push(line);
      const y = Math.max(0, Math.min((h * m.y) / 1000, h - size * 1.2 * lines.length));
      const widths = lines.map((s) => ctx.measureText(s).width);
      const x = Math.max(0, Math.min((m.x * w) / 1000, w - Math.max(...widths) - size * 0.1));
      const rects = lines.map((s, i) => {
        const top = y + i * size * 1.2;
        ctx.strokeText(s, x, top);
        ctx.fillText(s, x, top);
        return {
          left: (x / w) * 1000,
          top: (top / h) * 1000,
          right: ((x + widths[i]!) / w) * 1000,
          bottom: ((top + size * 1.2) / h) * 1000,
        };
      });
      boxes.set(m, { origin: unitPoint(x, y, w, h), lines: rects });
    }
  }
  return boxes;
}
