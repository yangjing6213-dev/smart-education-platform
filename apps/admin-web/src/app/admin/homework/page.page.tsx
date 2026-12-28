import { AdminShell } from "../../admin-shell";
import { TrailPanel } from "../../../../../user-web/src/app/web/growth-trail/trail-panel";

export const metadata = { title: "课后作业" };
export default function Page() {
  return (
    <AdminShell currentPath="/admin/homework">
      <TrailPanel role="admin" kind="homework" />
    </AdminShell>
  );
}
