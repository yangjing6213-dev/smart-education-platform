import type { Metadata } from "next";
import { VisitorRouteView } from "../route-view";

export const metadata: Metadata = {
  title: "同芯学园的一日陪伴",
  description: "了解同芯学园的一日陪伴，各校区具体安排时间以实际信息为准。",
  robots: { index: false, follow: false },
};

export default function DayFlowPage() {
  return <VisitorRouteView path="/web/visitor/day-flow" section="day-flow" />;
}
