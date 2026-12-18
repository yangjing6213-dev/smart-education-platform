"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { PublicCampusIntroduction } from "../../../../../../packages/contracts/src/campus-content";
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0,10);

export function ServiceFacts({ item }: { item: PublicCampusIntroduction }) {
  const { service } = item;
  const [day, setDay] = useState(today);
  useEffect(() => {
    if (!service) return;
    function refresh() { setDay(today()); }
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [service]);
  if (!service || service.validThrough < day) return null;
  return <dl className="campus-service-facts">
    <dt>年级</dt><dd>{service.grades}</dd>
    <dt>上课日</dt><dd>{service.schoolDays}</dd>
    <dt>节假日</dt><dd>{service.holidays}</dd>
    <dt>费用</dt><dd>{service.fees}</dd>
    <dt>接送</dt><dd>{service.pickup}</dd>
    <dt>有效期至</dt><dd>{service.validThrough}</dd>
  </dl>;
}

export function CampusChoice({ names, introductions }: {
  names: readonly string[];
  introductions: readonly PublicCampusIntroduction[];
}) {
  const [selected, setSelected] = useState("");
  // Scope the public choice to this history entry. A restored native select alone
  // would leave the cards and booking link on the default campus.
  useEffect(() => {
    function restore() {
      const value: unknown = window.history.state?.visitorCampus;
      setSelected(typeof value === "string" ? value : "");
    }
    restore();
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);
  function choose(name: string) {
    setSelected(name);
    window.history.replaceState({ ...window.history.state, visitorCampus: name }, "");
  }
  const campus = names.includes(selected) ? selected : "";
  const visible = introductions.filter(item => !campus || item.name === campus);
  return <>
    <div className="campus-choice">
      <label>意向校区
        <select autoComplete="off" value={campus} onChange={event => choose(event.target.value)}>
          <option value="">还不确定</option>
          {names.map(name=><option key={name}>{name}</option>)}
        </select>
      </label>
      <Link className="text-link" href={"/web/visitor/contact"+(campus?"?campus="+encodeURIComponent(campus):"")+"#contact-intent"}>预约咨询</Link>
    </div>
    <CampusCards introductions={visible} />
  </>;
}

export function CampusCards({ introductions }: { introductions: readonly PublicCampusIntroduction[] }) {
  if (!introductions.length) return null;
  return (
    <div className="campus-introduction-grid">
      {introductions.map(item=><article className="content-card campus-introduction-card" key={item.id}>
        {item.hasPhoto && <img className="campus-introduction-photo"
          src={"/api-local/public/content/introductions/"+item.id+"/photo"}
          alt={item.name+"照片"} loading="lazy" decoding="async" />}
        <h3>{item.name}</h3><p>{item.description}</p>
        <ServiceFacts item={item} />
      </article>)}
    </div>
  );
}
