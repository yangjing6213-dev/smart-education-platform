import { AdminShell } from "../../admin-shell";
import { TrailPanel } from "../../../../../user-web/src/app/web/growth-trail/trail-panel";

export const metadata = { title: "今日成长轨迹" };
export default function Page() {
  return (
    <AdminShell currentPath="/admin/growth-trail">
      <TrailPanel role="admin" />
    </AdminShell>
  );
}
