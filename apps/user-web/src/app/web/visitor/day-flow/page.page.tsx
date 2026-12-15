import type { Metadata } from "next";
import { VisitorRouteView } from "../route-view";

export const metadata: Metadata = {
  title: "放学接送、课后点心与学习陪伴｜同芯学园",
  description: "了解同芯学园的一日陪伴，各校区具体安排时间以实际信息为准。",
  alternates: { canonical: "/web/visitor/day-flow" },
  robots: { index: true, follow: true },
};

export default function DayFlowPage() {
  return <VisitorRouteView path="/web/visitor/day-flow" section="day-flow" />;
}
