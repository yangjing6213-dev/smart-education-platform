import { DirectionIcon } from "../direction-icon";

const moments = [
  ["school", "放学接送", "pickup"],
  ["food", "课后点心", "day"],
  ["book", "学习陪伴", "study"],
  ["sun", "安心离园", "communication"],
] as const;

export function SchoolDay({ entrance = false }: { readonly entrance?: boolean }) {
  const title = entrance ? "welcome-title" : "visitor-home-heading";
  return (
    <>
      <section className="public-vertical-hero visitor-home-intro banner-hero banner-home" aria-labelledby={title} data-official-institution-profile>
        <h1 id={title}>放学后，<br />在<em>同芯</em>见。</h1>
        <img className="school-illustration" alt="" width={1240} height={827} fetchPriority="high" src="/assets/tongxin/welcome.webp" />
        <div className="hero-actions">
          <a className="button banner-home-button" href={entrance ? "/home" : "/web/visitor/institution"} data-welcome-entry={entrance ? "" : undefined}>走进同芯</a>
          {entrance && <a className="film-link" href="/?film=1"><DirectionIcon />学园短片</a>}
        </div>
      </section>
      <section aria-labelledby="school-day" className="school-day">
        <h2 id="school-day">学园的一天</h2>
        {moments.map(([image, label, anchor]) => (
          <a key={image} href={"/web/visitor/day-flow#" + anchor}>
            <img alt="" width={46} height={46} src={"/assets/tongxin/" + image + ".svg"} />
            {label}
          </a>
        ))}
      </section>
    </>
  );
}
