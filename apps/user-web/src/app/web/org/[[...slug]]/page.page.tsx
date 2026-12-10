import { notFound } from "next/navigation";
import { apiOrigin } from "../../../api-local/[...path]/handler";
import { organizationWebsiteBrand, publicOrganization } from "../../../organization/workbench-access";
import { safeBrandColor, safePublicAsset } from "../../../organization/licensing-client";
import styles from "../../../organization/organization.module.css";
export const dynamic = "force-dynamic";
export const metadata = { title: { absolute: "机构服务入口" }, referrer: "no-referrer" as const };
export default async function InstitutionEntry({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}) {
  const { slug = [] } = await params;
  if (slug.length > 1 || (slug[0] && !/^[a-z0-9][a-z0-9-]{0,30}[a-z0-9]$/u.test(slug[0])))
    notFound();
  const result = await publicOrganization(apiOrigin(), slug[0]);
  if (result.status === 404 && slug.length) notFound();
  const org = result.data;
  if (!org)
    return (
      <main id="main-content" className={styles.page}>
        <h1>机构服务入口</h1>
        <p>
          {result.status === 404
            ? "请打开所在机构提供的专属链接，或登录选择已加入的机构。"
            : "机构服务暂时无法连接，请稍后重试。"}
        </p>
        <a className={styles.actionLink} href="/web/organizations">登录并选择机构</a>
      </main>
    );
  const brand = org.brand ?? {},
    website = organizationWebsiteBrand(org, brand),
    hero = safePublicAsset(brand.hero);
  return (
    <main id="main-content" className={styles.page}>
      <article
        className={styles.card}
        style={{ borderTop: "5px solid " + (safeBrandColor(brand.color) ?? "#336b49") }}
      >
        <header className={styles.brandHeading}>
          {website.logo && <img className={styles.logo} src={website.logo} alt="机构标识" />}
          <h1>{website.name}</h1>
        </header>
        {org.available ? (
          <>
            {hero && <img className={styles.hero} alt="机构首页展示" src={hero} />}{" "}
            {brand.shareText && <p>{brand.shareText}</p>}
            {brand.address && <p>地址 {brand.address}</p>}
            <a className={styles.actionLink} href={"/web/workspace?organization=" + encodeURIComponent(org.publicRef)}>进入成员工作台</a>
          </>
        ) : (
          <p>机构服务暂不可用，请联系机构负责人。</p>
        )}
        {brand.phone && <p>联系电话 {brand.phone}</p>}
      </article>
    </main>
  );
}
