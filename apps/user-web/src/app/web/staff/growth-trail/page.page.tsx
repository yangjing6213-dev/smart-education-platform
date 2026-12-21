import { StaffPage } from "../staff-page";
import { TrailPanel } from "../../growth-trail/trail-panel";

export const metadata = { title: "今日成长轨迹", robots: { index: false, follow: false } };

export default function StaffGrowthTrail() {
  return (
    <StaffPage active="growth-trail" title="今日成长轨迹">
      <TrailPanel role="staff" />
    </StaffPage>
  );
}
