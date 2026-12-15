import type { Metadata } from "next";
import { apiOrigin } from "../api-local/[...path]/handler";
import { requireLegacyPublicSite } from "../organization/workbench-access";
import { VisitorRouteView } from "../web/visitor/route-view";

export const dynamic = "force-dynamic";

const pageTitle = "课后托管与校区服务｜同芯学园";
const pageDescription = "了解同芯学园的机构介绍、教育理念与公开服务信息。";

export const metadata: Metadata = {
  title: pageTitle,
  description: pageDescription,
  alternates: { canonical: "/home" },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    locale: "zh_CN",
    url: "/home",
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

export default async function VisitorHomePage() {
  await requireLegacyPublicSite(apiOrigin());
  return <VisitorRouteView path="/home" section="home" />;
}
