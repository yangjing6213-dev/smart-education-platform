import type { Metadata } from "next";
import { WelcomeFilm } from "./web/visitor/welcome-film";
import { VisitorRouteView } from "./web/visitor/route-view";

export const dynamic = "force-dynamic";

const pageTitle = "同芯学园访客首页";
const pageDescription = "了解同芯学园的机构介绍、教育理念与公开服务信息。";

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

export default function VisitorPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(institutionJsonLd) }}
      />
      <WelcomeFilm />
      <VisitorRouteView path="/" section="home" />
    </>
  );
}
