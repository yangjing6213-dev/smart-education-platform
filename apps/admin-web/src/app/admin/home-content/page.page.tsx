import type { Metadata } from "next";
import { AdminShell } from "../../admin-shell";
import { ContentPanel } from "../content/content-panel";
import { HomeContentPanel } from "./home-content-panel";

export const metadata: Metadata = { title: "首页展示" };

export default function HomeContentRoute() {
  return (
    <AdminShell currentPath="/admin/home-content">
      <ContentPanel mode="activities" heading="首页展示" />
      <details className="workspace-card">
        <summary>其他首页内容与发布状态</summary>
        <HomeContentPanel heading="其他首页内容" embedded />
      </details>
    </AdminShell>
  );
}
