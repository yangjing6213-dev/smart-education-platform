const moments = [
  ["school", "放学接送", "pickup"],
  ["food", "课后点心", "snack"],
  ["book", "学习陪伴", "study"],
  ["sun", "安心离园", "departure"],
] as const;

export function SchoolDay() {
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
      <section aria-labelledby="school-day" className="school-day">
        <h2 id="school-day">
          <a href="/web/visitor/day-flow#day">学园的一天<span>查看作息与动画</span></a>
        </h2>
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
