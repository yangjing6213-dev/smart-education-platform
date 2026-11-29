import type { Metadata } from "next";
import { VisitorRouteView } from "../route-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "同芯学园访客首页",
  description: "同芯学园访客首页的兼容入口。",
  alternates: { canonical: "/visitor" },
  robots: { index: false, follow: false },
};

export default function VisitorHomePage() {
  return <VisitorRouteView path="/web/visitor/home" section="home" />;
}
