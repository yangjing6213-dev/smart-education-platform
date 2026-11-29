import type { Metadata } from "next";
import { VisitorRouteView } from "../route-view";

export const dynamic = "force-dynamic";

const pageTitle = "机构介绍";
const socialTitle = "同芯学园机构介绍";
const pageDescription = "了解同芯学园的机构介绍、愿景、理念、使命与价值观。";

export const metadata: Metadata = {
  title: pageTitle,
  description: pageDescription,
  alternates: { canonical: "/web/visitor/institution" },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    locale: "zh_CN",
    url: "/web/visitor/institution",
    siteName: "同芯学园",
    title: socialTitle,
    description: pageDescription,
    images: [{ url: "/assets/tongxin-logo.png", alt: "同芯学园" }],
  },
  twitter: {
    card: "summary",
    title: socialTitle,
    description: pageDescription,
    images: ["/assets/tongxin-logo.png"],
  },
};

export default function InstitutionPage() {
  return <VisitorRouteView path="/web/visitor/institution" section="institution" />;
}
