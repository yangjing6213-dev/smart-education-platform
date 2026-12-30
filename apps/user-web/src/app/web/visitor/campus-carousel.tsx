"use client";
import { useEffect, useRef, useState } from "react";
const defaultSlides = [] as const;
export function CampusCarousel({ photos, campus = false }: {
  photos?: readonly (readonly [string, string])[];
  campus?: boolean;
}) {
  const [photoState, setPhotoState] = useState<Record<string, "ready" | "failed">>({});
  const source = photos ?? defaultSlides;
  const slides = campus ? source.filter(([src]) => photoState[src] !== "failed") : source;
  const canSwitch = slides.length > 1 && (!campus || slides.every(([src]) => photoState[src] === "ready"));
  const [index, setIndex] = useState(0),
    [paused, setPaused] = useState(false),
    [focused, setFocused] = useState(false),
    [hovered,setHovered]=useState(false);
  const [reduced, setReduced] = useState(true),
    [hidden, setHidden] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const motion = () => setReduced(media.matches),
      visibility = () => setHidden(document.hidden);
    motion();
    visibility();
    media.addEventListener("change", motion);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      media.removeEventListener("change", motion);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  useEffect(() => {
    if (paused || focused || hovered || hidden || reduced || !canSwitch) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % slides.length), campus ? 4000 : 3000);
    return () => clearInterval(id);
  }, [paused, focused, hovered, hidden, reduced, slides.length, campus, canSwitch]);
  function recordPhoto(src: string, width: number) {
    const state = width > 0 ? "ready" : "failed";
    setPhotoState(prev => prev[src] === state ? prev : { ...prev, [src]: state });
  }
  function move(offset: number) {
    if (!canSwitch) return;
    setIndex((i) => (i + offset + slides.length) % slides.length);
    setPaused(true);
  }
  const available = campus && !canSwitch ? slides.findIndex(([src]) => photoState[src] === "ready") : -1;
  const current = available >= 0 ? available : slides.length ? index % slides.length : 0;
  if (campus && !slides.length) return null;
  if (!slides.length) return <div className="campus-carousel"><div className="visitor-section-heading"><h2 id="visitor-home-activity-heading">同芯学园动态</h2></div><p role="status">动态照片暂未发布。</p></div>;
  return (
    <div
      className={campus ? "campus-scene-gallery" : "campus-carousel"}
      role="region"
      aria-roledescription="轮播"
      aria-label={campus ? "同芯学园实景" : "同芯学园动态照片"}
      onPointerEnter={(e) => {if(e.pointerType==="mouse")setHovered(true)}}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={(e) => setFocused(campus || e.target.classList.contains("campus-carousel-viewport"))}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
      }}
    >
      {!campus && <div className="visitor-section-heading">
        <h2 id="visitor-home-activity-heading">同芯学园动态</h2>
        {slides.length>1 && !reduced && <button type="button" className="gallery-motion"
          onClick={()=>{setPaused(!paused);setHovered(false);setFocused(false)}}>
          {paused ? "继续播放" : "暂停播放"}
        </button>}
        <p className="section-note campus-carousel-caption" data-carousel-caption aria-live={focused || paused ? "polite" : "off"}>
          {slides[current]?.[1]}
        </p>
      </div>}
      <div
        className={campus ? "campus-scene-pair" : "campus-carousel-viewport"}
        role="group"
        aria-label={campus ? "学园实景照片" : "动态照片"}
        tabIndex={canSwitch ? 0 : undefined}
        aria-keyshortcuts={canSwitch ? "ArrowLeft ArrowRight Space" : undefined}
        onKeyDown={(event) => {
          if (!canSwitch) return;
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            move(event.key === "ArrowRight" ? 1 : -1);
          } else if (event.key === " " && !reduced) {
            event.preventDefault();
            if (!event.repeat) {
              setFocused(false);
              setHovered(false);
              setPaused((value) => !value);
            }
          }
        }}
        onTouchStart={(event) => {
          const point = event.touches.length === 1 ? event.touches[0] : undefined;
          touch.current = point ? { x: point.clientX, y: point.clientY } : null;
        }}
        onTouchEnd={(event) => {
          const start = touch.current, end = event.changedTouches[0];
          touch.current = null;
          if (!start || !end) return;
          const x = end.clientX - start.x, y = end.clientY - start.y;
          if (Math.abs(x) > 40 && Math.abs(x) > Math.abs(y)) move(x < 0 ? 1 : -1);
        }}
        onTouchCancel={() => { touch.current = null; }}
      >
        {slides.map(([src, alt], i) => (
          <div
            key={src}
            className={campus ? "campus-scene-slide" : "campus-carousel-slide"}
            aria-hidden={current !== i}
            data-active={current === i}
          >
            <img
              className={campus ? undefined : "visitor-home-activity-photo"}
              ref={campus ? image => {
                // A server-rendered photo may finish before React attaches its handlers.
                if (image?.complete && !photoState[src]) recordPhoto(src, image.naturalWidth);
              } : undefined}
              onLoad={campus ? event => recordPhoto(src, event.currentTarget.naturalWidth) : undefined}
              onError={campus ? () => recordPhoto(src, 0) : undefined}
              src={src}
              alt={alt}
              width={campus ? 1920 : 1600}
              height={campus ? 1080 : 977}
              loading="lazy"
              decoding="async"
            />
          </div>
        ))}
      </div>
      {campus && slides.length > 1 && (
        <div className="campus-scene-controls">
          {slides.map(([src, alt], i) => (
            <button type="button" key={src} disabled={!canSwitch} aria-label={`查看${alt}`} aria-pressed={current === i}
              onClick={() => { setIndex(i); setPaused(true); }}>
              <span aria-hidden="true" />
            </button>
          ))}
          {!reduced && (
            <button type="button" disabled={!canSwitch} aria-label={paused ? "继续播放学园实景" : "暂停播放学园实景"}
              onClick={() => { setPaused(!paused); setHovered(false); setFocused(false); }}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <path d={paused ? "M4 2L14 8L4 14Z" : "M3 2H6V14H3Z M10 2H13V14H10Z"} />
              </svg>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
