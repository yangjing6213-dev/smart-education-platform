import type { Metadata } from "next";
import { apiOrigin } from "./api-local/[...path]/handler";
import { requireLegacyPublicSite } from "./organization/workbench-access";
export const dynamic="force-dynamic";
import { SchoolDay } from "./web/visitor/school-day";
import { SiteHeader, SiteFooter } from "./web/visitor/site-header";
import { PreviousBookmarks, WelcomeFilm } from "./web/visitor/welcome-film";

const pageTitle = "欢迎来到同芯学园";
const pageDescription = "做有温度的教育 温暖孩子成长路。进入同芯学园，了解课后托管服务或预约咨询。";

export const metadata: Metadata = {
  title: pageTitle,
  description: pageDescription,
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    locale: "zh_CN",
    url: "/",
    siteName: "同芯学园",
    title: pageTitle,
    description: pageDescription,
    images: [{ url: "/assets/tongxin-logo.png", alt: "同芯学园" }],
  },
  twitter: {
    card: "summary",
    title: pageTitle,
    description: pageDescription,
    images: ["/assets/tongxin-logo.png"],
  },
};

const institutionJsonLd = {
  "@context": "https://schema.org",
  "@type": "EducationalOrganization",
  name: "同芯学园",
  url: "https://www.enhe-tongxin.com/",
  logo: "https://www.enhe-tongxin.com/assets/tongxin-logo.png",
  description: "做有温度的教育 温暖孩子成长路",
};

export default async function VisitorPage({ searchParams }: { searchParams: Promise<{ film?: string }> }) {
  await requireLegacyPublicSite(apiOrigin());
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(institutionJsonLd) }}
      />
      <PreviousBookmarks />
      {(await searchParams).film === "1" ? <WelcomeFilm /> : (
        <>
          <SiteHeader active="home" />
          <main id="main-content" className="visitor-main public-vertical-main school-entrance">
            <SchoolDay entrance />
          </main>
          <SiteFooter />
        </>
      )}
    </>
  );
}
