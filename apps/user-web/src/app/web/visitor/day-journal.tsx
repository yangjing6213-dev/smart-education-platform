"use client";

import { useState } from "react";
import { dayPeriods, eveningNote } from "../../../../../../packages/brand-assets/school-day";
import "./day-journal.css";

const art = "/assets/school-day/";

export function DayJournal() {
  const [period, selectPeriod] = useState(dayPeriods[1]!);
  const scenes = {
    noon: ["read", "同芯小伙伴共读一本书"],
    supper: ["welcome", "背着书包的小伙伴一起回校"],
    sunset: ["walk", "小伙伴在校门前挥手道别"],
  } as const;
  const [scene, description] = scenes[period.photo];
  const garden = "/assets/tongxin/garden-";
  return (
    <section id="day" className="day-journal" aria-labelledby="day-flow-heading" data-period={period.photo}>
      <div className="day-story">
        <h1 id="day-flow-heading">
          <img src={garden + "title.svg"} width={392} height={110} alt="学园的一天" />
        </h1>
        <img className="day-photo" src={garden + scene + ".webp"} alt={description} width={1180} height={787} />
      </div>
      <div className="day-index">
        <div className="day-tabs" role="group" aria-label="选择托管时段">
          {dayPeriods.map(item => (
            <button key={item.name} type="button" aria-pressed={period === item}
              onClick={() => selectPeriod(item)}>{item.name}</button>
          ))}
        </div>
      </div>
      <div className="day-times" aria-live="polite" aria-atomic="true">
        <ol aria-label={period.name + "作息"}>
          {period.moments.map(item => (
            <li key={item.time}>
              <img src={art + item.icon + ".png"} width={41} height={41} alt="" />
              <span className="day-time">{item.time}</span>
              <div>
                <strong>{item.label}</strong>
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
    </section>
  );
}
