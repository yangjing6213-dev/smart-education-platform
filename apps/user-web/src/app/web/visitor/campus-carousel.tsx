"use client";
import { useEffect, useRef, useState } from "react";
import { Pause, Play, Triangle } from "lucide-react";
const slides = [
  ["/assets/institution-activity-visit.jpg", "同芯学园书香伴我行研学活动"],
  ["/assets/teacher-team-outdoor.jpg", "同芯学园教师团队户外合影"],
  ["/assets/teacher-team-campus.jpg", "同芯学园教师团队校区合影"],
] as const;
export function CampusCarousel() {
  const [index, setIndex] = useState(0),
    [paused, setPaused] = useState(false),
    [focused, setFocused] = useState(false);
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
    if (paused || focused || hidden || reduced) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % slides.length), 6000);
    return () => clearInterval(id);
  }, [paused, focused, hidden, reduced]);
  function move(offset: number) {
    setIndex((i) => (i + offset + slides.length) % slides.length);
    setPaused(true);
  }
  return (
    <div
      className="campus-carousel"
      aria-roledescription="轮播"
      aria-label="同芯学园动态照片"
      onMouseEnter={() => setFocused(true)}
      onMouseLeave={() => setFocused(false)}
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
      <div className="campus-carousel-viewport">
        {slides.map(([src, alt], i) => (
          <div
            key={src}
            className="campus-carousel-slide"
            aria-hidden={index !== i}
            data-active={index === i}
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
        <button type="button" aria-label="上一张照片" onClick={() => move(-1)}>
          <Triangle size={14} fill="currentColor" className="triangle-previous" />
        </button>
        <div className="campus-carousel-dots">
          {slides.map((slide, i) => (
            <button
              key={slide[0]}
              type="button"
              aria-label={"显示第 " + (i + 1) + " 张照片"}
              aria-pressed={index === i}
              onClick={() => {
                setIndex(i);
                setPaused(true);
              }}
            >
              <span />
            </button>
          ))}
        </div>
        <button type="button" aria-label="下一张照片" onClick={() => move(1)}>
          <Triangle size={14} fill="currentColor" className="triangle-next" />
        </button>
        <button
          type="button"
          aria-label={paused ? "播放照片" : "暂停照片"}
          onClick={() => setPaused((p) => !p)}
        >
          {paused ? <Play size={17} /> : <Pause size={17} />}
        </button>
        <span className="campus-carousel-count" aria-live="polite">
          {index + 1} / {slides.length}
        </span>
      </div>
    </div>
  );
}
