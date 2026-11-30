import type { Metadata } from "next";
import { VisitorRouteView } from "../route-view";

export const metadata: Metadata = {
  title: "联系同芯学园",
  description: "了解同芯学园的常见问题，留下联系方式预约咨询。",
  alternates: { canonical: "/web/visitor/contact" },
  robots: { index: true, follow: true },
};

export default function Page() {
  return <VisitorRouteView path="/web/visitor/contact" section="contact" />;
}
