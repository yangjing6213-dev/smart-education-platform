import type { Metadata } from "next";
import { AdminShell } from "../../admin-shell";
import { PointsPanel } from "./points-panel";

export const metadata: Metadata = { title: "积分管理" };

export default function PointsPage() {
  return <AdminShell currentPath="/admin/points"><PointsPanel /></AdminShell>;
}
