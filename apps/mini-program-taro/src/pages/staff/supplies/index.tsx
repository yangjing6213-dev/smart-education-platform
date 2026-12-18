import { View } from "@tarojs/components";
import { StaffJobs } from "../../../components/staff-jobs";
import { SupplyPanel } from "../../../components/supply-panel";
export default function Page() {
  return <View className="staff-surface staff-shared-page"><StaffJobs /><SupplyPanel /></View>;
}
