import { StaffPage } from "../staff-page";
import { TrailPanel } from "../../growth-trail/trail-panel";

export const metadata = { title: "发布作业", robots: { index: false, follow: false } };

export default function StaffHomework() {
  return (
    <StaffPage active="homework" title="发布作业">
      <TrailPanel role="staff" kind="homework" />
    </StaffPage>
  );
}
