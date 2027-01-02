import { Button, Canvas, Image, Input, ScrollView, Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { useEffect, useRef, useState } from "react";
import {
  inkColors,
  penSizes,
  trailRecord,
  type Pen,
  type Point,
  type WorkMark,
} from "../../../../packages/contracts/src/growth-trail";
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
} from "../../../../packages/contracts/src/homework-marks";
import type { ReviewDesk } from "../../../../packages/contracts/src/homework-review";

type Surface = {
  canvas: Taro.Canvas;
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  left: number;
  top: number;
  scrollLeft: number;
  scrollTop: number;
};
type Gesture = { points: Point[]; index: number; origin: Point | undefined; marks: WorkMark[] };
type TouchPoint = { x: number; y: number; local: boolean; page: boolean };
type Step = { touch?: TouchPoint; last: boolean };
// Copy numbers while the event is valid. Taro may supply only viewport coordinates.
function sample(e: unknown, last: boolean): TouchPoint | undefined {
  if (!trailRecord(e)) return;
  const list = last ? e.changedTouches : e.touches;
  const finger = Array.isArray(list) && list.length === 1 ? list[0] : null;
  if (!trailRecord(finger)) return;
  const local = typeof finger.x === "number" && typeof finger.y === "number";
  const page = !local && typeof finger.pageX === "number" && typeof finger.pageY === "number";
  const x = Number(local ? finger.x : page ? finger.pageX : finger.clientX),
    y = Number(local ? finger.y : page ? finger.pageY : finger.clientY);
  if (Number.isFinite(x) && Number.isFinite(y)) return { x, y, local, page };
}
function at(t: TouchPoint, s: Surface) {
  if (t.local) return unitPoint(t.x, t.y, s.width, s.height);
  return unitPoint(
    t.x - s.left - (t.page ? s.scrollLeft : 0),
    t.y - s.top - (t.page ? s.scrollTop : 0),
    s.width,
    s.height,
  );
}

export function MarkedImage({
  src,
  file,
  marks,
  editor,
  uid,
}: {
  src: string;
  file: string;
  marks: WorkMark[];
  editor?: ReviewDesk;
  uid: string;
}) {
  const [pen, setPen] = useState<Pen>({ color: inkColors[0], width: 4 });
  const [tool, select] = useState<Tool>("ink");
  const [original, setOriginal] = useState(false),
    [zoom, setZoom] = useState(1);
  const [label, setLabel] = useState(""),
    [selected, setSelected] = useState<WorkMark>();
  const [loaded, load] = useState(false),
    [failure, fail] = useState(""),
    [retry, repeat] = useState(0);
  const surface = useRef<Surface>(),
    active = useRef<Gesture>();
  const waiting = useRef<Step[]>();
  const labels = useRef<LabelBoxes>(new Map());
  const editing = selected ? marks.indexOf(selected) : -1;
  const latest = useRef(marks);
  latest.current = marks;
  const editable = !!editor && !original;
  const enabled = editable && tool !== "move";
  const id = "paint" + uid;
  const draw = (v: WorkMark[]) => {
    const s = surface.current;
    if (s) labels.current = paintMarks(s.ctx, s.canvas.width, s.canvas.height, file, v);
  };
  useEffect(() => {
    if (!loaded || original) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const init = (attempt = 0) => {
      if (!alive) return;
      Taro.createSelectorQuery()
        .select("#" + id)
        .fields({ node: true, rect: true, size: true }, (r) => {
          if (!alive) return;
          if (!r?.node || !r.width || !r.height) {
            if (attempt < 3) timer = setTimeout(() => init(attempt + 1), 100);
            else fail("批注图层暂时无法读取。");
            return;
          }
          const canvas = r.node as Taro.Canvas;
          try {
            const scale = Math.min(3, 2400 / Math.max(r.width, r.height));
            canvas.width = Math.max(1, Math.round(r.width * scale));
            canvas.height = Math.max(1, Math.round(r.height * scale));
            surface.current = {
              canvas,
              ctx: canvas.getContext("2d") as CanvasRenderingContext2D,
              width: r.width,
              height: r.height,
              left: r.left || 0,
              top: r.top || 0,
              scrollLeft: 0,
              scrollTop: 0,
            };
            draw(latest.current);
          } catch {
            fail("批注图层暂时无法读取。");
          }
        })
        .exec();
    };
    Taro.nextTick(() => init());
    return () => {
      alive = false;
      clearTimeout(timer);
      surface.current = undefined;
      waiting.current = undefined;
      active.current = undefined;
    };
  }, [file, id, loaded, zoom, original, retry]);
  useEffect(() => {
    if (!active.current) draw(marks);
  }, [marks, file]);
  function start(e: unknown) {
    const s = surface.current;
    if (!s || !enabled || !editor || editor.busy) return;
    const first = sample(e, false);
    if (!first || active.current || waiting.current) return;
    // The toolbar, keyboard and page scrolling all move the canvas after load.
    // Queue a short tap's end as well as any strokes while measuring it.
    const steps: Step[] = [];
    waiting.current = steps;
    // Measure the canvas and the window in one frame. Using page coordinates
    // keeps the original ink in place even if a scroll finishes during the query.
    const query = Taro.createSelectorQuery();
    query.select("#" + id).boundingClientRect();
    query.selectViewport().scrollOffset();
    query.exec(([rect, viewport]) => {
      if (waiting.current !== steps || surface.current !== s) return;
      waiting.current = undefined;
      if (!rect || Array.isArray(rect) || !rect.width || !rect.height) {
        fail("批注图层暂时无法读取。");
        return;
      }
      s.left = rect.left;
      s.top = rect.top;
      s.scrollLeft = viewport?.scrollLeft || 0;
      s.scrollTop = viewport?.scrollTop || 0;
      s.width = rect.width;
      s.height = rect.height;
      const p = at(first, s);
      const index = markAt(marks, file, p, true, labels.current);
      active.current = {
        points: [p],
        index,
        origin: index < 0 ? undefined : labels.current.get(marks[index]!)?.origin,
        marks,
      };
      for (const step of steps) advance(step);
    });
  }
  function move(e: unknown, last = false) {
    const touch = sample(e, last);
    if (!touch && !last) return;
    const step: Step = touch ? { touch, last } : { last };
    if (waiting.current) waiting.current.push(step);
    else advance(step);
  }
  function advance({ touch, last }: Step) {
    const s = surface.current,
      a = active.current;
    if (!editor || !s || !a || !enabled) return;
    const p = touch ? at(touch, s) : a.points[a.points.length - 1]!;
    if (tool === "erase") {
      a.marks = eraseMark(a.marks, file, p, labels.current);
    } else if (tool === "ink") {
      a.points.push(p);
      a.marks = [...marks, inkStroke(file, pen, a.points)];
    } else if (tool === "text") {
      const m = marks[a.index],
        first = a.points[0]!;
      if (m?.kind === "text" && Math.hypot(p[0] - first[0], p[1] - first[1]) > 12) {
        a.marks = changeMark(
          marks,
          a.index,
          moveLabel(m, [(a.origin?.[0] ?? m.x) + p[0] - first[0], (a.origin?.[1] ?? m.y) + p[1] - first[1]]),
        );
      } else if (last && m?.kind === "text" && editing !== a.index) {
        setSelected(m);
        setLabel(m.text);
        setPen({ color: m.color, width: m.width });
      } else if (last && label.trim()) {
        a.marks = changeMark(marks, editing, {
          kind: "text",
          file,
          ...pen,
          text: label.trim(),
          x: p[0],
          y: p[1],
        });
        setLabel("");
        setSelected(undefined);
      }
    }
    if (last) {
      active.current = undefined;
      editor.marks(a.marks);
      draw(editor.feedback.marks);
    } else draw(a.marks);
  }
  const here = marks.filter((m) => m.file === file);
  return (
    <View className="work-section work-annotator">
      <View className="journal-row work-zoom">
        <Button size="mini" disabled={zoom <= 1} onClick={() => setZoom(zoom - 0.5)}>
          缩小
        </Button>
        <Text>{zoom * 100}%</Text>
        <Button size="mini" disabled={zoom >= 3} onClick={() => setZoom(zoom + 0.5)}>
          放大
        </Button>
        {!!here.length && (
          <Button className="work-original" size="mini" onClick={() => setOriginal(!original)}>
            {original ? "看批注" : "看原图"}
          </Button>
        )}
      </View>
      {editable && editor && (
        <>
          <View className="work-tools">
            {(["ink", "text", "erase", "move"] as const).map((v, i) => (
              <Button
                key={v}
                size="mini"
                className={"work-tool-" + v + (tool === v ? " work-on" : "")}
                onClick={() => {
                  select(v);
                  setLabel("");
                  setSelected(undefined);
                }}
              >
                {["画笔", "文字", "橡皮", "平移"][i]}
              </Button>
            ))}
          </View>
          {(tool === "ink" || tool === "text") && (
            <View className="work-pens">
              {inkColors.map((v, i) => (
                <Button
                  key={v}
                  className={"work-pen-" + i + (v === pen.color ? " work-on" : "")}
                  size="mini"
                  ariaLabel={["红色", "蓝色", "绿色"][i]}
                  onClick={() => setPen({ ...pen, color: v })}
                >
                  <View className="work-color" style={{ backgroundColor: v }} />
                </Button>
              ))}
              {penSizes.map((v, i) => (
                <Button
                  key={v}
                  className={v === pen.width ? "work-on" : ""}
                  size="mini"
                  onClick={() => setPen({ ...pen, width: v })}
                >
                  {["细", "中", "粗"][i]}
                </Button>
              ))}
            </View>
          )}
          {tool === "text" && (
            <>
              <Input
                className="work-input work-label"
                value={label}
                maxlength={60}
                placeholder="输入文字后点照片放置"
                onInput={(e) => setLabel(e.detail.value)}
              />
              <Text className="journal-muted">
                {editing < 0 ? "点已有文字可编辑，按住文字可移动。" : "输入新文字后，点照片放置。"}
              </Text>
            </>
          )}
          <View className="journal-row">
            <Button
              size="mini"
              className="work-undo"
              disabled={!editor.canUndo}
              onClick={() => {
                setSelected(undefined);
                editor.undo();
              }}
            >
              撤销
            </Button>
            <Button
              size="mini"
              className="work-redo"
              disabled={!editor.canRedo}
              onClick={() => {
                setSelected(undefined);
                editor.undo(true);
              }}
            >
              重做
            </Button>
            <Text className="journal-muted">{here.length} 处批注</Text>
          </View>
        </>
      )}
      <ScrollView className="work-scroll" scrollX={!enabled} scrollY={!enabled} style={{ maxHeight: "68vh" }}>
        <View className="work-layer" catchMove={enabled} style={{ width: zoom * 100 + "%" }}>
          <Image
            className="work-photo"
            mode="widthFix"
            src={src}
            onLoad={() => load(true)}
            onError={() => fail("照片无法打开。")}
          />
          {loaded && !original && (
            <Canvas
              className="work-canvas"
              type="2d"
              canvasId={id}
              id={id}
              disableScroll={enabled}
              style={{ pointerEvents: enabled ? "auto" : "none" }}
              onTouchStart={start}
              onTouchMove={(e) => move(e)}
              onTouchEnd={(e) => move(e, true)}
              onTouchCancel={() => {
                waiting.current = undefined;
                active.current = undefined;
                draw(marks);
              }}
            />
          )}
        </View>
      </ScrollView>
      {!!failure && (
        <View className="journal-problem">
          {failure}
          <Button
            size="mini"
            className="mini-refresh-button"
            onClick={() => {
              fail("");
              repeat((n) => n + 1);
            }}
          >
            重试
          </Button>
        </View>
      )}
      {!editor &&
        !original &&
        here.map((m, i) =>
          m.kind === "text" ? (
            <Text className="journal-muted" key={i}>
              老师批注 · {m.text}
            </Text>
          ) : null,
        )}
    </View>
  );
}
