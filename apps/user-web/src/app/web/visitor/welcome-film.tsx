"use client";

import Link from "next/link";

import { useEffect, useRef, useState } from "react";
import styles from "./welcome-film.module.css";
import { DirectionIcon } from "../direction-icon";

const filmUrl = "/assets/field.mp4";

// Browsers do not send fragments to the server. Preserve bookmarks shared before the route split.
const previousSections: Record<string, string> = {
  "#visitor-home": "/home",
  "#school-day": "/home#school-day",
  "#contact-intent": "/web/visitor/contact",
  "#visitor-campus-activity": "/home#visitor-campus-activity",
  "#visitor-teacher-team": "/home#visitor-teacher-team",
  "#day": "/web/visitor/day-flow#day",
  "#faq": "/web/visitor/contact#faq",
};

export function PreviousBookmarks() {
  useEffect(() => {
    function followPreviousBookmark() {
      const destination = previousSections[window.location.hash];
      if (destination) window.location.replace(destination);
    }
    followPreviousBookmark();
    window.addEventListener("hashchange", followPreviousBookmark);
    return () => window.removeEventListener("hashchange", followPreviousBookmark);
  }, []);
  return null;
}

export function WelcomeFilm() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const manualChoice = useRef<"play" | "pause" | null>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    let inView = false;
    let active = true;
    function sync() {
      if (!active || !video) return;
      const allowed = manualChoice.current === "play" ||
        (manualChoice.current !== "pause" && !motion.matches && !connection?.saveData &&
          !["slow-2g","2g","3g"].includes(connection?.effectiveType ?? ""));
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
    <main id="main-content" className={styles.film} aria-labelledby="welcome-title">
      <video ref={videoRef} muted loop playsInline preload="none" poster="/assets/field-poster.jpg"
        aria-hidden="true" onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onError={() => { setFailed(true); setPlaying(false); }} />
      <div className={styles.brand}>
        <Link href="/home" aria-label="同芯学园首页">
          <img src="/assets/welcome-logo.png" width={766} height={226} alt="同芯学园" />
        </Link>
      </div>
      <div className={styles.copy}>
        <h1 id="welcome-title"><span>做有温度的教育</span>{" "}<span>温暖孩子成长路</span></h1>
        <p lang="en">Education with heart. Warmth at every step as children grow.</p>
        <div className={styles.actions}>
          <Link className={styles.enter} data-welcome-entry="" href="/home">进入学园</Link>
          <Link className={styles.consult} href="/web/visitor/contact">预约咨询<DirectionIcon /></Link>
        </div>
      </div>
      {!failed && (
        <button className={styles.control} type="button" onClick={togglePlayback}
          aria-label={playing ? "暂停背景影片" : "播放背景影片"}>
          {playing ? <span className={styles.pause} aria-hidden="true" /> : <DirectionIcon />}
        </button>
      )}
    </main>
  );
}
