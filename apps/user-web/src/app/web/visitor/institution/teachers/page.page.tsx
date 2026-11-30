import { readPublicCommunity } from "../../public-community";
import { SiteHeader, SiteFooter, SiteBreadcrumb } from "../../site-header";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "教师团队",
  description: "了解同芯学园教师团队的学历、职位与教学专长。",
};
export default async function Page() {
  const result = await readPublicCommunity();
  return (
    <>
      <SiteHeader active="institution" />
      <main id="main-content" className="visitor-main public-vertical-main">
        <SiteBreadcrumb current="教师团队" />
        <header className="public-vertical-hero" data-page-hero>
          <h1>教师团队</h1>
          <p>用心陪伴孩子成长。</p>
        </header>
        <section className="public-vertical-section" aria-label="老师介绍">
          {result.state === "ERROR" ? (
            <p role="status">教师资料暂时无法读取，请稍后重试。</p>
          ) : result.data.teachers.length ? (
            <div className="community-teacher-grid">
              {result.data.teachers.map((row) => (
                <article className="community-teacher-card" key={row.id}>
                  {row.has_photo ? (
                    <img
                      src={"/api-local/public/community/teachers/" + row.id + "/photo"}
                      width={240}
                      height={320}
                      alt={row.name + "的照片"}
                    />
                  ) : null}
                  <h2>{row.name}</h2>
                  <dl>
                    <dt>学历</dt>
                    <dd>{row.education}</dd>
                    <dt>职位</dt>
                    <dd>{row.position}</dd>
                    <dt>专长</dt>
                    <dd>{row.specialties}</dd>
                  </dl>
                </article>
              ))}
            </div>
          ) : (
            <p>教师资料整理中。</p>
          )}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
