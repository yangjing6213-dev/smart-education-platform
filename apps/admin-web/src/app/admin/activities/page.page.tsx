import type { Metadata } from "next";
import { AdminShell } from "../../admin-shell";
import { ActivitiesPanel } from "./activities-panel";
import { ContentPanel } from "../content/content-panel";

export const metadata: Metadata = { title: "活动" };

export default function ActivitiesPage() {
  if(process.env.TASK20_NEXT_ADMIN_SERVICE_PORT!=="4319")return <AdminShell currentPath="/admin/activities"><ContentPanel mode="activities"/></AdminShell>;
  return (
    <AdminShell currentPath="/admin/activities">
      <ActivitiesPanel />
    </AdminShell>
  );
}
