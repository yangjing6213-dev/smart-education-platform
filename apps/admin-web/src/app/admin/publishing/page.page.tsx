import type { Metadata } from "next";
import { AdminShell } from "../../admin-shell";
import { HomeContentPanel } from "../home-content/home-content-panel";
import { ContentPanel } from "../content/content-panel";

export const metadata: Metadata = { title: "发布与下架管理" };

export default function PublishingRoute() {
  if(process.env.TASK20_NEXT_ADMIN_SERVICE_PORT!=="4319")return <AdminShell currentPath="/admin/publishing"><ContentPanel mode="publishing"/></AdminShell>;
  return (
    <AdminShell currentPath="/admin/publishing">
      <HomeContentPanel heading="发布与下架管理" />
    </AdminShell>
  );
}
