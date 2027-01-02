"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { PenLine, Type, Hand, Eraser, Undo2, Redo2, ZoomIn, ZoomOut } from "lucide-react";
import {
  inkColors,
  penSizes,
  type WorkMark,
  type Pen,
  type Point,
} from "../../../../../../packages/contracts/src/growth-trail";
import {
  changeMark,
  eraseMark,
  inkStroke,
  markAt,
  moveLabel,
  paintMarks,
  unitPoint,
  type Tool,
  type LabelBoxes,
} from "../../../../../../packages/contracts/src/homework-marks";
import type { ReviewDesk } from "../../../../../../packages/contracts/src/homework-review";
import { mediaPath } from "./trail-dom";
import s from "./homework.module.css";

const tools = [
  ["ink", "画笔", PenLine],
  ["text", "文字", Type],
  ["erase", "橡皮", Eraser],
  ["move", "移动", Hand],
] as const;
type Gesture = {
  id: number;
  points: Point[];
  index: number;
  origin: Point | undefined;
  left: number;
  top: number;
  x: number;
  y: number;
  marks: WorkMark[];
};
type Size = { w: number; h: number };
export function HomeworkImage({
  file,
  marks,
  editor,
  number,
}: {
  file: string;
  marks: WorkMark[];
  editor?: ReviewDesk | undefined;
  number: number;
}) {
  const [pen, setPen] = useState<Pen>({ color: inkColors[0], width: 4 });
  const [original, setOriginal] = useState(false),
    [zoom, setZoom] = useState(1);
  const [tool, setTool] = useState<Tool>("ink"),
    [label, setLabel] = useState("");
  const [selected, setSelected] = useState<WorkMark>(),
    [size, setSize] = useState<Size>(),
    [failed, setFailed] = useState(false);
  const editing = selected ? marks.indexOf(selected) : -1;
  const canvas = useRef<HTMLCanvasElement>(null),
    scroller = useRef<HTMLDivElement>(null);
  const labels = useRef<LabelBoxes>(new Map());
  const active = useRef<Gesture | null>(null);
  const current = marks.filter((m) => m.file === file);
  const writable = editor && !original;
  const draw = (list: WorkMark[]) => {
    const node = canvas.current,
      ctx = node?.getContext("2d");
    if (!node || !ctx) return;
    labels.current = paintMarks(ctx, node.width, node.height, file, list);
  };
  useEffect(() => {
    if (!original && size && !active.current) draw(marks);
  }, [marks, original, file, size, editor]);
  function point(e: PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return unitPoint(e.clientX - r.x, e.clientY - r.y, r.width, r.height);
  }
  function start(e: PointerEvent<HTMLCanvasElement>) {
    if (!writable || e.button !== 0 || !e.isPrimary || active.current || !scroller.current) return;
    const p = point(e);
    const index = markAt(marks, file, p, true, labels.current);
    e.currentTarget.setPointerCapture(e.pointerId);
    active.current = {
      id: e.pointerId,
      points: [p],
      index,
      origin: index < 0 ? undefined : labels.current.get(marks[index]!)?.origin,
      x: e.clientX,
      y: e.clientY,
      left: scroller.current.scrollLeft,
      top: scroller.current.scrollTop,
      marks,
    };
  }
  function move(e: PointerEvent<HTMLCanvasElement>, last = false) {
    const a = active.current;
    if (!a || e.pointerId !== a.id || !writable) return;
    const p = point(e),
      m = marks[a.index];
    if (tool === "move" && scroller.current) {
      if (m?.kind === "text")
        a.marks = changeMark(
          marks,
          a.index,
          moveLabel(m, [
            (a.origin?.[0] ?? m.x) + p[0] - a.points[0]![0],
            (a.origin?.[1] ?? m.y) + p[1] - a.points[0]![1],
          ]),
        );
      else {
        scroller.current.scrollLeft = a.left + a.x - e.clientX;
        scroller.current.scrollTop = a.top + a.y - e.clientY;
      }
    } else if (tool === "erase") a.marks = eraseMark(a.marks, file, p, labels.current);
    else if (tool === "ink") {
      a.points.push(p);
      a.marks = [...marks, inkStroke(file, pen, a.points)];
    } else if (last && tool === "text") {
      if (m?.kind === "text" && editing !== a.index) {
        setSelected(m);
        setLabel(m.text);
        setPen({ color: m.color, width: m.width });
      } else if (label.trim()) {
        a.marks = changeMark(marks, editing, {
          ...pen,
          kind: "text",
          file,
          text: label.trim(),
          x: p[0],
          y: p[1],
        });
        setLabel("");
        setSelected(undefined);
      }
    }
    draw(a.marks);
    if (last) {
      active.current = null;
      editor.marks(a.marks);
      draw(editor.feedback.marks);
    }
  }
  return (
    <section className={s.image} aria-label={"作业照片 " + number}>
      <div className={s.line}>
        <strong>照片 {number}</strong>
        <span className={s.grow} />
        <button aria-label="缩小" disabled={zoom === 1} onClick={() => setZoom(zoom - 0.5)}>
          <ZoomOut size={17} />
        </button>
        <span>{zoom * 100}%</span>
        <button aria-label="放大" disabled={zoom >= 3} onClick={() => setZoom(zoom + 0.5)}>
          <ZoomIn size={17} />
        </button>
        {!!current.length && (
          <button onClick={() => setOriginal(!original)}>{original ? "看批注" : "看原图"}</button>
        )}
      </div>
      {writable && (
        <div className={s.tools} aria-label="图片批注">
          <div className={s.line}>
            {tools.map(([key, name, Icon]) => (
              <button
                key={key}
                aria-pressed={tool === key}
                onClick={() => {
                  setTool(key);
                  setSelected(undefined);
                  setLabel("");
                }}
              >
                <Icon size={16} />
                {name}
              </button>
            ))}
            <button
              aria-label="撤销批注"
              disabled={!editor.canUndo}
              onClick={() => {
                setSelected(undefined);
                editor.undo();
              }}
            >
              <Undo2 size={17} />
            </button>
            <button
              aria-label="重做批注"
              disabled={!editor.canRedo}
              onClick={() => {
                setSelected(undefined);
                editor.undo(true);
              }}
            >
              <Redo2 size={17} />
            </button>
          </div>
          {(tool === "ink" || tool === "text") && (
            <div className={s.line}>
              {inkColors.map((v, i) => (
                <button
                  key={v}
                  aria-pressed={pen.color === v}
                  aria-label={["红色", "蓝色", "绿色"][i]}
                  onClick={() => setPen({ ...pen, color: v })}
                >
                  <span className={s.swatch} style={{ backgroundColor: v }} />
                </button>
              ))}
              {penSizes.map((v, i) => (
                <button key={v} aria-pressed={pen.width === v} onClick={() => setPen({ ...pen, width: v })}>
                  {["细", "中", "粗"][i]}
                </button>
              ))}
            </div>
          )}
          {tool === "text" && (
            <>
              <input
                aria-label="图片文字"
                placeholder="输入文字，再点照片放置"
                maxLength={60}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              />
              <small>
                {editing >= 0
                  ? "修改后点照片放置，也可点原位置替换。"
                  : "点已有文字可编辑，切到「移动」可拖动文字。"}
              </small>
            </>
          )}
          {tool === "move" && <small>拖动文字可调整位置，拖动空白处可平移放大的照片。</small>}
        </div>
      )}
      {failed ? (
        <p role="alert">照片暂时无法打开，请刷新作业。</p>
      ) : (
        <div className={s.scroller} ref={scroller}>
          <div className={s.surface} style={{ width: zoom * 100 + "%" }}>
            <img
              alt={"作业原图 " + number}
              draggable={false}
              src={mediaPath(file)}
              onError={() => setFailed(true)}
              onLoad={({ currentTarget: img }) => {
                const scale = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
                setSize({
                  w: Math.max(1, Math.round(img.naturalWidth * scale)),
                  h: Math.max(1, Math.round(img.naturalHeight * scale)),
                });
              }}
            />
            {size && !original && (
              <canvas
                width={size.w}
                height={size.h}
                ref={canvas}
                data-review-canvas=""
                data-marks={current.length}
                aria-label={"照片 " + number + " 的批注"}
                style={
                  writable
                    ? { touchAction: "none", cursor: tool === "move" ? "grab" : "crosshair" }
                    : { pointerEvents: "none" }
                }
                onPointerDown={start}
                onPointerMove={(e) => move(e)}
                onPointerUp={(e) => move(e, true)}
                onPointerCancel={() => {
                  active.current = null;
                  draw(marks);
                }}
              />
            )}
          </div>
        </div>
      )}
      {!editor &&
        !original &&
        current.map((m, i) => (m.kind === "text" ? <small key={i}>老师批注 · {m.text}</small> : null))}
    </section>
  );
}
