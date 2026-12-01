"use client";
import { useEffect, useRef, useState } from "react";
import { Pause, Play, Triangle } from "lucide-react";
import {DEFAULT_CAMPUS_PHOTOS} from "../../../../../../packages/brand-assets/campus-dynamics";
const defaultSlides=DEFAULT_CAMPUS_PHOTOS;
export function CampusCarousel({photos}:{photos?:readonly (readonly [string,string])[]}) {
  const slides=photos??defaultSlides;
  const [index, setIndex] = useState(0),
    [paused, setPaused] = useState(false),
    [focused, setFocused] = useState(false),
    [hovered,setHovered]=useState(false);
  const [reduced, setReduced] = useState(true),
    [hidden, setHidden] = useState(false);
  const touch = useRef<number | null>(null);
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
    if (paused || focused || hovered || hidden || reduced || slides.length<2) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % slides.length), 3000);
    return () => clearInterval(id);
  }, [paused, focused, hovered, hidden, reduced,slides.length]);
  function move(offset: number) {
    setIndex((i) => (i + offset + slides.length) % slides.length);
    setPaused(true);
  }
  const current=slides.length?index%slides.length:0;
  if (!slides.length) return <div className="campus-carousel"><div className="visitor-section-heading"><h2 id="visitor-home-activity-heading">同芯学园动态</h2></div><p role="status">动态照片暂未发布。</p></div>;
  return (
    <div
      className="campus-carousel"
      role="region"
      aria-roledescription="轮播"
      aria-label="同芯学园动态照片"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
      }}
      onTouchStart={(e) => {
        touch.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        const x = e.changedTouches[0]?.clientX;
        if (touch.current !== null && x !== undefined && Math.abs(x - touch.current) > 40)
          move(x < touch.current ? 1 : -1);
        touch.current = null;
      }}
    >
      <div className="visitor-section-heading">
        <h2 id="visitor-home-activity-heading">同芯学园动态</h2>
        <p className="section-note campus-carousel-caption" data-carousel-caption>{slides[current]?.[1]}</p>
      </div>
      <div className="campus-carousel-viewport">
        {slides.map(([src, alt], i) => (
          <div
            key={src}
            className="campus-carousel-slide"
            aria-hidden={current !== i}
            data-active={current === i}
          >
            <img
              className="visitor-home-activity-photo"
              src={src}
              alt={alt}
              width={1600}
              height={977}
              loading={i === 0 ? "eager" : "lazy"}
              decoding="async"
            />
          </div>
        ))}
      </div>
      <div className="campus-carousel-controls">
        <button type="button" aria-label="上一张照片" disabled={slides.length<2} onClick={() => move(-1)}>
          <Triangle size={14} fill="currentColor" className="triangle-previous" />
        </button>
        <div className="campus-carousel-dots">
          {slides.map((slide, i) => (
            <button
              key={slide[0]}
              type="button"
              aria-label={"显示第 " + (i + 1) + " 张照片"}
              aria-pressed={current === i}
              onClick={() => {
                setIndex(i);
                setPaused(true);
              }}
            >
              <span />
            </button>
          ))}
        </div>
        <button type="button" aria-label="下一张照片" disabled={slides.length<2} onClick={() => move(1)}>
          <Triangle size={14} fill="currentColor" className="triangle-next" />
        </button>
        <button
          type="button"
          aria-label={reduced?"已按系统设置停止自动播放":paused ? "播放照片" : "暂停照片"}
          disabled={reduced||slides.length<2}
          onClick={() => setPaused((p) => !p)}
        >
          {paused ? <Play size={17} /> : <Pause size={17} />}
        </button>
        <span className="campus-carousel-count" aria-live="polite">
          {current + 1} / {slides.length}
        </span>
      </div>
    </div>
  );
}
