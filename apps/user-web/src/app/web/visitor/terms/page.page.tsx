import type { Metadata } from "next";
import { VisitorRouteView } from "../route-view";

export const metadata: Metadata = {
  title: "合规条款",
  description: "同芯学园官网字体许可与咨询信息用途说明。",
  alternates: { canonical: "/web/visitor/terms" },
  robots: { index: false, follow: true },
};

export default function Page() {
  return <VisitorRouteView path="/web/visitor/terms" section="terms" />;
}
