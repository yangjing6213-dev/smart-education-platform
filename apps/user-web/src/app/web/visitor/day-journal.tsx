"use client";

import { useRef, useState } from "react";
import { dayPeriods, eveningNote } from "../../../../../../packages/brand-assets/school-day";
import "./day-journal.css";

const art = "/assets/school-day/";

export function DayJournal() {
  const [period, selectPeriod] = useState(dayPeriods[1]!);
  const [film, setFilm] = useState<"closed" | "playing" | "error">("closed");
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <section id="day" className="day-journal" aria-labelledby="day-flow-heading" data-period={period.photo}>
      <div className="day-rings" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => <i key={i} />)}
      </div>
      <div className="day-index">
        <h1 id="day-flow-heading">
          <img src={art + "title.png"} width={392} height={110} alt="学园的一天" />
        </h1>
        <div className="day-tabs" role="group" aria-label="选择托管时段">
          {dayPeriods.map(item => (
            <button key={item.name} type="button" aria-pressed={period === item}
              onClick={() => selectPeriod(item)}>{item.name}</button>
          ))}
        </div>
      </div>
      <div className="day-picture">
        <div className="day-print">
          <img className="day-photo" src={art + period.photo + ".webp"} alt={period.alt} />
          <button className="day-watch" type="button" aria-haspopup="dialog" onClick={() => {
            dialog.current?.showModal();
            setFilm("playing");
          }}>
            <span aria-hidden="true" />观看动画
          </button>
        </div>
      </div>
      <div className="day-times" aria-live="polite" aria-atomic="true">
        <ol aria-label={period.name + "作息"}>
          {period.moments.map(item => (
            <li key={item.time}>
              <img src={art + item.icon + ".png"} width={41} height={41} alt="" />
              <span className="day-time">{item.time}</span>
              <div>
                <strong className={item.highlight ? "day-highlight" : undefined}>{item.label}</strong>
                {item.detail && <small>{item.detail}</small>}
              </div>
            </li>
          ))}
        </ol>
      </div>
      {period.evening && (
        <aside className="day-note">
          <img src={art + "plane.png"} width={73} height={27} alt="" />
          <div><strong>趣味小课堂</strong>{eveningNote}</div>
        </aside>
      )}
      <dialog aria-label="学园的一天动画" ref={dialog} onClose={() => setFilm("closed")}>
        <div className="day-controls">
          <span>动画由 AI 辅助制作</span>
          <button type="button" onClick={() => dialog.current?.close()}>关闭动画</button>
        </div>
        {film === "playing" && (
          <video src="/assets/day.mp4" aria-label="学园的一天" controls autoPlay playsInline
            onError={() => setFilm("error")} />
        )}
        {film === "error" && (
          <p role="alert">动画暂时无法播放，关闭后仍可查看作息。
            <button type="button" onClick={() => setFilm("playing")}>重新播放</button>
          </p>
        )}
      </dialog>
    </section>
  );
}
