"use client";

import { useState } from "react";
import { currentClip, dayClips, finishClip, initialPlayback, playClip } from "../../../../../../packages/brand-assets/school-day";

export function SchoolDay() {
  const [selection, setSelection] = useState(initialPlayback);
  const { clip, automatic, failed } = currentClip(selection);
  function play(index: number | null) {
    setSelection(playClip(index));
  }
  return (
    <>
      <section className="public-vertical-hero visitor-home-intro banner-hero banner-home" aria-labelledby="visitor-home-heading" data-official-institution-profile>
        <h1 id="visitor-home-heading"><span>做有温度的教育</span>{" "}<span>温暖孩子成长路</span></h1>
        <img className="school-illustration" alt="" width={1240} height={827} fetchPriority="high" src="/assets/tongxin/welcome.webp" />
        <div className="hero-actions">
          <a className="button banner-home-button" href="#visitor-teacher-team">选校区</a>
          <a className="text-link" href="/web/visitor/contact#contact-intent">预约咨询</a>
          <a className="text-link" href="/web/visitor/institution">走进同芯</a>
        </div>
      </section>
      <section aria-labelledby="school-day" className="school-day public-vertical-section">
        <div className="visitor-section-heading">
          <h2 id="school-day">学园的一天</h2>
        </div>
        <div className="day-viewer">
          <div className="day-screen">
            {failed ? (
              <div role="alert">
                <p>{automatic ? "学园短片" : clip.label}暂时无法播放</p>
                <button type="button" onClick={() => play(selection.selected)}>重新播放</button>
              </div>
            ) : (
              <video key={selection.attempt} src={clip.src} aria-label={clip.label} autoPlay playsInline controls poster="/assets/tongxin/garden-walk.webp"
                muted={automatic} onEnded={() => setSelection(finishClip(selection))}
                // The server-rendered video can finish or fail before React attaches listeners.
                ref={node => {
                  if (node?.error) setSelection(finishClip(selection, true));
                  else if (automatic && node?.ended) setSelection(finishClip(selection));
                }}
                onError={() => setSelection(finishClip(selection, true))} />
            )}
          </div>
          <div className="day-clips" role="group" aria-label="选择播放内容">
            {dayClips.map(({ icon, label }, index) => (
              <button key={icon} type="button" className="day-clip" aria-pressed={index === selection.selected}
                onClick={() => play(index)}>
                <img src={"/assets/school-day/" + icon + ".png"} alt="" width={46} height={46} />
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
