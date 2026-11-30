"use client";

import { useEffect, useRef, useState } from "react";
import { DirectionIcon } from "../direction-icon";

const filmUrl = "/assets/field.mp4";

export function WelcomeFilm() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const manualChoice = useRef<"play" | "pause" | null>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    let inView = false;
    let active = true;
    function sync() {
      if (!active || !video) return;
      const allowed = manualChoice.current === "play" ||
        (manualChoice.current !== "pause" && !motion.matches && !connection?.saveData);
      if (!inView || document.hidden || !allowed) {
        video.pause();
        return;
      }
      if (!video.hasAttribute("src")) video.src = filmUrl;
      void video.play().catch(() => { /* The user can start it with the playback button. */ });
    }
    function motionChanged() {
      manualChoice.current = null;
      sync();
    }
    const observer = new IntersectionObserver(([entry]) => {
      inView = !!entry && entry.isIntersecting && entry.intersectionRatio >= 0.2;
      sync();
    }, { threshold: [0, 0.2] });
    observer.observe(video);
    motion.addEventListener("change", motionChanged);
    document.addEventListener("visibilitychange", sync);
    return () => {
      active = false;
      observer.disconnect();
      motion.removeEventListener("change", motionChanged);
      document.removeEventListener("visibilitychange", sync);
      video.pause();
    };
  }, []);

  function togglePlayback() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      manualChoice.current = "play";
      if (!video.hasAttribute("src")) video.src = filmUrl;
      void video.play().catch(() => setPlaying(false));
    } else {
      manualChoice.current = "pause";
      video.pause();
    }
  }

  return (
    <section className="tx-film" id="welcome" aria-labelledby="welcome-title">
      <video ref={videoRef} muted loop playsInline preload="none" poster="/assets/field-poster.jpg"
        aria-hidden="true" onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onError={() => { setFailed(true); setPlaying(false); }} />
      <div className="tx-film-bar">
        <a href="#visitor-home" aria-label="同芯学园首页">
          <img src="/assets/tongxin-logo.png" width={766} height={226} alt="同芯学园" />
        </a>
        <a className="tx-film-contact" href="#contact-intent">预约咨询<DirectionIcon /></a>
      </div>
      <div className="tx-film-copy">
        <p id="welcome-title"><span>做有温度的教育</span>{" "}<span>温暖孩子成长路</span></p>
        <p lang="en">Education with heart. Warmth at every step as children grow.</p>
        <a className="tx-action tx-light" href="#visitor-home">进入同芯学园<DirectionIcon /></a>
      </div>
      {!failed && <button className="tx-film-control" type="button" onClick={togglePlayback}
        aria-label={playing ? "暂停背景影片" : "播放背景影片"}>
        {playing ? <span className="tx-pause" aria-hidden="true" /> : <DirectionIcon />}
        {playing ? "暂停影片" : "播放影片"}
      </button>}
    </section>
  );
}
