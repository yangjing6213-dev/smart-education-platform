import type { Metadata } from "next";
import { VisitorRouteView } from "../route-view";

export const metadata: Metadata = {
  title: "学园的一天 · 午间托管与分年级晚托｜同芯学园",
  description: "观看《学园的一天》动画，查看午间托管、低年级和高年级晚托的接学、用餐、作业与阅读安排。各校区服务以实际信息为准。",
  alternates: { canonical: "/web/visitor/day-flow" },
  robots: { index: true, follow: true },
};

export default function DayFlowPage() {
  return <VisitorRouteView path="/web/visitor/day-flow" section="day-flow" />;
}
