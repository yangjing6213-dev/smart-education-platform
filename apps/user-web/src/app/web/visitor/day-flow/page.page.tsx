import type { Metadata } from "next";
import { VisitorRouteView } from "../route-view";

export const metadata: Metadata = {
  title: "一日流程示例",
  description: "同芯学园一日流程演示内容。",
  robots: { index: false, follow: false },
};

export default function DayFlowPage() {
  return <VisitorRouteView path="/web/visitor/day-flow" section="day-flow" />;
}
